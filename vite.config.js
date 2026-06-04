import { defineConfig } from 'vite'

export default defineConfig({
  // Base path — '/' works for Vercel
  base: '/',
  build: {
    outDir: 'dist',
  },
})
