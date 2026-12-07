import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

import { ASSETS_DIR } from './src/site'

/**
 * Builds the landing page's only script and stylesheet, hashed under
 * /landing/ (never /assets/, the web app's). scripts/prerender.tsx then
 * writes the pages around them from the manifest.
 */
export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    // LANDING_OUT_DIR: a folder of its own (the e2e spec builds there).
    outDir: process.env.LANDING_OUT_DIR ?? 'dist',
    assetsDir: ASSETS_DIR,
    manifest: true,
    emptyOutDir: true,
    // Fonts stay files (cached forever), never inlined into the CSS.
    assetsInlineLimit: 0,
    rollupOptions: { input: 'src/client/main.ts' },
  },
})
