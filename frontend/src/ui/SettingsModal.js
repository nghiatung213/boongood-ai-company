import {
  loadRuntimeConfig,
  resetRuntimeConfig,
  saveRuntimeConfig,
} from '../services/configStore.js';

/**
 * Clean Glassmorphism Settings Modal allowing sếp Bông to configure Backend Stage 2 URL,
 * X-API-Key, and Supabase Realtime credentials right from mobile or desktop browser.
 */
export class SettingsModal {
  constructor(container, { apiClient, onConfigSaved }) {
    this.container = container;
    this.api = apiClient;
    this.onConfigSaved = onConfigSaved;
    this.statusMessage = '';
    this.statusTone = 'info';
  }

  open() {
    this.statusMessage = '';
    this.container.classList.remove('hidden');
    this.render();
  }

  close() {
    this.container.classList.add('hidden');
  }

  render() {
    const cfg = loadRuntimeConfig();

    this.container.innerHTML = `
      <div class="modal-backdrop" data-close-modal="1"></div>
      <div class="modal-card" role="document">
        <header class="modal-header">
          <div>
            <h2>⚙️ Cài đặt kết nối</h2>
            <p>Để trống để chạy Demo Mode 0-token · Hoặc dán URL Cloud Run / Supabase của bạn</p>
          </div>
          <button id="settings-close-btn" class="icon-close-btn" type="button" aria-label="Đóng cài đặt">✕</button>
        </header>

        <form id="settings-form" class="modal-body">
          <label class="field-group">
            <span>Backend Stage 2 URL (Cloud Run / Localhost)</span>
            <input id="cfg-api-url" type="url" placeholder="https://boongood-backend-xxxx.a.run.app" value="${cfg.apiBaseUrl}" />
          </label>

          <label class="field-group">
            <span>X-API-Key (trùng BACKEND_API_KEY, nếu có)</span>
            <input id="cfg-api-key" type="password" placeholder="Để trống nếu Backend không bật khóa" value="${cfg.apiKey}" />
          </label>

          <div class="modal-divider">Supabase Realtime (tùy chọn đồng bộ trạng thái 3D)</div>

          <label class="field-group">
            <span>Supabase Project URL</span>
            <input id="cfg-sb-url" type="url" placeholder="https://xxxx.supabase.co" value="${cfg.supabaseUrl}" />
          </label>

          <label class="field-group">
            <span>Supabase Anon Public Key</span>
            <input id="cfg-sb-key" type="password" placeholder="eyJhbGciOi..." value="${cfg.supabaseAnonKey}" />
          </label>

          ${
            this.statusMessage
              ? `<div class="modal-status ${this.statusTone}">${this.statusMessage}</div>`
              : ''
          }

          <div class="modal-actions">
            <button id="btn-test-health" class="hub-pill-btn" type="button">🔍 Kiểm tra /health</button>
            <button id="btn-reset-demo" class="hub-pill-btn" type="button">🔄 Về Demo Mode</button>
            <button id="btn-save-cfg" class="composer-send-btn" type="submit">💾 Lưu & Áp dụng</button>
          </div>
        </form>
      </div>
    `;

    this._bindEvents();
  }

  _readFormValues() {
    return {
      apiBaseUrl: this.container.querySelector('#cfg-api-url')?.value || '',
      apiKey: this.container.querySelector('#cfg-api-key')?.value || '',
      supabaseUrl: this.container.querySelector('#cfg-sb-url')?.value || '',
      supabaseAnonKey: this.container.querySelector('#cfg-sb-key')?.value || '',
    };
  }

  _bindEvents() {
    this.container.querySelector('[data-close-modal]')?.addEventListener('click', () => this.close());
    this.container.querySelector('#settings-close-btn')?.addEventListener('click', () => this.close());

    this.container.querySelector('#btn-test-health')?.addEventListener('click', async () => {
      saveRuntimeConfig(this._readFormValues());
      this.api.reloadConfig();
      this.statusTone = 'info';
      this.statusMessage = '⏳ Đang kiểm tra kết nối tới Backend...';
      this.render();

      const res = await this.api.checkHealth();
      if (res.mode === 'demo') {
        this.statusTone = 'info';
        this.statusMessage = '✨ Chưa nhập URL Backend — ứng dụng đang chạy Demo Mode 0-token an toàn.';
      } else if (res.ok) {
        this.statusTone = 'ok';
        this.statusMessage = `✅ Kết nối thành công tới ${res.service || 'Boongood Backend'} (chế độ ${res.mode})!`;
      } else {
        this.statusTone = 'err';
        this.statusMessage = `⚠️ Không gọi được /health: ${res.error}. Hãy kiểm tra URL & CORS.`;
      }
      this.render();
    });

    this.container.querySelector('#btn-reset-demo')?.addEventListener('click', () => {
      resetRuntimeConfig();
      this.api.reloadConfig();
      this.onConfigSaved?.();
      this.statusTone = 'ok';
      this.statusMessage = '✨ Đã chuyển về chế độ Demo Mode 0-token.';
      this.render();
    });

    this.container.querySelector('#settings-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      saveRuntimeConfig(this._readFormValues());
      this.api.reloadConfig();
      this.onConfigSaved?.();
      this.close();
    });
  }
}
