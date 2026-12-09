# web-geo — Astro static GEO knowledge base

Owner: Claude Code (Window 2). Pure static output for Cloudflare Pages (`npm run build` → `dist/`).

## Commands

| Command | What it does |
|---|---|
| `npm run build` | `clean_dist.mjs` → `sync_llms_txt.mjs` (regenerates `public/llms.txt` + `public/robots.txt`) → `astro build` |
| `npm run verify` | Post-build acceptance checks on `dist/` (pages, JSON-LD @graph, llms/robots/sitemap, TFDA banned-word scan on pharma pages) |
| `npm run pack-to-md -- <2_content_pack.json> [--check]` | ContentPack → `src/content/<category>/<slug>.md` (reference implementation of the publisher mapping) |
| `npm run dev` | Local dev server |

Env: `GEO_SITE_URL` (default `https://geo.example.com`), optional `GEO_SITE_NAME`, `ASTRO_CACHE_DIR`.
Cloudflare Pages: build command `npm run build`, output dir `dist`, root dir `web-geo`, set `GEO_SITE_URL`.

## Markdown contract for `workers/4_publisher`

Write `src/content/<category>/<slug>.md`. Frontmatter = every `geo_article.frontmatter` key (flattened) +
`seo_geo_summary`, `answer_first_capsule`, `comparison_table`, `faqs` (+ optional `disclaimer` from
`compliance.disclaimer`). File body = `geo_article.markdown_body`. Quote dates (`"2026-12-03"`).
Simplest path: run `node web-geo/scripts/pack_to_md.mjs <run_dir>/2_content_pack.json`.

`src/content/config.ts` validates with `.strict()` objects and the same length / pattern / enum rules as
`schemas/content_pack.schema.json`, plus `canonical_path == /<category>/<slug>/`. Unknown keys fail the build.

The publisher does **not** need to edit `llms.txt` or `sitemap.xml`: both are regenerated on every build.

## Rendering notes

- `markdown_body` repeats the H1, Answer-First blockquote, comparison table, FAQ and disclaimer. The page renders those
  from structured frontmatter, so `src/lib/remark-geo-dedupe.mjs` drops them from the body (one H1, no duplicate facts).
  An H2 section that contains only a table is treated as the comparison table and removed; numbered H2s in the body
  will therefore skip that number (e.g. 一、→ 三、). 2_brain can avoid this by not numbering H2 headings.
- JSON-LD: one `@graph` per article — WebSite, WebPage, Person (`hasCredential`, `knowsAbout`), Article/TechArticle,
  FAQPage, BreadcrumbList. Person `@id` is `/<category>/#author`, so it assumes one author persona per track.
- Zero client JS; CSS is inlined.

## Known environment issue

Node 24.x `fs.rmSync` hard-crashes (exit `0xC0000409`) on Windows paths with non-ASCII characters, such as this
OneDrive folder. Astro uses it to empty `dist/`, so `scripts/clean_dist.mjs` deletes `dist/` with `fs.promises.rm` first.
Do not run `astro build` directly over an existing `dist/` here; use `npm run build`.
