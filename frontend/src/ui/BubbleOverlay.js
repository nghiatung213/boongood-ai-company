import * as THREE from 'three';
import { CHARACTER_META, CHARACTER_ORDER } from '../3d/characters/CharacterMeta.js';

/**
 * 2D HTML Speech Bubble & Name Tag Overlay projected from 3D character head anchors.
 * Strictly clamps top/bottom/left/right inside dynamic safe viewport bounds so bubbles
 * NEVER touch the top header bar, side rail, chat drawer, or edges — even on ultra-wide
 * narrow landscape phones like iPhone 16 Pro Max (956×440).
 */
export class BubbleOverlay {
  constructor(container, charactersMap, foundersMap = new Map()) {
    this.container = container;
    this.characters = charactersMap;
    this.founders = foundersMap;
    this.projVec = new THREE.Vector3();

    this.nameTags = new Map();
    this.bubbles = new Map();
    this.activeBubbleState = new Map(); // entityId -> { text, badge, isThinking }
    this.hiddenForStudioPortrait = false;
    this.bubblesEnabled = true;
    this.focusFilterCharId = null; // When ChatDrawer is open, suppress unrelated background banter bubbles

    // Dynamic safe viewport insets updated by layout/drawer/rail state
    this.safeInsets = {
      top: 64,
      bottom: 76,
      left: 14,
      right: 14,
    };

    this._initDom();
  }

  setFocusFilter(characterId) {
    this.focusFilterCharId = characterId || null;
  }

  _initDom() {
    this.container.innerHTML = '';

    // 1. Six Friends AI Agents
    for (const id of CHARACTER_ORDER) {
      const meta = CHARACTER_META[id];
      this._createEntityOverlay(id, {
        tagHtml: `<span class="char-tag-dot" style="background:${meta.accentColor}"></span>${meta.name}`,
        speakerLabel: meta.name,
        accentColor: meta.accentColor,
        tagClass: 'char-name-tag',
      });
    }

    // 2. Strictly separate Founders (Gloria & Harry)
    for (const [id, rig] of this.founders.entries()) {
      const meta = rig.meta;
      this._createEntityOverlay(id, {
        tagHtml: meta.tagLabel || meta.name,
        speakerLabel: meta.tagLabel || meta.name,
        accentColor: meta.accentColor,
        tagClass: `char-name-tag founder-name-tag founder-${id}`,
      });
    }
  }

  _createEntityOverlay(id, { tagHtml, speakerLabel, accentColor, tagClass }) {
    const tag = document.createElement('div');
    tag.className = tagClass;
    tag.dataset.charTag = id;
    tag.innerHTML = tagHtml;
    this.container.appendChild(tag);
    this.nameTags.set(id, tag);

    const bubble = document.createElement('div');
    bubble.className = 'speech-bubble hidden';
    bubble.dataset.charBubble = id;
    bubble.style.setProperty('--char-accent', accentColor);
    bubble.innerHTML = `
      <div class="speech-bubble-header">
        <span class="speech-speaker-pill" style="background:${accentColor}">${speakerLabel}</span>
        <span class="speech-badge"></span>
      </div>
      <div class="speech-bubble-text"></div>
      <div class="speech-bubble-tail"></div>
    `;
    this.container.appendChild(bubble);
    this.bubbles.set(id, bubble);
  }

  setStudioPortraitHidden(hidden) {
    this.hiddenForStudioPortrait = Boolean(hidden);
  }

  setBubblesEnabled(enabled) {
    this.bubblesEnabled = Boolean(enabled);
    if (!this.bubblesEnabled) {
      for (const bubble of this.bubbles.values()) {
        bubble.classList.add('hidden');
      }
    }
  }

  setSafeInsets({ top, bottom, left, right } = {}) {
    if (typeof top === 'number') this.safeInsets.top = top;
    if (typeof bottom === 'number') this.safeInsets.bottom = bottom;
    if (typeof left === 'number') this.safeInsets.left = left;
    if (typeof right === 'number') this.safeInsets.right = right;
  }

  /**
   * Displays a speech bubble above characterId or founderId.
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
    this.activeBubbleState.set(characterId, { text, badge, isThinking });

    if (this.bubblesEnabled && !this.hiddenForStudioPortrait) {
      bubble.classList.remove('hidden');
      bubble.classList.remove('pop-in');
      void bubble.offsetWidth;
      bubble.classList.add('pop-in');
    } else {
      bubble.classList.add('hidden');
    }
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
    for (const id of this.bubbles.keys()) {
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

    const isShortLandscape = viewportHeight <= 520 && viewportWidth > viewportHeight;
    const isPortraitMobile = viewportWidth < 600 && viewportHeight >= viewportWidth;

    const safeTop = Math.max(isShortLandscape ? 54 : 64, this.safeInsets.top);
    const safeBottom = Math.max(isShortLandscape ? 16 : 24, this.safeInsets.bottom);
    const safeLeft = Math.max(12, this.safeInsets.left);
    const safeRight = Math.max(12, this.safeInsets.right);
    const usableW = Math.max(160, viewportWidth - safeLeft - safeRight);

    const allEntities = [...this.characters.entries(), ...this.founders.entries()];

    for (const [id, rig] of allEntities) {
      const tag = this.nameTags.get(id);
      const bubble = this.bubbles.get(id);
      const allowedByFocus = !this.focusFilterCharId || this.focusFilterCharId === id;
      const hasBubble = this.activeBubbleState.has(id) && this.bubblesEnabled && allowedByFocus;

      if (this.hiddenForStudioPortrait || !rig.root.visible) {
        if (tag) tag.style.display = 'none';
        if (bubble) bubble.classList.add('hidden');
        continue;
      }

      rig.getWorldHeadTop(this.projVec);
      this.projVec.project(camera);

      const inFront = this.projVec.z < 1 && this.projVec.z > -1;
      const sx = (this.projVec.x * 0.5 + 0.5) * viewportWidth;
      const sy = (-this.projVec.y * 0.5 + 0.5) * viewportHeight;
      const speakerInView =
        this.focusFilterCharId === id ||
        (sx >= safeLeft - 56 &&
          sx <= viewportWidth - safeRight + 56 &&
          sy >= safeTop - 48 &&
          sy <= viewportHeight - safeBottom + 88);

      if (hasBubble && bubble && inFront && speakerInView) {
        bubble.classList.remove('hidden');
        if (tag) tag.style.display = 'none';

        const maxBubbleW = isShortLandscape
          ? Math.min(242, usableW - 12)
          : isPortraitMobile
            ? Math.min(250, usableW - 12)
            : Math.min(288, usableW - 12);

        const measuredW = bubble.offsetWidth || maxBubbleW;
        const measuredH = bubble.offsetHeight || 78;
        const halfW = Math.min(measuredW, maxBubbleW) * 0.5;

        // Horizontal clamping strictly inside [safeLeft + halfW, viewportWidth - safeRight - halfW]
        const minX = safeLeft + halfW;
        const maxX = Math.max(minX, viewportWidth - safeRight - halfW);
        const clampedX = Math.max(minX, Math.min(maxX, sx));

        // Vertical clamping: CSS translates bubble up by (-100% - 10px), so its top edge is (top - measuredH - 10).
        // Guarantee top edge >= safeTop AND bottom edge <= viewportHeight - safeBottom!
        const minAnchorY = safeTop + measuredH + 12;
        const maxAnchorY = Math.max(minAnchorY, viewportHeight - safeBottom);
        const clampedY = Math.max(minAnchorY, Math.min(maxAnchorY, sy - 8));

        const tailOffset = Math.max(-halfW + 18, Math.min(halfW - 18, sx - clampedX));

        bubble.style.maxWidth = `${Math.round(maxBubbleW)}px`;
        bubble.style.left = `${clampedX}px`;
        bubble.style.top = `${clampedY}px`;
        bubble.style.setProperty('--tail-offset', `${tailOffset}px`);
      } else {
        if (bubble) {
          bubble.classList.add('hidden');
        }
        if (tag) {
          const minTagTop = isShortLandscape ? 30 : 40;
          const tagInView =
            inFront &&
            sx >= safeLeft - 24 &&
            sx <= viewportWidth - safeRight + 24 &&
            sy >= 4 &&
            sy <= viewportHeight - safeBottom + 20;
          tag.style.display = tagInView ? 'inline-flex' : 'none';
          if (tagInView) {
            tag.style.left = `${sx}px`;
            tag.style.top = `${Math.max(minTagTop, sy)}px`;
          }
        }
      }
    }
  }
}
