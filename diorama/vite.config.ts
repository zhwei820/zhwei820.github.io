import { defineConfig } from 'vite'

// GitHub Pages serves this repo as static files under /diorama/dist/, so asset URLs must be relative.
export default defineConfig({
  base: './',
})
