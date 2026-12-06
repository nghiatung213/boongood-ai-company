import './styles/tokens.css';
import './styles/layout.css';
import './styles/components.css';

import * as THREE from 'three';
import { SceneManager } from './3d/SceneManager.js';
import { EmoteParticles } from './3d/EmoteParticles.js';
import { CHARACTER_META, CHARACTER_ORDER } from './3d/characters/CharacterMeta.js';
import { createCharacter } from './3d/characters/CharacterFactory.js';
import { createFounderAvatar } from './3d/characters/founders/FounderFactory.js';
import { disposeObject3D } from './3d/utils/dispose.js';
import { StudioInspectController } from './3d/StudioInspectController.js';
import { OfficeEnvironment } from './3d/environment/OfficeEnvironment.js';
import {
  CHARACTER_HOME_ZONE,
  FOUNDER_SPOTS,
  ZONE_DEFINITIONS,
  getOfficeOverviewCamera,
  getSofaFocusCamera,
} from './3d/environment/OfficeLayout.js';
import { AudioManager } from './audio/AudioManager.js';
import { LivingWorldEngine } from './engine/LivingWorldEngine.js';
import { ApiClient } from './services/apiClient.js';
import { SupabaseRealtimeBridge } from './services/supabaseRealtime.js';
import { TopToolbar } from './ui/TopToolbar.js';
import { ControlHub } from './ui/ControlHub.js';
import { BubbleOverlay } from './ui/BubbleOverlay.js';
import { CharacterDock } from './ui/CharacterDock.js';
import { ChatDrawer } from './ui/ChatDrawer.js';
import { CeoQuickActionsMenu } from './ui/CeoQuickActionsMenu.js';
import { MemoryGalleryModal } from './ui/MemoryGalleryModal.js';
import { SettingsModal } from './ui/SettingsModal.js';
import { StudioPanel } from './ui/StudioPanel.js';

function isLandscapeViewport() {
  return window.innerWidth / Math.max(1, window.innerHeight) > 1.2 || window.innerWidth >= 900;
}

function isPortraitViewport() {
  return window.innerWidth <= window.innerHeight;
}

function bootstrapApp() {
  const canvasContainer = document.getElementById('canvas-container');
  const bubbleLayer = document.getElementById('bubble-layer');
  const topToolbarEl = document.getElementById('top-toolbar');
  const controlHubEl = document.getElementById('control-hub');
  const dockEl = document.getElementById('character-dock');
  const studioPanelEl = document.getElementById('studio-panel');
  const chatSheetEl = document.getElementById('chat-sheet');
  const ceoMenuEl = document.getElementById('ceo-quick-menu');
  const galleryModalEl = document.getElementById('memory-gallery-modal');
  const settingsModalEl = document.getElementById('settings-modal');

  // Lightweight zone & event toast indicator
  const zoneToastEl = document.createElement('div');
  zoneToastEl.className = 'zone-toast';
  document.getElementById('app').appendChild(zoneToastEl);
  let zoneToastTimer = null;

  function showZoneToast(label) {
    zoneToastEl.textContent = label;
    zoneToastEl.classList.add('visible');
    if (zoneToastTimer) clearTimeout(zoneToastTimer);
    zoneToastTimer = setTimeout(() => {
      zoneToastEl.classList.remove('visible');
    }, 2600);
  }

  // Core 3D Scene, Audio Engine, Backend API Client & Emote Particles
  const sceneManager = new SceneManager(canvasContainer);
  const emotes = new EmoteParticles(sceneManager.scene);
  const audio = new AudioManager();
  const apiClient = new ApiClient();

  // Build 12-zone "Central Perk × Monica's Apartment" 3D Office
  const officeEnv = new OfficeEnvironment();
  sceneManager.scene.add(officeEnv.group);
  sceneManager.setStudioStageVisible(false);

  // Build all 6 Vinyl Chibi Friends AI Agents & place them at their personal work desks
  const characters = new Map();
  for (const id of CHARACTER_ORDER) {
    const rig = createCharacter(id);
    characters.set(id, rig);
    sceneManager.scene.add(rig.root);
  }

  // Build strictly separate Founder 3D Avatars: Gloria (Sếp Bông) & Harry (Anh chồng)
  const founders = new Map();
  const gloriaRig = createFounderAvatar('gloria');
  const harryRig = createFounderAvatar('harry');
  founders.set('gloria', gloriaRig);
  founders.set('harry', harryRig);
  sceneManager.scene.add(gloriaRig.root);
  sceneManager.scene.add(harryRig.root);

  function placeFoundersAtSpots() {
    const gSpot = FOUNDER_SPOTS.gloria_windowsill;
    gloriaRig.root.position.set(...gSpot.position);
    gloriaRig.root.rotation.y = gSpot.yaw;
    gloriaRig.setTargetYaw(gSpot.yaw);

    const hSpot = FOUNDER_SPOTS.harry_spot;
    harryRig.root.position.set(...hSpot.position);
    harryRig.root.rotation.y = hSpot.yaw;
    harryRig.setTargetYaw(hSpot.yaw);
  }
  placeFoundersAtSpots();

  function placeCharactersAtHomeDesks() {
    for (const id of CHARACTER_ORDER) {
      const rig = characters.get(id);
      const zoneDef = ZONE_DEFINITIONS[CHARACTER_HOME_ZONE[id]];
      if (!rig || !zoneDef) continue;
      rig.root.position.set(...zoneDef.standSpot);
      const yaw = Math.atan2(
        0 - zoneDef.standSpot[0] * 0.45,
        8.2 - zoneDef.standSpot[2]
      );
      rig.root.rotation.y = yaw;
      rig.setTargetYaw(yaw);
    }
  }
  placeCharactersAtHomeDesks();

  // Runtime state tracking for agents, pending approval tasks, and camera mode
  const agentDirectory = new Map(); // id -> AgentOut
  const pendingTasksByAgent = new Map(); // agentId -> TaskOut (WAITING_APPROVAL)
  let cameraPreset = 'overview'; // 'overview' | 'sofa' | 'follow'
  let followedCharacterId = null;
  let activeChatAgentId = null;

  // 2D Projected Speech Bubble & Name Tag Overlay (AI Agents + Founders)
  const bubbleOverlay = new BubbleOverlay(bubbleLayer, characters, founders);

  // Zero-Token Living World Engine (5 Friends JSON lore + Founder interactions)
  const worldEngine = new LivingWorldEngine({
    characters,
    founders,
    officeEnv,
    sceneManager,
    bubbleOverlay,
    emotes,
    audio,
    getFollowedCharacterId: () => followedCharacterId || activeChatAgentId,
    onToast: showZoneToast,
  });

  // Studio Inspect Mode
  const studioController = new StudioInspectController({
    sceneManager,
    characters,
    emotes,
  });
  const studioPanel = new StudioPanel(studioPanelEl, studioController);

  // Cancel smooth camera glide whenever user drags manually
  sceneManager.controls.addEventListener('start', () => {
    sceneManager.cancelCameraGlide();
  });

  function updateSafeBubbleInsets() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const landscape = isLandscapeViewport();
    const portrait = isPortraitViewport();
    const shortLandscape = h <= 520 && w > h;
    const founderExpanded = Boolean(ceoMenu?.open && !ceoMenu?.minimized);

    const topBarBottom = topToolbarEl.getBoundingClientRect().bottom || (shortLandscape ? 42 : 56);
    const leftInset = landscape && controlHub.open ? 290 : 14;
    let rightInset = 14;
    if (landscape && chatDrawer.open) {
      rightInset = Math.min(440, Math.round(w * 0.41)) + 16;
    } else if (!portrait && founderExpanded) {
      rightInset = Math.min(320, Math.round(w * 0.36)) + 18;
    }

    const dockVisible = !dockEl.classList.contains('hidden') && dockEl.offsetHeight > 0;
    let bottomInset = dockVisible ? Math.round(dockEl.offsetHeight + 24) : 16;
    if (!landscape || portrait) {
      if (chatDrawer.open) {
        bottomInset = Math.round(h * 0.57);
      } else if (founderExpanded) {
        const panelH = ceoMenuEl.getBoundingClientRect().height || Math.round(h * 0.34);
        bottomInset = Math.round(panelH + 20);
      } else {
        bottomInset = Math.max(bottomInset, 76);
      }
    }

    bubbleOverlay.setSafeInsets({
      top: Math.round(topBarBottom + 8),
      bottom: bottomInset,
      left: leftInset,
      right: rightInset,
    });

    const usableW = Math.max(180, w - leftInset - rightInset);
    zoneToastEl.style.left = `${Math.round(leftInset + usableW * 0.5)}px`;
    zoneToastEl.style.maxWidth = `${Math.max(170, Math.round(usableW - 16))}px`;
  }

  function syncUiState() {
    const agentStates = {};
    const agentModes = {};
    let pendingCount = 0;

    for (const id of CHARACTER_ORDER) {
      const info = agentDirectory.get(id);
      const st = info?.current_state || characters.get(id)?.state || 'IDLE';
      const md = info?.mode || 'PASSIVE';
      agentStates[id] = st;
      agentModes[id] = md;
      characterDock.setAgentState(id, st);
      if (st === 'WAITING_APPROVAL') pendingCount += 1;
    }

    const audioState = audio.getState();
    const connMode = !apiClient.isLiveMode()
      ? 'demo'
      : realtimeBridge.status === 'connected'
        ? 'realtime'
        : 'live';

    toolbar.setState({
      studioActive: studioController.active,
      hubOpen: controlHub.open,
      audioMuted: !audioState.bgmEnabled && !audioState.sfxEnabled,
      connectionMode: connMode,
      pendingApprovals: pendingCount,
    });

    controlHub.setState({
      lightingMode: sceneManager.lightingMode,
      bgmEnabled: audioState.bgmEnabled,
      sfxEnabled: audioState.sfxEnabled,
      bgmVolume: audioState.bgmVolume,
      sfxVolume: audioState.sfxVolume,
      bgmSource: audioState.bgmSource,
      bubblesEnabled: bubbleOverlay.bubblesEnabled,
      cameraPreset,
      selectedCharId: activeChatAgentId || followedCharacterId,
      agentStates,
      agentModes,
      connectionMode: connMode,
    });

    updateSafeBubbleInsets();
  }

  function applyDrawerCameraShift() {
    if (chatDrawer.open) {
      if (isLandscapeViewport()) {
        // Shift scene cleanly to the LEFT half so character stands next to right-side Chat Drawer!
        sceneManager.setCameraViewShift(0.18, 0);
      } else {
        // Shift scene gently UP above the portrait Bottom Sheet!
        sceneManager.setCameraViewShift(0, 0.21);
      }
      return;
    }

    if (ceoMenu?.open && !ceoMenu?.minimized) {
      if (isPortraitViewport()) {
        // Portrait (Smartphone 440×956 & iPad mini Portrait): keep Gloria/Harry framed in UPPER 60%!
        sceneManager.setCameraViewShift(0, 0.16);
      } else {
        // Landscape (Smartphone 956×440 & iPad mini Landscape 1024×768): keep Gloria/Harry in LEFT half!
        sceneManager.setCameraViewShift(0.16, 0);
      }
      return;
    }

    sceneManager.setCameraViewShift(0, 0);
  }

  function focusOfficeOverview(instant = false, { keepCeoMenu = false } = {}) {
    cameraPreset = 'overview';
    followedCharacterId = null;
    if (!keepCeoMenu) {
      ceoMenu?.hide();
    }
    if (chatDrawer.open) {
      chatDrawer.close();
    }
    applyDrawerCameraShift();
    const cam = getOfficeOverviewCamera(window.innerWidth, window.innerHeight);
    sceneManager.focusCamera(cam.position, cam.target, instant);
    officeEnv.highlightZone(null);
    for (const rig of characters.values()) {
      rig.setSelected(false);
    }
    characterDock.setSelected(null);
    syncUiState();
  }

  function focusSofaPreset() {
    cameraPreset = 'sofa';
    followedCharacterId = null;
    ceoMenu?.hide();
    officeEnv.highlightZone('orange_sofa');
    const cam = getSofaFocusCamera(window.innerWidth, window.innerHeight);
    sceneManager.focusCamera(cam.position, cam.target, false);
    showZoneToast('🛋️ Góc Sofa cam Central Perk');
    syncUiState();
  }

  function openMemoryGallery(startIndex = null) {
    if (!officeEnv.coupleGallery) return;
    ceoMenu?.hide();
    if (chatDrawer.open) chatDrawer.close();
    audio.playNotificationTing('saved');
    const galleryCenter = officeEnv.coupleGallery.getWorldCenter(new THREE.Vector3());
    emotes.burstForExpression(galleryCenter, 'hearts');
    memoryGallery.openGallery(startIndex);
  }

  function frameFounderCloseup(founderId, instant = false) {
    const portrait = isPortraitViewport();
    if (founderId === 'harry') {
      const hPos = harryRig.root.position;
      const dist = portrait ? 3.3 : 3.05;
      const camPos = new THREE.Vector3(hPos.x - 0.12, hPos.y + (portrait ? 1.52 : 1.46), hPos.z + dist);
      const camTarget = new THREE.Vector3(hPos.x, hPos.y + 1.08, hPos.z);
      harryRig.lookAtWorldPoint(camPos);
      sceneManager.focusCamera(camPos, camTarget, instant);
    } else {
      const gPos = FOUNDER_SPOTS.gloria_windowsill.position;
      const dist = portrait ? 3.22 : 3.08;
      const camPos = new THREE.Vector3(gPos[0] + 0.14, gPos[1] + (portrait ? 1.24 : 1.2), gPos[2] + dist);
      const camTarget = new THREE.Vector3(gPos[0], gPos[1] + 1.02, gPos[2]);
      sceneManager.focusCamera(camPos, camTarget, instant);
    }
    applyDrawerCameraShift();
  }

  function openGloriaMenu() {
    if (chatDrawer.open) chatDrawer.close();
    if (controlHub.open) controlHub.setOpen(false);
    audio.playUiClick();
    cameraPreset = 'founder';
    followedCharacterId = null;
    officeEnv.highlightZone(null);
    for (const rig of characters.values()) {
      rig.setSelected(false);
    }
    characterDock.setSelected(null);
    characterDock.hide();

    gloriaRig.setExpression('happy');
    gloriaRig.setGesture('shy_smile_hand');
    emotes.burstForExpression(gloriaRig.getWorldHeadTop(), 'hearts');
    ceoMenu.showForFounder('gloria', { activity: worldEngine.gloriaActivity });
    frameFounderCloseup('gloria', false);
    syncUiState();
  }

  function openHarryMenu({ triggerSweet = true } = {}) {
    if (chatDrawer.open) chatDrawer.close();
    if (controlHub.open) controlHub.setOpen(false);
    audio.playUiClick();
    cameraPreset = 'founder';
    followedCharacterId = null;
    officeEnv.highlightZone(null);
    for (const rig of characters.values()) {
      rig.setSelected(false);
    }
    characterDock.setSelected(null);
    characterDock.hide();

    ceoMenu.showForFounder('harry');
    frameFounderCloseup('harry', false);
    if (triggerSweet) {
      worldEngine.triggerHarrySweetMoment({ manual: true });
      showZoneToast('💙 Anh chồng Harry đang nhắn lời ngọt ngào cho Sếp Bông!');
    }
    syncUiState();
  }

  function triggerHarryInteraction() {
    openHarryMenu({ triggerSweet: true });
  }

  function triggerWallLogoHarryWalk(logoKind = 'wall_main') {
    if (studioController.active) return;
    if (ceoMenu?.open) ceoMenu.hide();
    if (chatDrawer.open) chatDrawer.close();
    if (controlHub.open) controlHub.setOpen(false);
    audio.playUiClick();

    cameraPreset = 'overview';
    followedCharacterId = null;
    officeEnv.highlightZone(null);
    sceneManager.setCameraViewShift(0, 0);

    const portrait = isPortraitViewport();
    if (logoKind === 'wall_left') {
      sceneManager.focusCamera(
        new THREE.Vector3(-0.9, portrait ? 3.35 : 2.95, portrait ? 2.4 : 1.25),
        new THREE.Vector3(-5.7, 1.55, -2.4),
        false
      );
    } else {
      // Frame both Harry's target spot beneath the brick-wall sign AND the 3D Boongood × Friends signboard!
      sceneManager.focusCamera(
        new THREE.Vector3(4.35, portrait ? 3.65 : 3.2, portrait ? 4.35 : 2.65),
        new THREE.Vector3(5.2, 1.85, -4.65),
        false
      );
    }

    worldEngine.triggerHarryLogoVisit(logoKind);
    showZoneToast('✨ Anh chồng Harry đang đi tới cạnh Logo Boongood 3D!');
    syncUiState();
  }

  function triggerHudLogoHarryWalk() {
    if (studioController.active) return;
    if (ceoMenu?.open) ceoMenu.hide();
    if (chatDrawer.open) chatDrawer.close();
    if (controlHub.open) controlHub.setOpen(false);
    audio.playUiClick();

    cameraPreset = 'overview';
    followedCharacterId = null;
    officeEnv.highlightZone(null);
    sceneManager.setCameraViewShift(0, 0);

    // Frame Harry's center greeting spot + Gloria's windowsill + Couple Frame + 3D Boongood Signboard!
    const portrait = isPortraitViewport();
    sceneManager.focusCamera(
      new THREE.Vector3(2.15, portrait ? 3.7 : 3.15, portrait ? 4.4 : 2.55),
      new THREE.Vector3(2.25, 1.72, -4.4),
      false
    );

    worldEngine.triggerHarryLogoVisit('hud');
    showZoneToast('🏷️ Bíp bíp! Anh chồng Harry đang chạy ra chào Sếp Bông!');
    syncUiState();
  }

  function frameCharacterForConversation(characterId) {
    const rig = characters.get(characterId);
    if (!rig) return;

    const pos = rig.root.position;
    const landscape = isLandscapeViewport();
    const dir = new THREE.Vector3(0 - pos.x * 0.35, 0, 1).normalize();
    const dist = landscape ? 3.55 : 4.25;
    const camPos = new THREE.Vector3(
      pos.x + dir.x * dist,
      pos.y + (landscape ? 1.85 : 2.15),
      pos.z + dir.z * dist
    );
    const camTarget = new THREE.Vector3(pos.x, pos.y + 1.05, pos.z);
    rig.lookAtWorldPoint(camPos);
    sceneManager.focusCamera(camPos, camTarget, false);
    applyDrawerCameraShift();
  }

  function openCharacterChat(characterId, { triggerPoke = false } = {}) {
    const rig = characters.get(characterId);
    if (!rig) return;

    ceoMenu?.hide();
    const wasSameChatOpen = chatDrawer.open && activeChatAgentId === characterId;

    // Unlock previously chatted character if switching to another Friend
    if (activeChatAgentId && activeChatAgentId !== characterId) {
      const prevInfo = agentDirectory.get(activeChatAgentId);
      if (!prevInfo || prevInfo.current_state === 'IDLE') {
        worldEngine.setCharacterLocked(activeChatAgentId, false);
      }
    }

    activeChatAgentId = characterId;
    followedCharacterId = characterId;
    cameraPreset = 'follow';

    for (const [id, r] of characters.entries()) {
      r.setSelected(id === characterId);
    }
    officeEnv.highlightZone(null);
    characterDock.setSelected(characterId);

    // Pause autonomous walking for this character while conversing with sếp Bông
    worldEngine.setCharacterLocked(characterId, true);

    // On compact landscape screens, auto-collapse the left Control Hub so 3D character + right Chat Drawer shine!
    if (isLandscapeViewport() && window.innerWidth < 1120 && controlHub.open) {
      controlHub.setOpen(false);
    }

    if (!wasSameChatOpen) {
      const info = agentDirectory.get(characterId) || {
        id: characterId,
        mode: 'PASSIVE',
        current_state: rig.state,
      };
      bubbleOverlay.setFocusFilter(characterId);
      characterDock.hide();
      chatDrawer.openForAgent(characterId, {
        agentInfo: info,
        pendingTask: pendingTasksByAgent.get(characterId) || null,
      });
      frameCharacterForConversation(characterId);
    }

    if (triggerPoke) {
      worldEngine.handleCharacterPoke(characterId);
    }

    syncUiState();
  }

  function focusOfficeZone(zoneId) {
    const def = officeEnv.getZoneDefinition(zoneId);
    if (!def) return;

    cameraPreset = 'overview';
    followedCharacterId = null;
    ceoMenu?.hide();
    if (chatDrawer.open) {
      chatDrawer.close();
    }

    audio.playZoneSfx(zoneId);
    officeEnv.highlightZone(zoneId);
    officeEnv.triggerZoneEffect(zoneId);
    for (const rig of characters.values()) {
      rig.setSelected(false);
    }
    characterDock.setSelected(null);

    const [zx, zy, zz] = def.position;
    const [sx, , sz] = def.standSpot;
    const [ox, oy, oz] = def.cameraOffset;
    const midX = zx * 0.52 + sx * 0.48;
    const midZ = zz * 0.52 + sz * 0.48;

    sceneManager.focusCamera(
      new THREE.Vector3(midX + ox * 1.15, zy + oy * 1.12, midZ + oz * 1.18),
      new THREE.Vector3(midX, zy + 1.1, midZ),
      false
    );

    worldEngine.handleZoneInteraction(zoneId);
    syncUiState();
  }

  function enterStudioMode() {
    ceoMenu?.hide();
    memoryGallery?.close();
    if (chatDrawer.open) chatDrawer.close();
    controlHub.setOpen(false);
    worldEngine.setPaused(true);
    officeEnv.setVisible(false);
    officeEnv.highlightZone(null);
    for (const rig of founders.values()) {
      rig.root.visible = false;
    }
    characterDock.hide();
    sceneManager.setCameraViewShift(0, 0);
    studioController.enter('lineup', false);
    studioPanel.show();
    zoneToastEl.classList.remove('visible');
    syncUiState();
  }

  function exitStudioMode() {
    studioController.exit();
    studioPanel.hide();
    sceneManager.setStudioStageVisible(false);
    officeEnv.setVisible(true);
    for (const rig of founders.values()) {
      rig.root.visible = true;
    }
    placeFoundersAtSpots();
    placeCharactersAtHomeDesks();
    characterDock.show();
    focusOfficeOverview(false);
    worldEngine.setPaused(false);
    syncUiState();
  }

  // Instantiate UI Modules
  const characterDock = new CharacterDock(dockEl, {
    onSelectCharacter: (id) => {
      audio.playUiClick();
      openCharacterChat(id, { triggerPoke: false });
    },
    onResetOverview: () => {
      audio.playUiClick();
      focusOfficeOverview(false);
    },
  });

  const chatDrawer = new ChatDrawer(chatSheetEl, {
    apiClient,
    onClose: () => {
      const prevId = activeChatAgentId;
      activeChatAgentId = null;
      bubbleOverlay.setFocusFilter(null);
      if (prevId) {
        const info = agentDirectory.get(prevId);
        if (!info || info.current_state === 'IDLE') {
          worldEngine.setCharacterLocked(prevId, false);
        }
        characters.get(prevId)?.setSelected(false);
      }
      sceneManager.setCameraViewShift(0, 0);
      characterDock.setSelected(null);
      if (!studioController.active) {
        characterDock.show();
      }
      syncUiState();
    },
    onModeChange: (agentId, mode) => {
      const existing = agentDirectory.get(agentId) || { id: agentId, current_state: 'IDLE' };
      agentDirectory.set(agentId, { ...existing, mode });
      syncUiState();
    },
    onThinkingChange: (agentId, isThinking) => {
      const rig = characters.get(agentId);
      if (!rig) return;
      if (isThinking) {
        rig.setExpression('thinking');
        rig.setGesture('lean_in');
        rig.setSpeaking(false);
      }
    },
    onAssistantReply: (agentId, replyText) => {
      const rig = characters.get(agentId);
      if (!rig) return;
      rig.setExpression('happy');
      rig.setGesture('idle_talk');
      rig.setSpeaking(true);
      audio.playBubblePop();
      audio.speakCharacterLine(agentId, replyText);
      emotes.burstForExpression(rig.getWorldHeadTop(), 'happy');
      // Lip-sync visibly beside the chat drawer for a lively conversational feel!
      window.setTimeout(() => {
        rig.setSpeaking(false);
      }, Math.min(4800, 1600 + replyText.length * 14));
    },
    onSavedToDrive: (agentId) => {
      worldEngine.celebrateDriveSave(agentId);
    },
    onDispatchAutonomousTask: async (agentId, goal, context) => {
      // Transition agent to WORKING at their desk right away!
      const info = agentDirectory.get(agentId) || { id: agentId, mode: 'AUTONOMOUS' };
      agentDirectory.set(agentId, { ...info, current_state: 'WORKING', current_task_summary: goal });
      chatDrawer.updateAgentRuntime(agentDirectory.get(agentId));
      syncUiState();
      worldEngine.syncAgentWorkState(agentId, 'WORKING', { announce: true });

      const task = await apiClient.createAutonomousTask({ agentId, goal, context });
      if (task?.status === 'WAITING_APPROVAL') {
        pendingTasksByAgent.set(agentId, task);
        agentDirectory.set(agentId, {
          ...agentDirectory.get(agentId),
          current_state: 'WAITING_APPROVAL',
          current_task_summary: `Chờ duyệt: ${goal}`,
        });
        chatDrawer.updateAgentRuntime(agentDirectory.get(agentId), task);
        syncUiState();
        await worldEngine.syncAgentWorkState(agentId, 'WAITING_APPROVAL', { announce: true });
      }
    },
    onReviewTask: async (taskId, { agentId, decision, targetFolder, ceoFeedback }) => {
      await apiClient.reviewTask(taskId, { decision, targetFolder, ceoFeedback });
      pendingTasksByAgent.delete(agentId);
      const info = agentDirectory.get(agentId) || { id: agentId, mode: 'AUTONOMOUS' };
      agentDirectory.set(agentId, { ...info, current_state: 'IDLE', current_task_summary: '' });
      chatDrawer.updateAgentRuntime(agentDirectory.get(agentId), null);
      await worldEngine.syncAgentWorkState(agentId, 'IDLE', { announce: false });
      if (decision === 'approve') {
        worldEngine.celebrateDriveSave(agentId);
        showZoneToast(`✅ Đã duyệt bản nháp của ${CHARACTER_META[agentId].name} và lưu chính thức!`);
      } else {
        showZoneToast(`✏️ Đã gửi góp ý yêu cầu sửa cho ${CHARACTER_META[agentId].name} (0 token).`);
      }
      syncUiState();
    },
    onToast: showZoneToast,
  });

  const controlHub = new ControlHub(controlHubEl, {
    onToggleLighting: () => {
      audio.playUiClick();
      const next = sceneManager.lightingMode === 'day' ? 'evening' : 'day';
      sceneManager.setLightingMode(next);
      officeEnv.setLightingMode(next);
      syncUiState();
    },
    onToggleBgm: () => {
      audio.setBgmEnabled(!audio.bgmEnabled);
    },
    onChangeBgmVolume: (v) => {
      audio.setBgmVolume(v);
    },
    onToggleSfx: () => {
      audio.setSfxEnabled(!audio.sfxEnabled);
    },
    onChangeSfxVolume: (v) => {
      audio.setSfxVolume(v);
    },
    onToggleBubbles: () => {
      audio.playUiClick();
      bubbleOverlay.setBubblesEnabled(!bubbleOverlay.bubblesEnabled);
      syncUiState();
    },
    onCameraPreset: (preset) => {
      audio.playUiClick();
      if (preset === 'overview') {
        focusOfficeOverview(false);
      } else if (preset === 'sofa') {
        focusSofaPreset();
      } else if (preset === 'follow') {
        cameraPreset = 'follow';
        followedCharacterId = activeChatAgentId || followedCharacterId || 'rachel';
        showZoneToast(`🎯 Đang theo dõi ${CHARACTER_META[followedCharacterId].name}`);
        syncUiState();
      }
    },
    onSelectCharacter: (id) => {
      audio.playUiClick();
      openCharacterChat(id, { triggerPoke: false });
    },
    onEnterStudio: () => {
      audio.playUiClick();
      enterStudioMode();
    },
    onOpenSettings: () => {
      audio.playUiClick();
      settingsModal.open();
    },
    onClose: () => {
      controlHub.setOpen(false);
      syncUiState();
    },
  });

  const toolbar = new TopToolbar(topToolbarEl, {
    onLogoClick: () => {
      triggerHudLogoHarryWalk();
    },
    onToggleHub: () => {
      audio.playUiClick();
      controlHub.setOpen(!controlHub.open);
      syncUiState();
    },
    onToggleQuickMute: () => {
      const justUnlocked = !audio.unlocked || performance.now() - audio.unlockedAtMs < 450;
      const anyOn = audio.bgmEnabled || audio.sfxEnabled;
      audio.unlockFromUserGesture();
      if (justUnlocked && anyOn) {
        audio.playUiClick();
        showZoneToast('🔊 Đã bật âm thanh Central Perk');
        syncUiState();
        return;
      }
      audio.setBgmEnabled(!anyOn);
      audio.setSfxEnabled(!anyOn);
      showZoneToast(anyOn ? '🔇 Đã tắt âm thanh' : '🔊 Đã bật âm thanh Central Perk');
    },
    onOpenSettings: () => {
      audio.playUiClick();
      settingsModal.open();
    },
    onExitStudio: () => {
      audio.playUiClick();
      exitStudioMode();
    },
  });

  // Subscribe to audio state updates
  audio.subscribe(() => syncUiState());

  // Supabase Realtime sync for public.agents & public.tasks
  const realtimeBridge = new SupabaseRealtimeBridge({
    onAgentChange: (row) => {
      if (!row?.id || !characters.has(row.id)) return;
      agentDirectory.set(row.id, row);
      worldEngine.syncAgentWorkState(row.id, row.current_state || 'IDLE', { announce: true });
      chatDrawer.updateAgentRuntime(row, pendingTasksByAgent.get(row.id));
      syncUiState();
    },
    onTaskChange: (row) => {
      if (!row?.agent_id) return;
      if (row.status === 'WAITING_APPROVAL') {
        pendingTasksByAgent.set(row.agent_id, row);
      } else if (pendingTasksByAgent.get(row.agent_id)?.id === row.id) {
        pendingTasksByAgent.delete(row.agent_id);
      }
      if (activeChatAgentId === row.agent_id) {
        chatDrawer.updateAgentRuntime(agentDirectory.get(row.agent_id), pendingTasksByAgent.get(row.agent_id) || null);
      }
      syncUiState();
    },
    onStatusChange: () => syncUiState(),
  });

  async function hydrateBackendAndRealtime() {
    const agents = await apiClient.listAgents();
    for (const a of agents) {
      agentDirectory.set(a.id, a);
      if (a.current_state && a.current_state !== 'IDLE') {
        worldEngine.syncAgentWorkState(a.id, a.current_state, { announce: false });
      }
    }
    const waitingTasks = await apiClient.listTasks({ status: 'WAITING_APPROVAL', limit: 12 });
    pendingTasksByAgent.clear();
    for (const t of waitingTasks) {
      if (t.agent_id && !pendingTasksByAgent.has(t.agent_id)) {
        pendingTasksByAgent.set(t.agent_id, t);
      }
    }
    realtimeBridge.connect();
    syncUiState();
  }

  const ceoMenu = new CeoQuickActionsMenu(ceoMenuEl, {
    onPraiseTeam: () => {
      focusOfficeOverview(false, { keepCeoMenu: true });
      worldEngine.triggerTeamPraise();
      showZoneToast('🎉 Cả team Boongood đang hò reo cảm ơn Sếp Bông!');
    },
    onSummonAgent: (agentId) => {
      audio.playUiClick();
      const meta = CHARACTER_META[agentId];
      showZoneToast(`📣 Đang gọi ${meta ? meta.name : agentId} tới dưới cửa sổ Sếp Bông!`);
      worldEngine.summonAgentToWindow(agentId);
    },
    onChangeActivity: (activityId) => {
      audio.playUiClick();
      worldEngine.setGloriaActivity(activityId);
      const labelMap = {
        admire: '😊 Sếp Bông đang cười duyên ngắm phố',
        coffee: '☕ Sếp Bông đang nhâm nhi cà phê bên cửa sổ',
        tablet: '📱 Sếp Bông đang xem mẫu thiết kế mới',
      };
      showZoneToast(labelMap[activityId] || '👑 Đã đổi hoạt động Sếp Bông');
    },
    onOpenGallery: () => {
      openMemoryGallery();
    },
    onHarrySweet: () => {
      worldEngine.triggerHarrySweetMoment({ manual: true });
      showZoneToast('💙 Anh chồng Harry đang nhắn lời ngọt ngào cho Sếp Bông!');
    },
    onHarryWallLogo: () => {
      triggerWallLogoHarryWalk('wall_main');
    },
    onHarryHudLogo: () => {
      triggerHudLogoHarryWalk();
    },
    onMinimizeChange: () => {
      applyDrawerCameraShift();
      syncUiState();
    },
    onClose: () => {
      applyDrawerCameraShift();
      if (!studioController.active && !chatDrawer.open) {
        characterDock.show();
      }
      syncUiState();
    },
  });

  const memoryGallery = new MemoryGalleryModal(galleryModalEl, {
    coupleGallery: officeEnv.coupleGallery,
    onNavigate: () => {
      audio.playUiClick();
    },
    onClose: () => {
      worldEngine.triggerGalleryCloseComment();
    },
  });

  const settingsModal = new SettingsModal(settingsModalEl, {
    apiClient,
    onConfigSaved: () => {
      hydrateBackendAndRealtime();
      showZoneToast(
        apiClient.isLiveMode()
          ? '✅ Đã lưu cấu hình Backend & đang đồng bộ!'
          : '✨ Đã chuyển sang Demo Mode 0-token!'
      );
    },
    onFounderChanged: (founderId) => {
      if (chatDrawer.open) {
        chatDrawer.render();
      }
      showZoneToast(
        founderId === 'harry'
          ? '💙 Đã chuyển hồ sơ: Anh chồng • Harry'
          : '👑 Đã chuyển hồ sơ: Sếp Bông • Gloria'
      );
    },
  });

  // Keyboard Escape shortcut to cleanly dismiss active overlays on iPad/Desktop
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (memoryGallery.open) {
      memoryGallery.close();
    } else if (ceoMenu.open) {
      ceoMenu.hide();
    } else if (!settingsModalEl.classList.contains('hidden')) {
      settingsModal.close();
    }
  });

  // Boot cleanly in Overview mode with Control Hub collapsed so 85-90% of viewport shows 3D office
  controlHub.setOpen(false);
  characterDock.show();
  focusOfficeOverview(true);
  hydrateBackendAndRealtime();

  // Keep adaptive framing & safe insets responsive on phone/iPad rotation!
  window.addEventListener('resize', () => {
    applyDrawerCameraShift();
    updateSafeBubbleInsets();
    if (!studioController.active && !chatDrawer.open) {
      if (ceoMenu.open && cameraPreset === 'founder') {
        frameFounderCloseup(ceoMenu.founderId, false);
      } else if (cameraPreset === 'overview') {
        const cam = getOfficeOverviewCamera(window.innerWidth, window.innerHeight);
        sceneManager.focusCamera(cam.position, cam.target, false);
      }
    }
  });

  // Register lightweight PWA Service Worker cleanly (only on http/https origins)
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silent in dev mode if SW scope differs
      });
    });
  }

  // Raycast click picking for 6 AI Characters, Founders (Gloria/Harry), Couple Pixel Gallery, 3D Boongood Logos & 12 Office Zones
  // Pre-cache target root arrays once to avoid per-tap allocations (threejs-performance).
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const characterRoots = Array.from(characters.values()).map((r) => r.root);
  const founderRoots = Array.from(founders.values()).map((r) => r.root);
  const galleryRaycastTargets = officeEnv.coupleGallery ? [officeEnv.coupleGallery.group] : [];
  const logoRaycastTargets = officeEnv.getLogoRaycastTargets();
  const zoneRaycastTargets = officeEnv.getRaycastTargets();
  let pointerDownPos = null;

  canvasContainer.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  canvasContainer.addEventListener('pointerup', (e) => {
    if (!pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;
    if (dist > 8) return;

    const rect = canvasContainer.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, sceneManager.camera);

    // Priority 1: 6 AI Friends Characters
    const charHits = raycaster.intersectObjects(characterRoots, true);
    const hitChar = charHits.find((h) => h.object.userData?.characterId);
    if (hitChar) {
      const id = hitChar.object.userData.characterId;
      if (studioController.active) {
        studioController.selectCharacter(id, true);
        studioPanel.show();
        studioPanel.render();
      } else {
        openCharacterChat(id, { triggerPoke: true });
      }
      return;
    }

    if (!studioController.active) {
      // Priority 2: Founders (Gloria -> CEO Quick Actions, Harry -> Compact Harry Panel + Sweet interaction)
      const founderHits = raycaster.intersectObjects(founderRoots, true);
      const hitFounder = founderHits.find((h) => h.object.userData?.founderId);
      if (hitFounder) {
        const fId = hitFounder.object.userData.founderId;
        if (fId === 'gloria') {
          openGloriaMenu();
        } else if (fId === 'harry') {
          openHarryMenu({ triggerSweet: true });
        }
        return;
      }

      // Priority 3: Interactive 3D Couple Pixel Frame on the brick wall
      if (galleryRaycastTargets.length > 0) {
        const galleryHits = raycaster.intersectObjects(galleryRaycastTargets, true);
        const hitGallery = galleryHits.find((h) => h.object.userData?.galleryFrame);
        if (hitGallery) {
          openMemoryGallery();
          return;
        }
      }

      // Priority 4: 3D Boongood Wall Logos (Brick-wall Signboard & Left-wall Floating 3D Sculpture)
      if (logoRaycastTargets.length > 0) {
        const logoHits = raycaster.intersectObjects(logoRaycastTargets, true);
        const hitLogo = logoHits.find((h) => h.object.userData?.boongoodLogo);
        if (hitLogo) {
          triggerWallLogoHarryWalk(hitLogo.object.userData.boongoodLogo);
          return;
        }
      }

      // Priority 5: 12 Office Zones (excludes NYC exterior backdrop)
      const zoneHits = raycaster.intersectObjects(zoneRaycastTargets, true);
      const hitZone = zoneHits.find((h) => h.object.userData?.zoneId);
      if (hitZone) {
        focusOfficeZone(hitZone.object.userData.zoneId);
      }
    }
  });

  // Debug & automated verification hook (includes live threejs-performance render stats)
  window.__BOONGOOD_APP__ = {
    sceneManager,
    officeEnv,
    characters,
    founders,
    bubbleOverlay,
    worldEngine,
    audio,
    apiClient,
    controlHub,
    chatDrawer,
    ceoMenu,
    memoryGallery,
    settingsModal,
    studioController,
    studioPanel,
    focusOfficeOverview,
    focusSofaPreset,
    openCharacterChat,
    openGloriaMenu,
    openHarryMenu,
    triggerHarryInteraction,
    triggerWallLogoHarryWalk,
    triggerHudLogoHarryWalk,
    openMemoryGallery,
    focusOfficeCharacter: (id, opts) => openCharacterChat(id, opts),
    focusOfficeZone,
    enterStudioMode,
    exitStudioMode,
    getRenderStats: () => sceneManager.getRenderStats(),
  };

  // Warm shader programs asynchronously when supported (zero warning on browsers without the extension)
  if (
    sceneManager.renderer.extensions?.has?.('KHR_parallel_shader_compile') &&
    typeof sceneManager.renderer.compileAsync === 'function'
  ) {
    sceneManager.renderer.compileAsync(sceneManager.scene, sceneManager.camera).catch(() => {});
  }

  // Main 60fps animation loop via renderer.setAnimationLoop (threejs-performance standard)
  const followTargetVec = new THREE.Vector3();
  const followCamVec = new THREE.Vector3();
  let lastTime = performance.now();

  function tick(now) {
    if (document.hidden) {
      lastTime = now;
      return;
    }
    const dt = Math.max(0.001, Math.min((now - lastTime) / 1000, 0.08));
    lastTime = now;

    const width = canvasContainer.clientWidth || window.innerWidth;
    const height = canvasContainer.clientHeight || window.innerHeight;

    worldEngine.update(dt);
    officeEnv.update(dt);

    for (const rig of characters.values()) {
      rig.update(dt);
    }
    for (const rig of founders.values()) {
      rig.update(dt);
    }

    // Gentle camera tracking when in Follow preset and not manually dragging
    if (!studioController.active && cameraPreset === 'follow' && followedCharacterId && !chatDrawer.open) {
      const rig = characters.get(followedCharacterId);
      if (rig) {
        const p = rig.root.position;
        followTargetVec.set(p.x, p.y + 1.05, p.z);
        followCamVec.set(p.x + 1.6, p.y + 3.2, p.z + 4.8);
        const alpha = 1 - Math.exp(-3.5 * dt);
        sceneManager.controls.target.lerp(followTargetVec, alpha);
        sceneManager.camera.position.lerp(followCamVec, alpha * 0.6);
      }
    }

    bubbleOverlay.setStudioPortraitHidden(
      studioController.active && studioController.viewMode === 'portrait'
    );
    bubbleOverlay.update(sceneManager.camera, width, height);

    emotes.update(dt);
    sceneManager.update(dt);
  }

  sceneManager.renderer.setAnimationLoop(tick);

  // Release GPU buffers & textures cleanly when unloading
  window.addEventListener('pagehide', () => {
    realtimeBridge.disconnect?.();
    for (const rig of characters.values()) {
      rig.dispose?.();
      disposeObject3D(rig.root);
    }
    for (const rig of founders.values()) {
      rig.dispose?.();
      disposeObject3D(rig.root);
    }
    officeEnv.dispose();
    sceneManager.dispose();
  });
}

bootstrapApp();
