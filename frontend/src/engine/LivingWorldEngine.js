import * as THREE from 'three';
import { CHARACTER_META, CHARACTER_ORDER } from '../3d/characters/CharacterMeta.js';
import {
  ALL_ZONE_IDS,
  CEO_APPROVAL_SPOT,
  CHARACTER_HOME_ZONE,
  ZONE_DEFINITIONS,
} from '../3d/environment/OfficeLayout.js';
import { LoreRepository } from './LoreRepository.js';
import { ShuffleBag } from './ShuffleBag.js';
import { WaypointNav } from './WaypointNav.js';

const TIME_SLOT_LABELS = {
  morning: '☀️ Chào buổi sáng',
  noon: '🍱 Chào buổi trưa',
  afternoon: '☕ Chào buổi chiều',
  evening: '🌙 Chào buổi tối',
};

const AMBIENT_HANGOUT_ZONES = [
  'orange_sofa',
  'coffee_counter',
  'foosball_table',
  'chick_duck_corner',
  'purple_door',
  'monica_secret_closet',
];

/**
 * Zero-Token Living World Director Engine (Milestone 3 + Milestone 4 Audio & Autonomous Sync).
 * Drives autonomous Friends daily life, A* navigation, duo/group skits, mid_joiner sprint-ins,
 * Joey's delay_ms comedic beats, time-of-day greetings for sếp Bông, 12-zone prop scenes,
 * 3-level escalating poke reactions, work-event celebrations, and CEO Approval staging.
 */
export class LivingWorldEngine {
  constructor({
    characters,
    officeEnv,
    sceneManager,
    bubbleOverlay,
    emotes,
    audio = null,
    getFollowedCharacterId = null,
    onToast,
  }) {
    this.characters = characters;
    this.officeEnv = officeEnv;
    this.sceneManager = sceneManager;
    this.bubbleOverlay = bubbleOverlay;
    this.emotes = emotes;
    this.audio = audio;
    this.getFollowedCharacterId = getFollowedCharacterId;
    this.onToast = onToast;

    this.lore = new LoreRepository();
    this.nav = new WaypointNav(characters);

    this.paused = false;
    this.timeScale = 1.0;
    this._elapsedMs = 0;

    // Frame-driven pausable timers: { remainingMs, resolve, checkValidFn }
    this._timers = [];

    // Scene token management for clean preemption when user clicks a prop or pokes
    this._sceneSeq = 0;
    this._activeScene = null;

    // Per-character poke tracker, individual speech tokens & locked agents (chat/autonomous)
    this._pokeTrackers = new Map();
    this._soloTokens = new Map();
    this._lockedCharacters = new Set();

    // Balanced autonomous director rotation
    this._directorModeBag = new ShuffleBag([
      'duo',
      'solo',
      'group_mid',
      'duo',
      'wander_solo',
      'group',
    ]);
    this._directorCooldownMs = 4500;
    this._greetedOnBoot = false;
    this._bootGreetTimerMs = 180;
    this._bootFrames = 0;

    this._tmpVec = new THREE.Vector3();
  }

  setPaused(paused) {
    const next = Boolean(paused);
    if (this.paused === next) return;
    this.paused = next;
    if (next) {
      this.cancelAllScenes();
    } else {
      this._directorCooldownMs = 2800;
    }
  }

  setCharacterLocked(characterId, locked) {
    if (locked) {
      this._lockedCharacters.add(characterId);
      this._cancelSoloToken(characterId);
      this.nav.stopCharacter(characterId, false);
    } else {
      this._lockedCharacters.delete(characterId);
    }
  }

  isCharacterAvailable(characterId) {
    if (this._lockedCharacters.has(characterId)) return false;
    const rig = this.characters.get(characterId);
    if (!rig) return false;
    return rig.state === 'IDLE';
  }

  getAvailableSet() {
    const set = new Set();
    for (const id of CHARACTER_ORDER) {
      if (this.isCharacterAvailable(id)) {
        set.add(id);
      }
    }
    return set;
  }

  _nextSceneToken(type, participants = []) {
    this._sceneSeq += 1;
    const token = this._sceneSeq;
    this._activeScene = { token, type, participants: [...participants] };
    return token;
  }

  _isSceneTokenValid(token) {
    return !this.paused && this._activeScene?.token === token;
  }

  _nextSoloToken(characterId) {
    const next = (this._soloTokens.get(characterId) || 0) + 1;
    this._soloTokens.set(characterId, next);
    return next;
  }

  _cancelSoloToken(characterId) {
    const next = (this._soloTokens.get(characterId) || 0) + 1;
    this._soloTokens.set(characterId, next);
    const rig = this.characters.get(characterId);
    if (rig) {
      rig.setSpeaking(false);
      rig.setGesture('idle_talk');
    }
    this.bubbleOverlay.hideBubble(characterId);
  }

  cancelAllScenes() {
    this._sceneSeq += 1;
    this._activeScene = null;
    for (const id of CHARACTER_ORDER) {
      this._cancelSoloToken(id);
      this.nav.stopCharacter(id, false);
      const rig = this.characters.get(id);
      if (rig) {
        rig.setSpeaking(false);
        rig.setWalking(false, 1.0);
        rig.setGesture('idle_talk');
        rig.setExpression('happy');
      }
    }
    this.bubbleOverlay.clearAllBubbles();
    // Flush waiting timers immediately as cancelled
    const pending = this._timers.splice(0, this._timers.length);
    for (const t of pending) {
      t.resolve(false);
    }
  }

  _wait(ms, checkValidFn = null) {
    const scaled = Math.max(16, ms / Math.max(0.1, this.timeScale));
    return new Promise((resolve) => {
      this._timers.push({
        remainingMs: scaled,
        checkValidFn,
        resolve,
      });
    });
  }

  _computeHoldDurationMs(text) {
    const len = (text || '').length;
    return Math.max(3200, Math.min(6200, 2500 + len * 30));
  }

  _relaxCharacterAfterSpeech(characterId, expressionAfter = 'happy') {
    const rig = this.characters.get(characterId);
    if (!rig) return;
    rig.setSpeaking(false);
    rig.setGesture('idle_talk');
    if (expressionAfter) {
      rig.setExpression(expressionAfter);
    }
    this.bubbleOverlay.hideBubble(characterId);
  }

  /**
   * Executes a single DialogueLine with optional Joey delay_ms beat, synced 512×512 face expression,
   * articulated body_gesture, lip-sync, 2D speech bubble, listener head-turning, and 3D emote particles.
   */
  async _performLine(line, { badge = '', listeners = [], isValid }) {
    if (!isValid()) return false;
    const speakerId = line.character_id;
    const speakerRig = this.characters.get(speakerId);
    if (!speakerRig) return false;

    // Listeners orient gently toward the active speaker (blended forward so faces stay visible)
    const spPos = speakerRig.root.position;
    for (const otherId of listeners) {
      if (otherId === speakerId) continue;
      const otherRig = this.characters.get(otherId);
      if (!otherRig || this.nav.isMoving(otherId)) continue;
      const blendX = spPos.x * 0.72 + otherRig.root.position.x * 0.28;
      const blendZ = spPos.z * 0.65 + (otherRig.root.position.z + 2.2) * 0.35;
      otherRig.lookAtWorldPoint(new THREE.Vector3(blendX, 0, blendZ));
    }

    // Optional comedic delayed reaction (e.g. Joey's 3000ms blank stare before realization!)
    if (line.delay_ms && line.delay_ms > 0) {
      speakerRig.setSpeaking(false);
      speakerRig.setExpression('neutral');
      speakerRig.setGesture('idle_talk');
      this.bubbleOverlay.showBubble(speakerId, {
        text: '💭 ...',
        badge: 'Đang ngẫm nghĩ...',
        isThinking: true,
      });
      const okDelay = await this._wait(line.delay_ms, isValid);
      if (!okDelay || !isValid()) {
        return false;
      }
    }

    // Apply synchronized acting!
    const expr = line.face_expression || 'happy';
    const gest = line.body_gesture || 'idle_talk';
    speakerRig.setExpression(expr);
    speakerRig.setGesture(gest);
    speakerRig.setSpeaking(true);

    this.bubbleOverlay.showBubble(speakerId, {
      text: line.text,
      badge,
      isThinking: false,
    });
    if (this.bubbleOverlay.bubblesEnabled) {
      this.audio?.playBubblePop();
    }
    this.audio?.speakCharacterLine(speakerId, line.text);

    speakerRig.getWorldHeadTop(this._tmpVec);
    this.emotes.burstForExpression(this._tmpVec, expr);

    const holdMs = this._computeHoldDurationMs(line.text);
    const okHold = await this._wait(holdMs, isValid);

    if (!okHold || !isValid()) {
      return false;
    }

    speakerRig.setSpeaking(false);
    this.bubbleOverlay.hideBubble(speakerId);

    // Relax extreme gestures into natural conversational stance between turns
    speakerRig.setGesture('idle_talk');
    if (expr === 'panic' || expr === 'shock' || expr === 'angry' || expr === 'hands_up_panic') {
      speakerRig.setExpression('neutral');
    }

    await this._wait(260, isValid);
    return isValid();
  }

  /**
   * 1. Time-of-Day Greeting for "sếp Bông" (morning / noon / afternoon / evening).
   */
  async triggerTimeOfDayGreeting(characterId = null, overrideSlot = null) {
    if (this.paused) return null;
    const slot = overrideSlot || LoreRepository.getTimeSlot();
    const available = Array.from(this.getAvailableSet());
    const targetId =
      characterId ||
      available[Math.floor(Math.random() * available.length)] ||
      'rachel';

    const line = this.lore.pickGreeting(targetId, slot);
    if (!line) return null;

    const soloToken = this._nextSoloToken(targetId);
    const isValid = () => !this.paused && this._soloTokens.get(targetId) === soloToken;

    const rig = this.characters.get(targetId);
    if (rig) {
      this.nav.stopCharacter(targetId, false);
      rig.lookAtWorldPoint(this.sceneManager.camera.position);
    }

    await this._performLine(line, {
      badge: TIME_SLOT_LABELS[slot] || '👋 Chào sếp Bông',
      listeners: [],
      isValid,
    });

    if (isValid()) {
      this._relaxCharacterAfterSpeech(targetId, 'happy');
    }
    return { characterId: targetId, slot, line };
  }

  /**
   * 2. Three-Level Escalating Character Poke Reaction (level_1 -> level_2 -> level_3).
   */
  async handleCharacterPoke(characterId) {
    if (this.paused) return null;
    const rig = this.characters.get(characterId);
    if (!rig) return null;

    // Clear any other active solo/greeting/skit bubble so the poked character has clean spotlight
    this.cancelAllScenes();

    const nowMs = performance.now();
    const prev = this._pokeTrackers.get(characterId) || { count: 0, lastAt: 0 };
    const withinStreak = nowMs - prev.lastAt <= 9500;
    const level = withinStreak ? Math.min(3, prev.count + 1) : 1;
    this._pokeTrackers.set(characterId, { count: level, lastAt: nowMs });

    const reaction = this.lore.pickPokeReaction(characterId, level);
    if (!reaction) return null;

    const levelBadges = {
      1: '👋 Chạm nhẹ (1/3)',
      2: '😆 Chọc ghẹo (2/3)',
      3: '🔥 Bùng nổ! (3/3)',
    };

    const soloToken = this._nextSoloToken(characterId);
    const isValid = () => !this.paused && this._soloTokens.get(characterId) === soloToken;

    rig.lookAtWorldPoint(this.sceneManager.camera.position);

    // Extra burst on Level 3 meltdown!
    if (level === 3) {
      rig.getWorldHeadTop(this._tmpVec);
      this.emotes.burstForExpression(this._tmpVec, reaction.face_expression || 'panic');
    }

    this._directorCooldownMs = Math.max(this._directorCooldownMs, 5500);

    await this._performLine(reaction, {
      badge: levelBadges[level],
      listeners: [],
      isValid,
    });

    if (isValid()) {
      this._relaxCharacterAfterSpeech(characterId, 'happy');
    }

    return { characterId, level, reaction };
  }

  /**
   * 3. 12-Zone Interactive Prop / Desk Scene (zone_interactions.json).
   */
  async handleZoneInteraction(zoneId) {
    if (this.paused || !ZONE_DEFINITIONS[zoneId]) return null;

    // Preempt any running scene so user zone click responds immediately
    this.cancelAllScenes();

    const interaction = this.lore.pickZoneInteraction(zoneId, this.getAvailableSet());
    if (!interaction) return null;

    const participants = interaction.participants || [];
    const token = this._nextSceneToken('zone', participants);
    const isValid = () => this._isSceneTokenValid(token);

    const def = ZONE_DEFINITIONS[zoneId];
    this.onToast?.(`📍 ${def.label}`);

    // Walk required participants briskly to open-arc spots at this zone
    const spots = this.nav.computeGatheringSpots(zoneId, participants.length);
    await Promise.all(
      participants.map((charId, idx) =>
        this.nav.walkCharacterTo(charId, spots[idx].position, {
          lookTarget: spots[idx].lookTarget,
          speedMultiplier: 1.4,
        })
      )
    );

    if (!isValid()) return null;

    // Trigger zone prop animation again right as they arrive (e.g. Monica's secret closet rattle)
    this.officeEnv.triggerZoneEffect(zoneId);
    const badge = `📍 ${def.shortLabel}${interaction.episode_ref ? ` · ${interaction.episode_ref}` : ''}`;

    for (const line of interaction.lines) {
      const ok = await this._performLine(line, {
        badge,
        listeners: participants,
        isValid,
      });
      if (!ok) break;
    }

    if (isValid()) {
      for (const id of participants) {
        this._relaxCharacterAfterSpeech(id, 'happy');
      }
      this._activeScene = null;
      this._directorCooldownMs = 5200;
    }
    return interaction;
  }

  /**
   * 4. Solo Banter Monologue (solo_banter.json — 96 lines).
   */
  async triggerSoloBanter(characterId = null, category = null) {
    if (this.paused) return null;
    const available = Array.from(this.getAvailableSet());
    if (available.length === 0) return null;

    const targetId =
      characterId && available.includes(characterId)
        ? characterId
        : available[Math.floor(Math.random() * available.length)];

    const item = this.lore.pickSoloBanter(targetId, category);
    if (!item) return null;

    const token = this._nextSceneToken('solo', [targetId]);
    const isValid = () => this._isSceneTokenValid(token);

    const rig = this.characters.get(targetId);
    if (rig) {
      // Turn warmly toward front-center viewer
      const pos = rig.root.position;
      rig.lookAtWorldPoint(new THREE.Vector3(pos.x * 0.5, 0, pos.z + 5.0));
    }

    const catLabels = {
      iconic_classic: '🎬 Kinh điển',
      deep_cut_lore: '💎 Deep Lore',
      office_mood: '💼 BoonGood',
    };
    const badge = `${catLabels[item.category] || '💬 Độc thoại'}${item.episode_ref ? ` · ${item.episode_ref}` : ''}`;

    await this._performLine(item, {
      badge,
      listeners: [],
      isValid,
    });

    if (isValid()) {
      this._relaxCharacterAfterSpeech(targetId, 'happy');
      this._activeScene = null;
    }
    return item;
  }

  /**
   * 5. Duo Skit Gathering & Dialogue (duo_skits.json — 36 skits across all 15 pairs).
   */
  async triggerDuoSkit(skitOverride = null) {
    if (this.paused) return null;
    const availableSet = this.getAvailableSet();
    const skit =
      (typeof skitOverride === 'string'
        ? this.lore.getDuoSkitById(skitOverride)
        : skitOverride) || this.lore.pickDuoSkit(availableSet);
    if (!skit) return null;

    this.cancelAllScenes();
    const participants = skit.participants;
    const zoneId = ZONE_DEFINITIONS[skit.preferred_zone] ? skit.preferred_zone : 'orange_sofa';
    const token = this._nextSceneToken('duo', participants);
    const isValid = () => this._isSceneTokenValid(token);

    const spots = this.nav.computeGatheringSpots(zoneId, participants.length);
    await Promise.all(
      participants.map((charId, idx) =>
        this.nav.walkCharacterTo(charId, spots[idx].position, {
          lookTarget: spots[idx].lookTarget,
          speedMultiplier: 1.25,
        })
      )
    );

    if (!isValid()) return null;

    const badge = `🎭 ${skit.episode_ref || 'Friends Duo'}`;
    for (const line of skit.lines) {
      const ok = await this._performLine(line, {
        badge,
        listeners: participants,
        isValid,
      });
      if (!ok) break;
    }

    if (isValid()) {
      for (const id of participants) {
        this._relaxCharacterAfterSpeech(id, 'happy');
      }
      this._activeScene = null;
    }
    return skit;
  }

  /**
   * 6. Group Skit Gathering + Mid-Joiner Sprint-In + Joey delay_ms (group_skits.json — 22 skits).
   */
  async triggerGroupSkit({ skitId = null, requireMidJoiner = false } = {}) {
    if (this.paused) return null;
    const availableSet = this.getAvailableSet();
    const skit = skitId
      ? this.lore.getGroupSkitById(skitId)
      : this.lore.pickGroupSkit(availableSet, { requireMidJoiner });
    if (!skit) return null;

    this.cancelAllScenes();
    const participants = skit.participants;
    const midJoiner = skit.mid_joiner || null;
    const midJoinerId = midJoiner?.character_id || null;
    const zoneId = ZONE_DEFINITIONS[skit.preferred_zone] ? skit.preferred_zone : 'orange_sofa';

    const token = this._nextSceneToken('group', participants);
    const isValid = () => this._isSceneTokenValid(token);

    // Reserve spots for ALL participants (placing mid_joiner on an outer accessible wing of the arc)
    const orderedIds = midJoinerId
      ? [...participants.filter((id) => id !== midJoinerId), midJoinerId]
      : [...participants];
    const spots = this.nav.computeGatheringSpots(zoneId, orderedIds.length);
    const spotByChar = new Map();
    orderedIds.forEach((id, idx) => spotByChar.set(id, spots[idx]));

    // Ensure mid_joiner starts at a noticeable distance (>= 3.6m away) so their sprint-in is dramatic!
    if (midJoinerId) {
      const joinerRig = this.characters.get(midJoinerId);
      const targetSpot = spotByChar.get(midJoinerId)?.position;
      if (joinerRig && targetSpot) {
        const curDist = Math.hypot(
          joinerRig.root.position.x - targetSpot[0],
          joinerRig.root.position.z - targetSpot[1]
        );
        if (curDist < 3.6) {
          const altZone =
            zoneId === 'purple_door'
              ? CHARACTER_HOME_ZONE[midJoinerId] || 'coffee_counter'
              : 'purple_door';
          const stageSpot = ZONE_DEFINITIONS[altZone]?.standSpot || [-5.9, 0, -4.45];
          this.nav.walkCharacterTo(midJoinerId, [stageSpot[0], stageSpot[2]], {
            speedMultiplier: 1.35,
          });
        }
      }
    }

    // Gather initial group members first
    const initialMembers = orderedIds.filter((id) => id !== midJoinerId);
    await Promise.all(
      initialMembers.map((id) => {
        const sp = spotByChar.get(id);
        if (!sp) return Promise.resolve(true);
        return this.nav.walkCharacterTo(id, sp.position, {
          lookTarget: sp.lookTarget,
          speedMultiplier: 1.28,
        });
      })
    );

    if (!isValid()) return null;

    const badge = `🎬 Nhóm · ${skit.episode_ref || 'Central Perk'}`;
    const activeListeners = [...initialMembers];

    for (let turnIdx = 0; turnIdx < skit.lines.length; turnIdx += 1) {
      if (!isValid()) break;

      // Check if mid_joiner dashes in right on this turn!
      if (midJoiner && midJoinerId && turnIdx === midJoiner.join_at_turn) {
        const joinerRig = this.characters.get(midJoinerId);
        const joinSpot = spotByChar.get(midJoinerId);
        const style = midJoiner.approach_style || 'run_in';
        const dashSpeed =
          style === 'storm_in' || style === 'run_in'
            ? 1.75
            : style.startsWith('slide_in')
              ? 1.55
              : 1.4;

        if (joinerRig) {
          if (style === 'slide_in_with_coffee') joinerRig.coffeeProp.visible = true;
          if (style === 'slide_in_with_guitar') joinerRig.guitarProp.visible = true;
          this.onToast?.(`🏃 ${CHARACTER_META[midJoinerId].name} bất ngờ chạy tới nhập hội!`);
        }

        // Initial members glance toward the incoming mid-joiner
        if (joinerRig) {
          for (const mId of initialMembers) {
            this.characters.get(mId)?.lookAtWorldPoint(joinerRig.root.position);
          }
        }

        if (joinSpot) {
          await this.nav.walkCharacterTo(midJoinerId, joinSpot.position, {
            lookTarget: joinSpot.lookTarget,
            speedMultiplier: dashSpeed,
            priorityFootstep: true,
          });
        }

        if (!isValid()) break;
        activeListeners.push(midJoinerId);
      }

      const line = skit.lines[turnIdx];
      const ok = await this._performLine(line, {
        badge,
        listeners: activeListeners,
        isValid,
      });
      if (!ok) break;
    }

    if (isValid()) {
      for (const id of participants) {
        this._relaxCharacterAfterSpeech(id, 'happy');
      }
      this._activeScene = null;
    }
    return skit;
  }

  /**
   * 7. Work Event Reactions (on_task_start | on_approval_ready | on_saved_to_drive).
   */
  async triggerWorkEvent(eventType, characterId) {
    if (this.paused) return null;
    const reaction = this.lore.pickWorkEventReaction(eventType, characterId);
    if (!reaction) return null;

    const eventBadges = {
      on_task_start: '⚡ Bắt đầu tác vụ',
      on_approval_ready: '📋 Chờ sếp Bông duyệt',
      on_saved_to_drive: '📁 Đã lưu Google Drive (0 token)',
    };

    if (eventType === 'on_approval_ready') {
      this.audio?.playNotificationTing('approval');
    } else if (eventType === 'on_saved_to_drive') {
      this.audio?.playNotificationTing('saved');
    }

    const soloToken = this._nextSoloToken(characterId);
    const isValid = () => !this.paused && this._soloTokens.get(characterId) === soloToken;

    const rig = this.characters.get(characterId);
    if (rig) {
      this.nav.stopCharacter(characterId, false);
      rig.lookAtWorldPoint(this.sceneManager.camera.position);
    }

    await this._performLine(reaction, {
      badge: eventBadges[eventType] || '💼 Công việc',
      listeners: [],
      isValid,
    });

    if (isValid()) {
      this._relaxCharacterAfterSpeech(characterId, 'happy');
    }
    return reaction;
  }

  /**
   * Synchronizes an agent's live 3D state & position for Autonomous Mode (WORKING / WAITING_APPROVAL / IDLE):
   * - WORKING: pauses random wandering and sends character back to their personal work desk.
   * - WAITING_APPROVAL: walks character out to the amber-lit CEO Sign-Off spot & fires `on_approval_ready` + ting!
   * - IDLE: unlocks character to resume normal 0-token Central Perk life.
   */
  async syncAgentWorkState(characterId, nextState, { announce = true } = {}) {
    const rig = this.characters.get(characterId);
    if (!rig) return;
    const prevState = rig.state;
    rig.setAgentState(nextState);

    // Update amber CEO Sign-Off beacon visibility based on whether ANY agent awaits approval
    const anyWaiting = Array.from(this.characters.values()).some(
      (r) => r.state === 'WAITING_APPROVAL'
    );
    this.officeEnv.setApprovalBeaconActive(anyWaiting);

    if (nextState === 'WORKING' || nextState === 'COLLABORATING') {
      if (this._activeScene?.participants?.includes(characterId)) {
        this.cancelAllScenes();
      }
      this.setCharacterLocked(characterId, true);
      const deskZone = ZONE_DEFINITIONS[CHARACTER_HOME_ZONE[characterId]];
      if (deskZone) {
        await this.nav.walkCharacterTo(characterId, [deskZone.standSpot[0], deskZone.standSpot[2]], {
          lookTarget: [deskZone.lookTarget[0], deskZone.lookTarget[2]],
          speedMultiplier: 1.35,
          priorityFootstep: true,
        });
      }
      rig.setExpression('obsessive_intense');
      rig.setGesture('idle_talk');
      if (announce && prevState !== 'WORKING') {
        this.triggerWorkEvent('on_task_start', characterId);
      }
    } else if (nextState === 'WAITING_APPROVAL') {
      if (this._activeScene?.participants?.includes(characterId)) {
        this.cancelAllScenes();
      }
      this.setCharacterLocked(characterId, true);
      // Offset gently if multiple agents are waiting simultaneously
      const waitingList = CHARACTER_ORDER.filter(
        (id) => this.characters.get(id)?.state === 'WAITING_APPROVAL'
      );
      const slotIdx = Math.max(0, waitingList.indexOf(characterId));
      const offsetX = (slotIdx - (waitingList.length - 1) * 0.5) * 0.85;
      const targetPos = [CEO_APPROVAL_SPOT.position[0] + offsetX, CEO_APPROVAL_SPOT.position[2]];

      await this.nav.walkCharacterTo(characterId, targetPos, {
        lookTarget: [CEO_APPROVAL_SPOT.lookTarget[0], CEO_APPROVAL_SPOT.lookTarget[2]],
        speedMultiplier: 1.35,
        priorityFootstep: true,
      });
      rig.setExpression('happy');
      rig.setGesture('wave');
      if (announce && prevState !== 'WAITING_APPROVAL') {
        this.triggerWorkEvent('on_approval_ready', characterId);
      }
    } else {
      this.setCharacterLocked(characterId, false);
    }
  }

  /**
   * Triggers celebratory 0-token `on_saved_to_drive` cheer from a free colleague in the office
   * (or the active agent themselves if everyone else is busy).
   */
  celebrateDriveSave(sourceAgentId) {
    this.audio?.playNotificationTing('saved');
    const freePeers = Array.from(this.getAvailableSet()).filter((id) => id !== sourceAgentId);
    const cheerId =
      freePeers.length > 0
        ? freePeers[Math.floor(Math.random() * freePeers.length)]
        : sourceAgentId;
    this.triggerWorkEvent('on_saved_to_drive', cheerId);
  }

  /**
   * Ambient stroll + optional solo remark so the office feels alive between skits.
   */
  async _runWanderAndBanter() {
    const available = Array.from(this.getAvailableSet());
    if (available.length === 0) return;

    const charId = available[Math.floor(Math.random() * available.length)];
    const goHome = Math.random() < 0.42;
    const zoneId = goHome
      ? CHARACTER_HOME_ZONE[charId]
      : AMBIENT_HANGOUT_ZONES[Math.floor(Math.random() * AMBIENT_HANGOUT_ZONES.length)];

    const token = this._nextSceneToken('wander', [charId]);
    const isValid = () => this._isSceneTokenValid(token);

    const spots = this.nav.computeGatheringSpots(zoneId, 1);
    await this.nav.walkCharacterTo(charId, spots[0].position, {
      lookTarget: spots[0].lookTarget,
      speedMultiplier: 1.0,
    });

    if (!isValid()) return;

    const item = this.lore.pickSoloBanter(charId);
    if (item) {
      await this._performLine(item, {
        badge: `💬 ${item.episode_ref || 'BoonGood'}`,
        listeners: [],
        isValid,
      });
    }

    if (isValid()) {
      this._relaxCharacterAfterSpeech(charId, 'happy');
      this._activeScene = null;
    }
  }

  _tickDirector(dtMs) {
    if (this.paused) return;

    // Boot-time greeting for sếp Bông right after the initial scene paints!
    if (!this._greetedOnBoot) {
      this._bootFrames += 1;
      this._bootGreetTimerMs -= dtMs;
      if (this._bootGreetTimerMs <= 0 || this._bootFrames >= 3) {
        this._greetedOnBoot = true;
        this.triggerTimeOfDayGreeting();
      }
      return;
    }

    if (this._activeScene) return;

    this._directorCooldownMs -= dtMs;
    if (this._directorCooldownMs > 0) return;

    this._directorCooldownMs = 4600 + Math.random() * 3200;

    const availableCount = this.getAvailableSet().size;
    if (availableCount === 0) return;

    const mode = this._directorModeBag.next();
    if ((mode === 'group_mid' || mode === 'group') && availableCount >= 4) {
      this.triggerGroupSkit({ requireMidJoiner: mode === 'group_mid' });
    } else if (mode === 'duo' && availableCount >= 2) {
      this.triggerDuoSkit();
    } else if (mode === 'wander_solo') {
      this._runWanderAndBanter();
    } else {
      this.triggerSoloBanter();
    }
  }

  /**
   * Advances simulation deterministically in fixed sub-steps (useful when tab/CPU is throttled).
   */
  async advanceSimulation(totalSeconds, stepSeconds = 0.05) {
    const steps = Math.max(1, Math.ceil(totalSeconds / stepSeconds));
    for (let i = 0; i < steps; i += 1) {
      this.update(stepSeconds);
      for (const rig of this.characters.values()) {
        rig.update(stepSeconds);
      }
      await Promise.resolve();
      await Promise.resolve();
    }
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.08);
    const scaledDt = safeDt * Math.max(0.1, this.timeScale);
    const dtMs = scaledDt * 1000;
    this._elapsedMs += dtMs;

    if (!this.paused) {
      const followedId = this.getFollowedCharacterId?.() || null;

      // 1. Advance A* waypoint navigation + selective distance-attenuated footstep SFX
      this.nav.update(scaledDt, {
        onFootstep: this.audio
          ? (charId, worldPos, isPriority) => {
              if (isPriority || (followedId && charId === followedId)) {
                const d = this.sceneManager.camera.position.distanceTo(worldPos);
                this.audio.playFootstep(d);
              }
            }
          : null,
      });

      // 2. Advance frame-driven pausable timers
      for (let i = this._timers.length - 1; i >= 0; i -= 1) {
        const timer = this._timers[i];
        if (timer.checkValidFn && !timer.checkValidFn()) {
          this._timers.splice(i, 1);
          timer.resolve(false);
          continue;
        }
        timer.remainingMs -= dtMs;
        if (timer.remainingMs <= 0) {
          this._timers.splice(i, 1);
          timer.resolve(true);
        }
      }

      // 3. Autonomous 0-token daily life director
      this._tickDirector(dtMs);
    }
  }
}
