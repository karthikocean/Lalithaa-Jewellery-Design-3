import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' => the built "dist" folder works from any sub-path / static host.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900 },
})
