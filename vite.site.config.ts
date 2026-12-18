import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

/**
 * Dedicated Vite config to build ONLY the static product landing page into dist-site/index.html.
 * Compatible with Vercel, GitHub Pages (subpath-safe via base: './'), Cloudflare Pages, and Netlify.
 */
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'rename-landing-to-index',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) return;
        const outDir = path.resolve(import.meta.dirname, 'dist-site');
        const landingHtml = path.join(outDir, 'landing.html');
        const indexHtml = path.join(outDir, 'index.html');
        if (fs.existsSync(landingHtml)) {
          fs.renameSync(landingHtml, indexHtml);
        }
      },
    },
  ],
  build: {
    outDir: 'dist-site',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, 'landing.html'),
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
});
