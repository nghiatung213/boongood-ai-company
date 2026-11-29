import './styles/tokens.css';
import './styles/layout.css';
import './styles/components.css';

import * as THREE from 'three';
import { SceneManager } from './3d/SceneManager.js';
import { EmoteParticles } from './3d/EmoteParticles.js';
import { CHARACTER_META, CHARACTER_ORDER } from './3d/characters/CharacterMeta.js';
import { createCharacter } from './3d/characters/CharacterFactory.js';
import { StudioInspectController } from './3d/StudioInspectController.js';
import { OfficeEnvironment } from './3d/environment/OfficeEnvironment.js';
import {
  CHARACTER_HOME_ZONE,
  ZONE_DEFINITIONS,
  getOfficeOverviewCamera,
} from './3d/environment/OfficeLayout.js';
import { LivingWorldEngine } from './engine/LivingWorldEngine.js';
import { TopToolbar } from './ui/TopToolbar.js';
import { BubbleOverlay } from './ui/BubbleOverlay.js';
import { CharacterDock } from './ui/CharacterDock.js';
import { StudioPanel } from './ui/StudioPanel.js';

function bootstrapApp() {
  const canvasContainer = document.getElementById('canvas-container');
  const bubbleLayer = document.getElementById('bubble-layer');
  const topToolbarEl = document.getElementById('top-toolbar');
  const dockEl = document.getElementById('character-dock');
  const studioPanelEl = document.getElementById('studio-panel');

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

  const sceneManager = new SceneManager(canvasContainer);
  const emotes = new EmoteParticles(sceneManager.scene);

  // Build 12-zone "Central Perk × Monica's Apartment" 3D Office
  const officeEnv = new OfficeEnvironment();
  sceneManager.scene.add(officeEnv.group);
  sceneManager.setStudioStageVisible(false);

  // Build all 6 Vinyl Chibi Friends characters & place them at their personal work desks
  const characters = new Map();
  for (const id of CHARACTER_ORDER) {
    const rig = createCharacter(id);
    characters.set(id, rig);
    sceneManager.scene.add(rig.root);
  }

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

  // 2D Projected Speech Bubble & Name Tag Overlay
  const bubbleOverlay = new BubbleOverlay(bubbleLayer, characters);

  // Zero-Token Living World Engine (reads all 5 Friends × BoonGood JSON lore files)
  const worldEngine = new LivingWorldEngine({
    characters,
    officeEnv,
    sceneManager,
    bubbleOverlay,
    emotes,
    onToast: showZoneToast,
  });

  // Studio Inspect Mode (accessible anytime via TopToolbar "🎭 Studio")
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

  function focusOfficeOverview(instant = false) {
    const isMobile = window.innerWidth < 760;
    const cam = getOfficeOverviewCamera(isMobile);
    sceneManager.focusCamera(cam.position, cam.target, instant);
    officeEnv.highlightZone(null);
    for (const rig of characters.values()) {
      rig.setSelected(false);
    }
    characterDock.setSelected(null);
  }

  function focusOfficeCharacter(characterId, { triggerPoke = false } = {}) {
    const rig = characters.get(characterId);
    if (!rig) return;

    const alreadySelected = characterDock.selectedId === characterId;
    for (const [id, r] of characters.entries()) {
      r.setSelected(id === characterId);
    }
    officeEnv.highlightZone(null);
    characterDock.setSelected(characterId);

    // Smooth camera focus gently in front of the selected character (avoid re-gliding on rapid pokes)
    if (!alreadySelected) {
      const pos = rig.root.position;
      const isMobile = window.innerWidth < 760;
      const dir = new THREE.Vector3(0 - pos.x * 0.35, 0, 1).normalize();

      const dist = isMobile ? 4.5 : 3.8;
      const camPos = new THREE.Vector3(
        pos.x + dir.x * dist,
        pos.y + (isMobile ? 2.35 : 2.1),
        pos.z + dir.z * dist
      );
      const camTarget = new THREE.Vector3(pos.x, pos.y + 1.18, pos.z);
      sceneManager.focusCamera(camPos, camTarget, false);
      showZoneToast(`${CHARACTER_META[characterId].fullName} · ${CHARACTER_META[characterId].role}`);
    }

    if (triggerPoke) {
      worldEngine.handleCharacterPoke(characterId);
    } else if (!worldEngine._activeScene?.participants?.includes(characterId)) {
      worldEngine.handleCharacterPoke(characterId);
    }
  }

  function focusOfficeZone(zoneId) {
    const def = officeEnv.getZoneDefinition(zoneId);
    if (!def) return;
    officeEnv.highlightZone(zoneId);
    officeEnv.triggerZoneEffect(zoneId);
    for (const rig of characters.values()) {
      rig.setSelected(false);
    }
    characterDock.setSelected(null);

    // Frame both the 3D zone prop AND the character gathering spot + overhead speech bubble
    const [zx, zy, zz] = def.position;
    const [sx, , sz] = def.standSpot;
    const [ox, oy, oz] = def.cameraOffset;
    const midX = zx * 0.52 + sx * 0.48;
    const midZ = zz * 0.52 + sz * 0.48;

    sceneManager.focusCamera(
      new THREE.Vector3(midX + ox * 1.18, zy + oy * 1.16, midZ + oz * 1.22),
      new THREE.Vector3(midX, zy + 1.12, midZ),
      false
    );

    worldEngine.handleZoneInteraction(zoneId);
  }

  function enterStudioMode() {
    worldEngine.setPaused(true);
    officeEnv.setVisible(false);
    officeEnv.highlightZone(null);
    characterDock.hide();
    studioController.enter('lineup', false);
    studioPanel.show();
    toolbar.setState({ studioActive: true });
    zoneToastEl.classList.remove('visible');
  }

  function exitStudioMode() {
    studioController.exit();
    studioPanel.hide();
    sceneManager.setStudioStageVisible(false);
    officeEnv.setVisible(true);
    placeCharactersAtHomeDesks();
    characterDock.show();
    toolbar.setState({ studioActive: false });
    focusOfficeOverview(false);
    worldEngine.setPaused(false);
  }

  const characterDock = new CharacterDock(dockEl, {
    onSelectCharacter: (id) => focusOfficeCharacter(id, { triggerPoke: false }),
    onResetOverview: () => focusOfficeOverview(false),
  });

  const toolbar = new TopToolbar(topToolbarEl, {
    onToggleLighting: () => {
      const next = sceneManager.lightingMode === 'day' ? 'evening' : 'day';
      sceneManager.setLightingMode(next);
      officeEnv.setLightingMode(next);
      toolbar.setState({ lightingMode: next });
    },
    onToggleStudio: () => {
      if (studioController.active) {
        exitStudioMode();
      } else {
        enterStudioMode();
      }
    },
  });

  // Start in Isometric Living 3D Office view
  toolbar.setState({ lightingMode: 'day', studioActive: false });
  characterDock.show();
  focusOfficeOverview(true);

  // Raycast click picking for Characters (3-level Poke!) & all 12 Office Zones
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = null;

  canvasContainer.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  canvasContainer.addEventListener('pointerup', (e) => {
    if (!pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;
    if (dist > 7) return;

    const rect = canvasContainer.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, sceneManager.camera);

    // Priority 1: Characters
    const charHits = raycaster.intersectObjects(
      Array.from(characters.values()).map((r) => r.root),
      true
    );
    const hitChar = charHits.find((h) => h.object.userData?.characterId);
    if (hitChar) {
      const id = hitChar.object.userData.characterId;
      if (studioController.active) {
        studioController.selectCharacter(id, true);
        studioPanel.show();
        studioPanel.render();
      } else {
        focusOfficeCharacter(id, { triggerPoke: true });
      }
      return;
    }

    // Priority 2: 12 Office Zones (only when not in Studio Mode)
    if (!studioController.active) {
      const zoneHits = raycaster.intersectObjects(officeEnv.getRaycastTargets(), true);
      const hitZone = zoneHits.find((h) => h.object.userData?.zoneId);
      if (hitZone) {
        focusOfficeZone(hitZone.object.userData.zoneId);
      }
    }
  });

  // Debug & automated verification hook
  window.__BOONGOOD_APP__ = {
    sceneManager,
    officeEnv,
    characters,
    bubbleOverlay,
    worldEngine,
    studioController,
    studioPanel,
    focusOfficeOverview,
    focusOfficeCharacter,
    focusOfficeZone,
    enterStudioMode,
    exitStudioMode,
  };

  // Main 60fps animation loop
  let lastTime = performance.now();

  function tick(now) {
    requestAnimationFrame(tick);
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

    bubbleOverlay.setStudioPortraitHidden(
      studioController.active && studioController.viewMode === 'portrait'
    );
    bubbleOverlay.update(sceneManager.camera, width, height);

    emotes.update(dt);
    sceneManager.update(dt);
  }

  requestAnimationFrame(tick);
}

bootstrapApp();
