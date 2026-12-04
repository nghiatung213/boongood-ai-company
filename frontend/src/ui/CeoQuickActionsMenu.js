import { CHARACTER_META, CHARACTER_ORDER } from '../3d/characters/CharacterMeta.js';

const GLORIA_ACTIVITIES = [
  { id: 'admire', label: '😊 Cười duyên ngắm phố' },
  { id: 'coffee', label: '☕ Nhâm nhi cà phê' },
  { id: 'tablet', label: '📱 Duyệt mẫu thiết kế' },
];

/**
 * Compact Glassmorphism "CEO Quick Actions" menu opened when tapping Gloria (Sếp Bông)
 * on the windowsill — strictly separate from the AI Agent ChatDrawer!
 */
export class CeoQuickActionsMenu {
  constructor(
    container,
    { onPraiseTeam, onSummonAgent, onChangeActivity, onOpenGallery, onClose }
  ) {
    this.container = container;
    this.callbacks = {
      onPraiseTeam,
      onSummonAgent,
      onChangeActivity,
      onOpenGallery,
      onClose,
    };

    this.open = false;
    this.activeActivity = 'admire'; // 'admire' | 'coffee' | 'tablet'
  }

  show(currentActivity = null) {
    if (currentActivity) this.activeActivity = currentActivity;
    this.open = true;
    this.container.classList.remove('hidden');
    this.render();
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    this.container.classList.add('hidden');
    this.callbacks.onClose?.();
  }

  setActivity(activityId) {
    this.activeActivity = activityId || 'admire';
    if (this.open) this.render();
  }

  render() {
    this.container.innerHTML = `
      <div class="ceo-menu-header">
        <div class="ceo-menu-title-wrap">
          <span class="ceo-crown-avatar" aria-hidden="true">👑</span>
          <div>
            <h3>Sếp Bông • Gloria</h3>
            <p>CEO & Final Approver · Góc cửa sổ</p>
          </div>
        </div>
        <button id="ceo-menu-close" class="icon-close-btn" type="button" aria-label="Đóng menu sếp Bông">✕</button>
      </div>

      <div class="ceo-menu-body">
        <div class="ceo-primary-row">
          <button id="btn-ceo-praise" class="ceo-praise-btn" type="button">
            🎉 Khen thưởng cả team (0 Token)
          </button>
          <button id="btn-ceo-gallery" class="hub-pill-btn" type="button" title="Mở khung ảnh đôi kỷ niệm">
            ♥ Xem ảnh đôi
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
              >${act.label}</button>
            `
            ).join('')}
          </div>
        </div>

        <div class="ceo-section">
          <p class="hub-section-title">Gọi nhân sự tới cửa sổ trao đổi</p>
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
    this.container.querySelector('#btn-ceo-praise')?.addEventListener('click', () => {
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
        this.render();
      });
    });
    this.container.querySelectorAll('[data-summon-agent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-summon-agent');
        this.hide();
        this.callbacks.onSummonAgent?.(id);
      });
    });
  }
}
