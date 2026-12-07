import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' — relative asset paths so the build works at any GitHub Pages subpath (spec §12).
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{js,jsx}'],
  },
})
