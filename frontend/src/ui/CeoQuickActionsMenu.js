import { CHARACTER_META, CHARACTER_ORDER } from '../3d/characters/CharacterMeta.js';

const GLORIA_ACTIVITIES = [
  { id: 'admire', icon: '😊', label: 'Ngắm phố' },
  { id: 'coffee', icon: '☕', label: 'Cà phê' },
  { id: 'tablet', icon: '📱', label: 'Duyệt mẫu' },
];

/**
 * Adaptive Glassmorphism Founder Quick Panel for Gloria (Sếp Bông) & Harry (Anh chồng):
 * - Portrait (Smartphone & iPad mini): Compact Bottom Sheet (<= 40vh, height: auto) leaving top 60% clear
 * - Landscape (Smartphone & iPad mini): Floating Right Side Card (width <= 320px, height: auto)
 * - Auto-minimizes into a compact corner mini-pill after triggering actions so 3D expressions stay 100% visible!
 */
export class CeoQuickActionsMenu {
  constructor(
    container,
    {
      onPraiseTeam,
      onSummonAgent,
      onChangeActivity,
      onOpenGallery,
      onHarrySweet,
      onHarryWallLogo,
      onHarryHudLogo,
      onMinimizeChange,
      onClose,
    }
  ) {
    this.container = container;
    this.callbacks = {
      onPraiseTeam,
      onSummonAgent,
      onChangeActivity,
      onOpenGallery,
      onHarrySweet,
      onHarryWallLogo,
      onHarryHudLogo,
      onMinimizeChange,
      onClose,
    };

    this.open = false;
    this.minimized = false;
    this.founderId = 'gloria'; // 'gloria' | 'harry'
    this.activeActivity = 'admire'; // 'admire' | 'coffee' | 'tablet'
  }

  show(currentActivity = null) {
    this.showForFounder('gloria', { activity: currentActivity });
  }

  showForFounder(founderId = 'gloria', { activity = null, minimized = false } = {}) {
    this.founderId = founderId === 'harry' ? 'harry' : 'gloria';
    if (activity) this.activeActivity = activity;
    this.open = true;
    this.minimized = Boolean(minimized);
    this.container.classList.remove('hidden');
    this.container.classList.toggle('minimized', this.minimized);
    this.container.dataset.founder = this.founderId;
    this.render();
    this.callbacks.onMinimizeChange?.(this.minimized);
  }

  setMinimized(minimized) {
    if (!this.open) return;
    const next = Boolean(minimized);
    if (this.minimized === next) return;
    this.minimized = next;
    this.container.classList.toggle('minimized', this.minimized);
    this.render();
    this.callbacks.onMinimizeChange?.(this.minimized);
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    this.minimized = false;
    this.container.classList.remove('minimized');
    this.container.classList.add('hidden');
    this.callbacks.onClose?.();
  }

  setActivity(activityId) {
    this.activeActivity = activityId || 'admire';
    if (this.open) this.render();
  }

  render() {
    const isGloria = this.founderId === 'gloria';

    if (this.minimized) {
      this.container.innerHTML = `
        <div class="ceo-mini-pill">
          <button id="ceo-menu-expand" class="ceo-mini-expand-btn" type="button" aria-label="Mở lại bảng điều khiển">
            <span>${isGloria ? '👑' : '💙'}</span>
            <span>${isGloria ? 'Sếp Bông' : 'Anh chồng'}</span>
            <span class="ceo-mini-chevron" aria-hidden="true">⌃</span>
          </button>
          <button id="ceo-menu-close" class="ceo-mini-close-btn" type="button" aria-label="Đóng bảng">✕</button>
        </div>
      `;
      this._bindEvents();
      return;
    }

    if (!isGloria) {
      this.container.innerHTML = `
        <div class="ceo-sheet-handle" aria-hidden="true"><span></span></div>
        <div class="ceo-menu-header is-harry">
          <div class="ceo-menu-title-wrap">
            <span class="ceo-crown-avatar is-harry" aria-hidden="true">💙</span>
            <div>
              <h3>Anh chồng • Harry</h3>
              <p>Co-Founder & Admin · Luôn cạnh Sếp Bông</p>
            </div>
          </div>
          <div class="ceo-header-btns">
            <button id="ceo-menu-minimize" class="ceo-header-icon-btn" type="button" title="Thu gọn để ngắm 3D" aria-label="Thu gọn bảng">⌄</button>
            <button id="ceo-menu-close" class="ceo-header-icon-btn" type="button" aria-label="Đóng bảng">✕</button>
          </div>
        </div>

        <div class="ceo-menu-body">
          <div class="ceo-primary-row">
            <button id="btn-harry-sweet" class="ceo-praise-btn is-harry" type="button">
              💙 Nhắn lời ngọt cho vợ
            </button>
            <button id="btn-ceo-gallery" class="ceo-secondary-btn" type="button" title="Mở khung ảnh đôi kỷ niệm">
              ❤️ Xem ảnh đôi
            </button>
          </div>

          <div class="ceo-section">
            <p class="hub-section-title">Tương tác Logo Boongood</p>
            <div class="ceo-harry-actions">
              <button id="btn-harry-wall-logo" class="ceo-act-btn" type="button">✨ Tới Logo 3D</button>
              <button id="btn-harry-hud-logo" class="ceo-act-btn" type="button">👋 Ra chào giữa phòng</button>
            </div>
          </div>
        </div>
      `;
      this._bindEvents();
      return;
    }

    this.container.innerHTML = `
      <div class="ceo-sheet-handle" aria-hidden="true"><span></span></div>
      <div class="ceo-menu-header">
        <div class="ceo-menu-title-wrap">
          <span class="ceo-crown-avatar" aria-hidden="true">👑</span>
          <div>
            <h3>Sếp Bông • Gloria</h3>
            <p>CEO & Final Approver · Góc cửa sổ</p>
          </div>
        </div>
        <div class="ceo-header-btns">
          <button id="ceo-menu-minimize" class="ceo-header-icon-btn" type="button" title="Thu gọn để ngắm biểu cảm 3D" aria-label="Thu gọn bảng">⌄</button>
          <button id="ceo-menu-close" class="ceo-header-icon-btn" type="button" aria-label="Đóng bảng sếp Bông">✕</button>
        </div>
      </div>

      <div class="ceo-menu-body">
        <div class="ceo-primary-row">
          <button id="btn-ceo-praise" class="ceo-praise-btn" type="button">
            🎉 Khen thưởng cả team
          </button>
          <button id="btn-ceo-gallery" class="ceo-secondary-btn" type="button" title="Mở khung ảnh đôi kỷ niệm">
            ❤️ Xem ảnh đôi
          </button>
        </div>

        <div class="ceo-section">
          <p class="hub-section-title">Hoạt động của Sếp Bông</p>
          <div class="ceo-activity-row">
            ${GLORIA_ACTIVITIES.map(
              (act) => `
              <button
                class="ceo-act-btn ${this.activeActivity === act.id ? 'active' : ''}"
                data-ceo-activity="${act.id}"
                type="button"
              ><span>${act.icon}</span><span>${act.label}</span></button>
            `
            ).join('')}
          </div>
        </div>

        <div class="ceo-section">
          <p class="hub-section-title">Gọi nhân sự tới cửa sổ</p>
          <div class="ceo-summon-grid">
            ${CHARACTER_ORDER.map((id) => {
              const m = CHARACTER_META[id];
              return `
                <button class="ceo-summon-btn" data-summon-agent="${id}" type="button" title="${m.fullName} — ${m.role}">
                  <span class="dock-swatch" style="background:${m.accentColor}"></span>
                  <span>${m.name}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    this.container.querySelector('#ceo-menu-close')?.addEventListener('click', () => this.hide());
    this.container.querySelector('#ceo-menu-minimize')?.addEventListener('click', () => {
      this.setMinimized(true);
    });
    this.container.querySelector('.ceo-sheet-handle')?.addEventListener('click', () => {
      this.setMinimized(true);
    });
    this.container.querySelector('#ceo-menu-expand')?.addEventListener('click', () => {
      this.setMinimized(false);
    });

    this.container.querySelector('#btn-ceo-praise')?.addEventListener('click', () => {
      this.setMinimized(true);
      this.callbacks.onPraiseTeam?.();
    });
    this.container.querySelector('#btn-ceo-gallery')?.addEventListener('click', () => {
      this.hide();
      this.callbacks.onOpenGallery?.();
    });
    this.container.querySelectorAll('[data-ceo-activity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-ceo-activity');
        this.activeActivity = act;
        this.callbacks.onChangeActivity?.(act);
        this.setMinimized(true);
      });
    });
    this.container.querySelectorAll('[data-summon-agent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-summon-agent');
        this.setMinimized(true);
        this.callbacks.onSummonAgent?.(id);
      });
    });

    // Harry panel quick actions
    this.container.querySelector('#btn-harry-sweet')?.addEventListener('click', () => {
      this.setMinimized(true);
      this.callbacks.onHarrySweet?.();
    });
    this.container.querySelector('#btn-harry-wall-logo')?.addEventListener('click', () => {
      this.setMinimized(true);
      this.callbacks.onHarryWallLogo?.();
    });
    this.container.querySelector('#btn-harry-hud-logo')?.addEventListener('click', () => {
      this.setMinimized(true);
      this.callbacks.onHarryHudLogo?.();
    });
  }
}
