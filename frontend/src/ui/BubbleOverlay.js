import * as THREE from 'three';
import { CHARACTER_META, CHARACTER_ORDER } from '../3d/characters/CharacterMeta.js';

/**
 * 2D HTML Speech Bubble & Name Tag Overlay projected from 3D character head anchors.
 * Clamps horizontal & vertical screen coordinates so bubbles never clip off mobile portrait
 * or desktop edges, while shifting the tail arrow accurately toward the speaking character.
 */
export class BubbleOverlay {
  constructor(container, charactersMap) {
    this.container = container;
    this.characters = charactersMap;
    this.projVec = new THREE.Vector3();

    this.nameTags = new Map();
    this.bubbles = new Map();
    this.activeBubbleState = new Map(); // characterId -> { text, badge, isThinking }
    this.hiddenForStudioPortrait = false;

    this._initDom();
  }

  _initDom() {
    this.container.innerHTML = '';

    for (const id of CHARACTER_ORDER) {
      const meta = CHARACTER_META[id];

      // 1. Compact character name pill
      const tag = document.createElement('div');
      tag.className = 'char-name-tag';
      tag.dataset.charTag = id;
      tag.innerHTML = `<span class="char-tag-dot" style="background:${meta.accentColor}"></span>${meta.name}`;
      this.container.appendChild(tag);
      this.nameTags.set(id, tag);

      // 2. Expressive speech bubble card
      const bubble = document.createElement('div');
      bubble.className = 'speech-bubble hidden';
      bubble.dataset.charBubble = id;
      bubble.style.setProperty('--char-accent', meta.accentColor);
      bubble.innerHTML = `
        <div class="speech-bubble-header">
          <span class="speech-speaker-pill" style="background:${meta.accentColor}">${meta.name}</span>
          <span class="speech-badge"></span>
        </div>
        <div class="speech-bubble-text"></div>
        <div class="speech-bubble-tail"></div>
      `;
      this.container.appendChild(bubble);
      this.bubbles.set(id, bubble);
    }
  }

  setStudioPortraitHidden(hidden) {
    this.hiddenForStudioPortrait = Boolean(hidden);
  }

  /**
   * Displays a speech bubble above characterId.
   */
  showBubble(characterId, { text, badge = '', isThinking = false } = {}) {
    const bubble = this.bubbles.get(characterId);
    if (!bubble) return;

    const badgeEl = bubble.querySelector('.speech-badge');
    const textEl = bubble.querySelector('.speech-bubble-text');

    if (badgeEl) {
      badgeEl.textContent = badge || '';
      badgeEl.style.display = badge ? 'inline-flex' : 'none';
    }
    if (textEl) {
      textEl.textContent = text || '';
    }

    bubble.classList.toggle('thinking', Boolean(isThinking));
    bubble.classList.remove('hidden');
    // Restart pop-in keyframe smoothly
    bubble.classList.remove('pop-in');
    void bubble.offsetWidth;
    bubble.classList.add('pop-in');

    this.activeBubbleState.set(characterId, { text, badge, isThinking });
  }

  hideBubble(characterId) {
    const bubble = this.bubbles.get(characterId);
    if (bubble) {
      bubble.classList.add('hidden');
      bubble.classList.remove('pop-in', 'thinking');
    }
    this.activeBubbleState.delete(characterId);
  }

  clearAllBubbles() {
    for (const id of CHARACTER_ORDER) {
      this.hideBubble(id);
    }
  }

  hasActiveBubble(characterId) {
    return this.activeBubbleState.has(characterId);
  }

  getActiveBubblesSnapshot() {
    const out = {};
    for (const [id, data] of this.activeBubbleState.entries()) {
      out[id] = { ...data };
    }
    return out;
  }

  update(camera, viewportWidth, viewportHeight) {
    camera.updateMatrixWorld();

    for (const [id, rig] of this.characters.entries()) {
      const tag = this.nameTags.get(id);
      const bubble = this.bubbles.get(id);
      const hasBubble = this.activeBubbleState.has(id);

      if (this.hiddenForStudioPortrait) {
        if (tag) tag.style.display = 'none';
        if (bubble) bubble.classList.add('hidden');
        continue;
      }

      rig.getWorldHeadTop(this.projVec);
      this.projVec.project(camera);

      const inFront = this.projVec.z < 1 && this.projVec.z > -1;
      const sx = (this.projVec.x * 0.5 + 0.5) * viewportWidth;
      const sy = (-this.projVec.y * 0.5 + 0.5) * viewportHeight;

      if (hasBubble && bubble && inFront) {
        bubble.classList.remove('hidden');
        if (tag) tag.style.display = 'none';

        const isMobile = viewportWidth < 600;
        const maxBubbleW = isMobile ? Math.min(256, viewportWidth - 24) : 296;
        const halfW = Math.min(bubble.offsetWidth || maxBubbleW, maxBubbleW) * 0.5;
        const margin = 12;

        const clampedX = Math.max(margin + halfW, Math.min(viewportWidth - margin - halfW, sx));
        const clampedY = Math.max(72, Math.min(viewportHeight - 92, sy - 10));
        const tailOffset = Math.max(-halfW + 18, Math.min(halfW - 18, sx - clampedX));

        bubble.style.left = `${clampedX}px`;
        bubble.style.top = `${clampedY}px`;
        bubble.style.setProperty('--tail-offset', `${tailOffset}px`);
      } else {
        if (bubble && !hasBubble) {
          bubble.classList.add('hidden');
        }
        if (tag) {
          tag.style.display = inFront ? 'inline-flex' : 'none';
          if (inFront) {
            tag.style.left = `${sx}px`;
            tag.style.top = `${sy}px`;
          }
        }
      }
    }
  }
}
