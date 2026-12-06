import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // GitHub Pages publishes this project under /knit-design-studio/.
  base: '/knit-design-studio/',
  plugins: [react()],
})
