import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { guides } from './scripts/guides.mjs'

export default defineConfig({
  plugins: [react(), tailwind(), guides()],
  build: {
    target: 'es2022',
    // The separately cached MapLibre renderer includes its WebGL worker.
    chunkSizeWarningLimit: 1400,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'maplibre', test: /node_modules\/maplibre-gl/ },
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
          ],
        },
      },
    },
  },
})
