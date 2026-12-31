import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // The folder exactly as Windows spells it. Some terminals report "c:\" instead
  // of "C:\", and Vite would then silently find no photos.
  root: realpathSync.native(fileURLToPath(new URL('.', import.meta.url))),
  plugins: [react()],
  // Relative paths, so the built site works on any host or sub-folder.
  base: './',
  build: { chunkSizeWarningLimit: 1400 },
})