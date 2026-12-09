// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { optimizeImages } from './scripts/optimize-images.mjs';
import tailwindcss from '@tailwindcss/vite';

// Update this to the production domain before launch (used for canonical URLs + sitemap).
const SITE_URL = 'https://www.candorcrete.com';

export default defineConfig({
  site: SITE_URL,
  integrations: [
    { name: 'responsive-upload-images', hooks: { 'astro:config:setup': async () => { await optimizeImages(); } } },
    sitemap({
      filter: (page) => {
        const pathname = new URL(page).pathname.replace(/\/$/, '');
        return !page.includes('/admin') && pathname !== '/thank-you';
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
