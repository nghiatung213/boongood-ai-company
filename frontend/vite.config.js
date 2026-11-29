import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const customBgmPath = path.resolve(__dirname, 'public/audio/bgm/central_perk.mp3');

export default defineConfig({
  base: './',
  define: {
    __HAS_CUSTOM_BGM_MP3__: JSON.stringify(fs.existsSync(customBgmPath)),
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
