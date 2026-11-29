/**
 * Lightweight client-side image resizer & JPEG compressor for smartphone/iPad photos.
 * Keeps uploads crisp for Gemini Vision while dramatically reducing 4G/5G upload size.
 */
export async function compressImageForChat(file, { maxEdge = 1280, quality = 0.82 } = {}) {
  if (!file) return null;

  // Read preview data URL
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được ảnh đính kèm.'));
    reader.readAsDataURL(file);
  });

  // Skip canvas re-encoding for GIFs or already-tiny images (< 380KB)
  if (file.type === 'image/gif' || file.size < 380 * 1024) {
    return {
      blob: file,
      fileName: file.name || 'photo.jpg',
      mimeType: file.type || 'image/jpeg',
      previewUrl: dataUrl,
      sizeBytes: file.size,
    };
  }

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
    el.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxEdge || height > maxEdge) {
    const ratio = Math.min(maxEdge / width, maxEdge / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b || file), outputMime, outputMime === 'image/jpeg' ? quality : undefined);
  });

  const compressedPreview = canvas.toDataURL(outputMime, 0.75);
  const safeName = (file.name || 'product_photo').replace(/\.[^.]+$/, '') + (outputMime === 'image/png' ? '.png' : '.jpg');

  return {
    blob,
    fileName: safeName,
    mimeType: outputMime,
    previewUrl: compressedPreview,
    sizeBytes: blob.size,
  };
}
