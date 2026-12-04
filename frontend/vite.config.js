import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const customBgmPath = path.resolve(__dirname, 'public/audio/bgm/central_perk.mp3');
const galleryDirPath = path.resolve(__dirname, 'public/assets/gallery');

function scanGalleryImageFiles() {
  try {
    if (!fs.existsSync(galleryDirPath)) return [];
    return fs
      .readdirSync(galleryDirPath)
      .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  } catch {
    return [];
  }
}

export default defineConfig({
  base: './',
  define: {
    __HAS_CUSTOM_BGM_MP3__: JSON.stringify(fs.existsSync(customBgmPath)),
    __GALLERY_FILES__: JSON.stringify(scanGalleryImageFiles()),
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
});
