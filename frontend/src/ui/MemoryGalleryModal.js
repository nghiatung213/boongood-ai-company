import galleryConfig from '../data/gallery_config.json';

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Landscape-first Glassmorphism "Boongood × Memory Gallery" Modal:
 * - Optimized for iPhone 16 Pro Max (956×440), iPad landscape, Desktop, and Portrait mobile
 * - Defaults to Cute Pixel Art view with 1-tap toggle to crisp original photo
 * - Syncs the selected memory directly onto the 3D Couple Pixel Frame on the office wall
 */
export class MemoryGalleryModal {
  constructor(container, { coupleGallery, onClose, onNavigate }) {
    this.container = container;
    this.coupleGallery = coupleGallery;
    this.onClose = onClose;
    this.onNavigate = onNavigate;

    this.open = false;
    this.currentIndex = 0;
    this.viewMode = 'pixel'; // 'pixel' | 'original'
    this.loadingImage = false;
    this.activeMedia = null; // { pixelDataUrl, originalUrl }
    this._reqSeq = 0;
  }

  async openGallery(startIndex = null) {
    const items = this.coupleGallery.pixelManager.getItems();
    if (!items.length) return;

    this.open = true;
    this.viewMode = 'pixel';
    this.currentIndex =
      typeof startIndex === 'number'
        ? ((startIndex % items.length) + items.length) % items.length
        : this.coupleGallery.pixelManager.getCurrentIndex();

    this.container.classList.remove('hidden');
    await this._loadSlide(this.currentIndex);
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.container.classList.add('hidden');
    this.onClose?.();
  }

  async _loadSlide(idx) {
    const items = this.coupleGallery.pixelManager.getItems();
    if (!items.length) return;
    this.currentIndex = ((idx % items.length) + items.length) % items.length;
    const seq = ++this._reqSeq;

    this.loadingImage = true;
    this.render();

    const loaded = await this.coupleGallery.setPhotoIndex(this.currentIndex);
    if (seq !== this._reqSeq || !this.open) return;

    this.activeMedia = loaded;
    this.loadingImage = false;
    this.render();
    this.onNavigate?.(this.currentIndex);
  }

  render() {
    const items = this.coupleGallery.pixelManager.getItems();
    const item = items[this.currentIndex] || { title: 'Kỷ niệm Boongood', note: '' };
    const isPixel = this.viewMode === 'pixel';
    const imgSrc = isPixel
      ? this.activeMedia?.pixelDataUrl || ''
      : this.activeMedia?.originalUrl || this.activeMedia?.pixelDataUrl || '';

    this.container.innerHTML = `
      <div class="modal-backdrop" data-close-gallery="1"></div>
      <div class="gallery-card" role="document">
        <header class="gallery-header">
          <div class="gallery-title-wrap">
            <span class="gallery-heart-badge" aria-hidden="true">♥</span>
            <div>
              <h2>${escapeHtml(galleryConfig.gallery_title || 'Boongood × Memory Gallery')}</h2>
              <p>${escapeHtml(galleryConfig.gallery_subtitle || 'Góc kỷ niệm riêng của Sếp Bông & Anh chồng')}</p>
            </div>
          </div>
          <div class="gallery-header-actions">
            <button id="btn-gallery-mode" class="gallery-mode-pill ${isPixel ? 'pixel-active' : 'orig-active'}" type="button">
              ${isPixel ? '✨ Pixel Cute · Xem ảnh gốc' : '📷 Ảnh gốc · Về Pixel Cute'}
            </button>
            <button id="gallery-close-btn" class="icon-close-btn" type="button" aria-label="Đóng khung ảnh kỷ niệm">✕</button>
          </div>
        </header>

        <div class="gallery-stage">
          <div class="gallery-photo-pane">
            <button id="gallery-prev-btn" class="gallery-nav-btn prev" type="button" aria-label="Ảnh trước">‹</button>
            <div class="gallery-frame-mat">
              ${
                this.loadingImage && !imgSrc
                  ? `<div class="gallery-loading">Đang vẽ Pixel Art...</div>`
                  : `<img class="gallery-img ${isPixel ? 'is-pixel' : 'is-original'}" src="${imgSrc}" alt="${escapeHtml(item.title)}" />`
              }
            </div>
            <button id="gallery-next-btn" class="gallery-nav-btn next" type="button" aria-label="Ảnh tiếp theo">›</button>
          </div>

          <div class="gallery-note-pane">
            <div class="gallery-meta-row">
              <span class="gallery-counter">Kỷ niệm ${this.currentIndex + 1} / ${items.length}</span>
              <span class="gallery-author-tag">💙 Từ Anh chồng Harry</span>
            </div>
            <h3 class="gallery-memory-title">${escapeHtml(item.title)}</h3>
            <blockquote class="gallery-memory-note">“${escapeHtml(item.note)}”</blockquote>

            <div class="gallery-dots" role="tablist" aria-label="Chọn ảnh kỷ niệm">
              ${items
                .map(
                  (it, i) => `
                  <button
                    class="gallery-dot ${i === this.currentIndex ? 'active' : ''}"
                    data-gallery-idx="${i}"
                    type="button"
                    aria-label="Ảnh ${i + 1}: ${escapeHtml(it.title)}"
                    title="${escapeHtml(it.title)}"
                  ></button>
                `
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    this.container.querySelector('[data-close-gallery]')?.addEventListener('click', () => this.close());
    this.container.querySelector('#gallery-close-btn')?.addEventListener('click', () => this.close());
    this.container.querySelector('#gallery-prev-btn')?.addEventListener('click', () => {
      this._loadSlide(this.currentIndex - 1);
    });
    this.container.querySelector('#gallery-next-btn')?.addEventListener('click', () => {
      this._loadSlide(this.currentIndex + 1);
    });
    this.container.querySelector('#btn-gallery-mode')?.addEventListener('click', () => {
      this.viewMode = this.viewMode === 'pixel' ? 'original' : 'pixel';
      this.render();
    });
    this.container.querySelectorAll('[data-gallery-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-gallery-idx'));
        if (!Number.isNaN(idx)) this._loadSlide(idx);
      });
    });
  }
}
