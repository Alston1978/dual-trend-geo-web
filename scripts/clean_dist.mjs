#!/usr/bin/env node
// prebuild: delete dist/ with the async fs.promises.rm before `astro build` runs.
//
// Why: Astro empties outDir with fs.rmSync. On Windows with Node 24.x, fs.rmSync (native C++
// implementation) hard-crashes the process (exit 0xC0000409, no JS error) when the path contains
// non-ASCII characters — e.g. this project's "OneDrive - 東森集團企業/…" location. Reproduced
// 2026-12-03 on Node 24.6.0: rmSync crashed, fs.promises.rm on the same tree succeeded.
// With dist/ already gone, Astro's emptyDir has nothing to remove and the build completes.
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CACHE_DIR = path.resolve(ROOT, process.env.ASTRO_CACHE_DIR || './node_modules/.astro');
const DATA_STORES = [
  path.join(ROOT, '.astro', 'data-store.json'),
  path.join(CACHE_DIR, 'data-store.json'),
];

try {
  // maxRetries covers transient OneDrive/AV locks (EBUSY/EPERM).
  await rm(DIST, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  // Also invalidate Astro 5 Content Layer Markdown cache so remark plugin edits take effect immediately.
  for (const store of DATA_STORES) {
    await rm(store, { force: true, maxRetries: 5, retryDelay: 300 });
  }
  console.log(`[clean_dist] removed ${path.relative(ROOT, DIST) || DIST} and reset Astro data-store cache`);
} catch (err) {
  console.error(`[clean_dist] FAILED to remove dist/: ${err.message}`);
  process.exit(1);
}
