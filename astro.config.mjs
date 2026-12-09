// @ts-check
import { defineConfig } from 'astro/config';
import { SITE_URL } from './site.config.mjs';
import remarkGeoDedupe from './src/lib/remark-geo-dedupe.mjs';

// Pure static output for Cloudflare Pages (no adapter, no server runtime).
export default defineConfig({
  site: SITE_URL,
  output: 'static',
  // Matches the contract: /pharma-beauty/<slug>/ and /ai-notes/<slug>/
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // Inline the small stylesheet: zero render-blocking requests, zero JS.
    inlineStylesheets: 'always',
  },
  // Optional relocation of the build cache (e.g. outside OneDrive) via ASTRO_CACHE_DIR.
  // NOTE: dist/ is removed by scripts/clean_dist.mjs in prebuild — see that file for why.
  cacheDir: process.env.ASTRO_CACHE_DIR || './node_modules/.astro',
  markdown: {
    // markdown_body repeats H1 / capsule / table / FAQ / disclaimer that the page renders
    // from structured frontmatter; drop those duplicates so each fact appears once.
    remarkPlugins: [remarkGeoDedupe],
  },
  devToolbar: {
    enabled: false,
  },
});
