/**
 * Ultra-slim Glassmorphism Top Toolbar designed for zero clutter on narrow landscape
 * phones (e.g. iPhone 16 Pro Max 956×440), iPad, Desktop, and Portrait mobile.
 */
export class TopToolbar {
  constructor(container, { onToggleHub, onToggleQuickMute, onOpenSettings, onExitStudio, onLogoClick }) {
    this.container = container;
    this.onToggleHub = onToggleHub;
    this.onToggleQuickMute = onToggleQuickMute;
    this.onOpenSettings = onOpenSettings;
    this.onExitStudio = onExitStudio;
    this.onLogoClick = onLogoClick;

    this.studioActive = false;
    this.hubOpen = false;
    this.audioMuted = false;
    this.connectionMode = 'demo'; // 'demo' | 'live' | 'realtime'
    this.pendingApprovals = 0;
    this._lastKey = '';

    this.render();
  }

  setState(patch = {}) {
    Object.assign(this, patch);
    const key = `${this.studioActive}|${this.hubOpen}|${this.audioMuted}|${this.connectionMode}|${this.pendingApprovals}`;
    if (key === this._lastKey) return;
    this._lastKey = key;
    this.render();
  }

  render() {
    const connMeta =
      this.connectionMode === 'realtime'
        ? { label: 'Live · RT', cls: 'status-live' }
        : this.connectionMode === 'live'
          ? { label: 'Live API', cls: 'status-live' }
          : { label: 'Demo 0-Token', cls: 'status-demo' };

    const audioIcon = this.audioMuted ? '🔇' : '🔊';
    const approvalPill =
      this.pendingApprovals > 0
        ? `<span class="toolbar-alert-dot" title="Có ${this.pendingApprovals} bản nháp chờ sếp duyệt">${this.pendingApprovals}</span>`
        : '';

    this.container.innerHTML = `
      <div class="toolbar-group">
        <div class="brand-pill">
          <button id="btn-hud-logo" class="brand-logo-trigger" type="button" title="Chạm logo để gọi Anh chồng Harry ra chào!">
            <img class="brand-logo-img" src="./assets/boongood.svg" alt="" aria-hidden="true" />
            <h1 class="brand-title">Boongood × Friends</h1>
          </button>
          <button id="btn-connection-pill" class="conn-pill ${connMeta.cls}" type="button" title="Mở Cài đặt kết nối Backend & Supabase">
            ${connMeta.label}
          </button>
        </div>
      </div>
      <div class="toolbar-group">
        ${
          this.studioActive
            ? `<button id="btn-exit-studio" class="tool-btn active" type="button">🏢 Về Văn phòng</button>`
            : `
              <button id="btn-quick-audio" class="tool-btn icon-only" type="button" aria-label="Bật hoặc tắt âm thanh" title="Bật / tắt âm thanh (BGM & SFX)">
                ${audioIcon}
              </button>
              <button id="btn-hub-toggle" class="tool-btn ${this.hubOpen ? 'active' : ''}" type="button" aria-expanded="${this.hubOpen}" title="Mở thanh điều khiển tập trung">
                <span>${this.hubOpen ? '✕' : '☰'}</span>
                <span class="tool-btn-label">Điều khiển</span>
                ${approvalPill}
              </button>
            `
        }
      </div>
    `;

    this.container.querySelector('#btn-hud-logo')?.addEventListener('click', () => {
      if (!this.studioActive) {
        this.onLogoClick?.();
      }
    });
    this.container.querySelector('#btn-connection-pill')?.addEventListener('click', () => {
      this.onOpenSettings?.();
    });
    this.container.querySelector('#btn-quick-audio')?.addEventListener('click', () => {
      this.onToggleQuickMute?.();
    });
    this.container.querySelector('#btn-hub-toggle')?.addEventListener('click', () => {
      this.onToggleHub?.();
    });
    this.container.querySelector('#btn-exit-studio')?.addEventListener('click', () => {
      this.onExitStudio?.();
    });
  }
}
