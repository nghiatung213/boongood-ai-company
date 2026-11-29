import { CHARACTER_META, CHARACTER_ORDER } from '../3d/characters/CharacterMeta.js';

/**
 * Centralized Collapsible Control Hub (Side Rail on Landscape, Popover Drawer on Portrait).
 * Consolidates Lighting, 2-Channel Audio (BGM + SFX toggles & sliders), Banter Bubbles toggle,
 * Quick Camera Presets (Overview / Sofa / Follow), Studio Inspect, Settings, and 6 Friends quick-select.
 */
export class ControlHub {
  constructor(
    container,
    {
      onToggleLighting,
      onToggleBgm,
      onChangeBgmVolume,
      onToggleSfx,
      onChangeSfxVolume,
      onToggleBubbles,
      onCameraPreset,
      onSelectCharacter,
      onEnterStudio,
      onOpenSettings,
      onClose,
    }
  ) {
    this.container = container;
    this.callbacks = {
      onToggleLighting,
      onToggleBgm,
      onChangeBgmVolume,
      onToggleSfx,
      onChangeSfxVolume,
      onToggleBubbles,
      onCameraPreset,
      onSelectCharacter,
      onEnterStudio,
      onOpenSettings,
      onClose,
    };

    this.open = false;
    this.state = {
      lightingMode: 'day',
      bgmEnabled: true,
      sfxEnabled: true,
      bgmVolume: 0.42,
      sfxVolume: 0.58,
      bgmSource: 'lofi_synth',
      bubblesEnabled: true,
      cameraPreset: 'overview', // 'overview' | 'sofa' | 'follow'
      selectedCharId: null,
      agentStates: {},
      agentModes: {},
      connectionMode: 'demo',
    };
    this._lastStructKey = '';

    this.render();
  }

  setOpen(isOpen) {
    this.open = Boolean(isOpen);
    this.container.classList.toggle('open', this.open);
    this.container.classList.toggle('hidden', !this.open);
    this.container.setAttribute('aria-hidden', String(!this.open));
  }

  setState(patch = {}) {
    Object.assign(this.state, patch);
    const s = this.state;
    const structKey = JSON.stringify([
      s.lightingMode,
      s.bgmEnabled,
      s.sfxEnabled,
      s.bgmSource,
      s.bubblesEnabled,
      s.cameraPreset,
      s.selectedCharId,
      s.agentStates,
      s.agentModes,
      s.connectionMode,
    ]);
    if (structKey === this._lastStructKey) {
      // Update range sliders in place so touch/mouse dragging stays silky smooth
      const bgmSlider = this.container.querySelector('#hub-slider-bgm');
      const sfxSlider = this.container.querySelector('#hub-slider-sfx');
      if (bgmSlider && document.activeElement !== bgmSlider) {
        bgmSlider.value = String(Math.round(s.bgmVolume * 100));
      }
      if (sfxSlider && document.activeElement !== sfxSlider) {
        sfxSlider.value = String(Math.round(s.sfxVolume * 100));
      }
      return;
    }
    this._lastStructKey = structKey;
    this.render();
  }

  render() {
    const s = this.state;
    const bgmPct = Math.round(s.bgmVolume * 100);
    const sfxPct = Math.round(s.sfxVolume * 100);
    const bgmBadge = s.bgmSource === 'mp3' ? 'MP3' : 'Lofi Synth';

    this.container.innerHTML = `
      <div class="hub-header">
        <div>
          <h2 class="hub-title">Bảng điều khiển</h2>
          <p class="hub-sub">Quản lý 3D Office · 0 Token</p>
        </div>
        <button id="hub-close-btn" class="icon-close-btn" type="button" aria-label="Thu gọn bảng điều khiển">✕</button>
      </div>

      <div class="hub-scroll">
        <section class="hub-section">
          <p class="hub-section-title">Không gian & Hiển thị</p>
          <div class="hub-row-2">
            <button id="hub-btn-lighting" class="hub-pill-btn ${s.lightingMode === 'evening' ? 'active' : ''}" type="button">
              <span>${s.lightingMode === 'evening' ? '🌙 Tối chill' : '☀️ Ban ngày'}</span>
            </button>
            <button id="hub-btn-bubbles" class="hub-pill-btn ${s.bubblesEnabled ? 'active' : ''}" type="button">
              <span>${s.bubblesEnabled ? '💬 Hiện thoại' : '🚫 Ẩn thoại'}</span>
            </button>
          </div>
        </section>

        <section class="hub-section">
          <p class="hub-section-title">Âm thanh 2 kênh (0 Token)</p>
          <div class="audio-channel-row">
            <button id="hub-btn-bgm" class="audio-toggle-chip ${s.bgmEnabled ? 'active' : ''}" type="button">
              🎵 Nhạc nền <small>${bgmBadge}</small>
            </button>
            <input id="hub-slider-bgm" class="audio-slider" type="range" min="0" max="100" value="${bgmPct}" aria-label="Âm lượng nhạc nền" />
          </div>
          <div class="audio-channel-row">
            <button id="hub-btn-sfx" class="audio-toggle-chip ${s.sfxEnabled ? 'active' : ''}" type="button">
              🔊 Hiệu ứng <small>SFX</small>
            </button>
            <input id="hub-slider-sfx" class="audio-slider" type="range" min="0" max="100" value="${sfxPct}" aria-label="Âm lượng hiệu ứng" />
          </div>
        </section>

        <section class="hub-section">
          <p class="hub-section-title">Góc Camera nhanh</p>
          <div class="hub-row-3">
            <button class="hub-cam-btn ${s.cameraPreset === 'overview' ? 'active' : ''}" data-cam-preset="overview" type="button">
              🏢 Toàn cảnh
            </button>
            <button class="hub-cam-btn ${s.cameraPreset === 'sofa' ? 'active' : ''}" data-cam-preset="sofa" type="button">
              🛋️ Sofa cam
            </button>
            <button class="hub-cam-btn ${s.cameraPreset === 'follow' ? 'active' : ''}" data-cam-preset="follow" type="button">
              🎯 Theo dõi
            </button>
          </div>
        </section>

        <section class="hub-section">
          <p class="hub-section-title">Trò chuyện cùng 6 Friends</p>
          <div class="hub-char-grid">
            ${CHARACTER_ORDER.map((id) => {
              const m = CHARACTER_META[id];
              const st = s.agentStates[id] || 'IDLE';
              const mode = s.agentModes[id] || 'PASSIVE';
              const active = s.selectedCharId === id ? 'active' : '';
              const statusDot =
                st === 'WAITING_APPROVAL'
                  ? '<span class="hub-state-badge approval">Duyệt!</span>'
                  : st === 'WORKING'
                    ? '<span class="hub-state-badge working">Đang làm</span>'
                    : mode === 'AUTONOMOUS'
                      ? '<span class="hub-state-badge auto">Auto</span>'
                      : '';
              return `
                <button class="hub-char-btn ${active}" data-hub-char="${id}" type="button" title="${m.fullName} — ${m.role}">
                  <span class="dock-swatch ${st === 'WAITING_APPROVAL' ? 'state-approval' : st === 'WORKING' ? 'state-working' : ''}" style="background:${m.accentColor}"></span>
                  <span class="hub-char-name">${m.name}</span>
                  ${statusDot}
                </button>
              `;
            }).join('')}
          </div>
        </section>

        <section class="hub-section">
          <p class="hub-section-title">Công cụ & Kết nối</p>
          <div class="hub-row-2">
            <button id="hub-btn-studio" class="hub-pill-btn" type="button">🎭 Studio Inspect</button>
            <button id="hub-btn-settings" class="hub-pill-btn" type="button">⚙️ Cài đặt API</button>
          </div>
        </section>
      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    this.container.querySelector('#hub-close-btn')?.addEventListener('click', () => {
      this.callbacks.onClose?.();
    });
    this.container.querySelector('#hub-btn-lighting')?.addEventListener('click', () => {
      this.callbacks.onToggleLighting?.();
    });
    this.container.querySelector('#hub-btn-bubbles')?.addEventListener('click', () => {
      this.callbacks.onToggleBubbles?.();
    });
    this.container.querySelector('#hub-btn-bgm')?.addEventListener('click', () => {
      this.callbacks.onToggleBgm?.();
    });
    this.container.querySelector('#hub-btn-sfx')?.addEventListener('click', () => {
      this.callbacks.onToggleSfx?.();
    });

    this.container.querySelector('#hub-slider-bgm')?.addEventListener('input', (e) => {
      this.callbacks.onChangeBgmVolume?.(Number(e.target.value) / 100);
    });
    this.container.querySelector('#hub-slider-sfx')?.addEventListener('input', (e) => {
      this.callbacks.onChangeSfxVolume?.(Number(e.target.value) / 100);
    });

    this.container.querySelectorAll('[data-cam-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onCameraPreset?.(btn.getAttribute('data-cam-preset'));
      });
    });

    this.container.querySelectorAll('[data-hub-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onSelectCharacter?.(btn.getAttribute('data-hub-char'));
      });
    });

    this.container.querySelector('#hub-btn-studio')?.addEventListener('click', () => {
      this.callbacks.onEnterStudio?.();
    });
    this.container.querySelector('#hub-btn-settings')?.addEventListener('click', () => {
      this.callbacks.onOpenSettings?.();
    });
  }
}
