import * as THREE from 'three';
import galleryConfig from '../../data/gallery_config.json';

/* global __GALLERY_FILES__ */
const SCANNED_FILES =
  typeof __GALLERY_FILES__ !== 'undefined' && Array.isArray(__GALLERY_FILES__)
    ? __GALLERY_FILES__
    : [];

/**
 * Builds the runtime list of gallery memory items by pairing every real image file scanned
 * from frontend/public/assets/gallery/ with the curated husband messages in gallery_config.json.
 * Zero hardcoded filenames and zero broken 404s even as photos are added/removed!
 */
export function getGalleryItems() {
  const captions = galleryConfig.captions || [];
  if (SCANNED_FILES.length === 0) {
    return captions.map((c, idx) => ({
      index: idx,
      fileName: null,
      imageUrl: null,
      title: c.title,
      note: c.note,
    }));
  }

  // Pair every scanned real image in order; if there are more captions than photos, keep cycling cleanly
  // while ensuring every real uploaded photo is featured first without duplicates!
  const totalCount = Math.max(SCANNED_FILES.length, captions.length);
  const items = [];
  for (let i = 0; i < totalCount; i += 1) {
    const fileName = SCANNED_FILES[i % SCANNED_FILES.length];
    const cap = captions[i % captions.length] || {
      title: `Kỷ niệm #${i + 1}`,
      note: 'Góc kỷ niệm riêng của Sếp Bông & Anh chồng ♥',
    };
    items.push({
      index: i,
      fileName,
      imageUrl: `./assets/gallery/${encodeURIComponent(fileName)}`,
      title: cap.title,
      note: cap.note,
      isPrimaryPhoto: i < SCANNED_FILES.length,
    });
  }
  return items;
}

/**
 * Draws a charming warm-pastel pixel heart placeholder while an image loads (or if offline).
 */
function drawWarmPixelPlaceholder(ctx, pw, ph) {
  ctx.fillStyle = '#f8e6dc';
  ctx.fillRect(0, 0, pw, ph);
  ctx.fillStyle = '#f0cfc0';
  for (let y = 0; y < ph; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 3); x < pw; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Cute centered pixel heart
  const heart = [
    '01100110',
    '11111111',
    '11111111',
    '01111110',
    '00111100',
    '00011000',
  ];
  const cell = Math.max(2, Math.floor(Math.min(pw, ph) / 14));
  const ox = Math.floor((pw - heart[0].length * cell) / 2);
  const oy = Math.floor((ph - heart.length * cell) / 2);
  ctx.fillStyle = '#e56f82';
  heart.forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      if (row[c] === '1') {
        ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      }
    }
  });
}

/**
 * Applies warm pastel quantization + cozy vignette onto a downsampled pixel canvas
 * to give couple photos a cute Chibi Pixel Art feel!
 */
function quantizePastelWarmPixels(ctx, pw, ph) {
  const imgData = ctx.getImageData(0, 0, pw, ph);
  const d = imgData.data;
  const levels = 11; // Cozy pastel quantization step (cute & recognizable portraits!)

  for (let i = 0; i < d.length; i += 4) {
    // Gentle warm pastel lift (slight cream warmth + soft shadow lift)
    let r = d[i] * 1.03 + 10;
    let g = d[i + 1] * 1.0 + 7;
    let b = d[i + 2] * 0.96 + 8;

    // Quantize to soft pixel art palette steps
    r = Math.round((Math.min(255, Math.max(0, r)) / 255) * levels) * (255 / levels);
    g = Math.round((Math.min(255, Math.max(0, g)) / 255) * levels) * (255 / levels);
    b = Math.round((Math.min(255, Math.max(0, b)) / 255) * levels) * (255 / levels);

    d[i] = Math.min(255, Math.round(r));
    d[i + 1] = Math.min(255, Math.round(g));
    d[i + 2] = Math.min(255, Math.round(b));
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Pixel Art Cute Texture & DataURL Cache Manager (threejs-performance compliant):
 * - Downsamples couple photos lazily to crisp ~60×48 pixel canvases (tiny VRAM footprint!)
 * - Uses THREE.NearestFilter & generateMipmaps = false for razor-sharp pixel blocks in 3D
 * - Reuses cached pixel DataURLs between the 3D wall frame and the 2D Memory Gallery modal
 * - Disposes GPU CanvasTexture cleanly via dispose()
 */
export class PixelArtTextureManager {
  constructor({ pixelW = 64, pixelH = 50 } = {}) {
    this.pixelW = pixelW;
    this.pixelH = pixelH;
    this.items = getGalleryItems();

    // Shared 3D wall canvas texture updated in place (1 single tiny GPU texture!)
    this.wallCanvas = document.createElement('canvas');
    this.wallCanvas.width = this.pixelW;
    this.wallCanvas.height = this.pixelH;
    this.wallCtx = this.wallCanvas.getContext('2d', { willReadFrequently: true });
    this.wallCtx.imageSmoothingEnabled = false;
    drawWarmPixelPlaceholder(this.wallCtx, this.pixelW, this.pixelH);

    this.wallTexture = new THREE.CanvasTexture(this.wallCanvas);
    this.wallTexture.colorSpace = THREE.SRGBColorSpace;
    this.wallTexture.magFilter = THREE.NearestFilter;
    this.wallTexture.minFilter = THREE.NearestFilter;
    this.wallTexture.generateMipmaps = false;

    this._cache = new Map(); // imageUrl -> Promise<{ pixelCanvas, pixelDataUrl, originalUrl }>
    this._currentIndex = 0;
  }

  getItems() {
    return this.items;
  }

  getCurrentIndex() {
    return this._currentIndex;
  }

  /**
   * Lazily loads & pixelates a photo once, caching the crisp offscreen pixel canvas & PNG data URL.
   */
  loadPixelArt(imageUrl) {
    if (!imageUrl) {
      return Promise.resolve({
        pixelCanvas: this.wallCanvas,
        pixelDataUrl: this.wallCanvas.toDataURL('image/png'),
        originalUrl: null,
      });
    }

    if (this._cache.has(imageUrl)) {
      return this._cache.get(imageUrl);
    }

    const promise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';

      img.onload = () => {
        const pw = this.pixelW;
        const ph = this.pixelH;
        const c = document.createElement('canvas');
        c.width = pw;
        c.height = ph;
        const ctx = c.getContext('2d', { willReadFrequently: true });

        // Center-upper cover crop so couple faces remain perfectly centered inside the frame!
        const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const targetAspect = pw / ph;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;

        if (imgAspect > targetAspect) {
          sw = img.naturalHeight * targetAspect;
          sx = (img.naturalWidth - sw) * 0.5;
        } else {
          sh = img.naturalWidth / targetAspect;
          // Bias crop slightly upward (0.34) so portraits/faces never get cut off!
          sy = (img.naturalHeight - sh) * 0.34;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);
        quantizePastelWarmPixels(ctx, pw, ph);

        // Build a crisp upscaled nearest-neighbor PNG data URL for the 2D Gallery Modal
        const up = document.createElement('canvas');
        up.width = pw * 8;
        up.height = ph * 8;
        const uctx = up.getContext('2d');
        uctx.imageSmoothingEnabled = false;
        uctx.drawImage(c, 0, 0, up.width, up.height);

        resolve({
          pixelCanvas: c,
          pixelDataUrl: up.toDataURL('image/png'),
          originalUrl: imageUrl,
        });
      };

      img.onerror = () => {
        const c = document.createElement('canvas');
        c.width = this.pixelW;
        c.height = this.pixelH;
        const ctx = c.getContext('2d');
        drawWarmPixelPlaceholder(ctx, this.pixelW, this.pixelH);
        resolve({
          pixelCanvas: c,
          pixelDataUrl: c.toDataURL('image/png'),
          originalUrl: imageUrl,
        });
      };

      img.src = imageUrl;
    });

    this._cache.set(imageUrl, promise);
    return promise;
  }

  /**
   * Switches the active photo displayed on the 3D Couple Pixel Frame on the wall.
   */
  async setActivePhotoIndex(index) {
    if (!this.items.length) return null;
    const safeIdx = ((index % this.items.length) + this.items.length) % this.items.length;
    this._currentIndex = safeIdx;
    const item = this.items[safeIdx];
    const processed = await this.loadPixelArt(item.imageUrl);
    if (this._currentIndex === safeIdx && processed?.pixelCanvas) {
      this.wallCtx.clearRect(0, 0, this.pixelW, this.pixelH);
      this.wallCtx.imageSmoothingEnabled = false;
      this.wallCtx.drawImage(processed.pixelCanvas, 0, 0, this.pixelW, this.pixelH);
      this.wallTexture.needsUpdate = true;
    }
    return { item, ...processed };
  }

  dispose() {
    this.wallTexture.dispose();
    this._cache.clear();
  }
}
