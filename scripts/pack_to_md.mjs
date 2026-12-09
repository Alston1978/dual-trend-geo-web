#!/usr/bin/env node
// Reference converter: ContentPack JSON (schemas/content_pack.schema.json) -> Astro Markdown.
// This is the exact .md layout src/content/config.ts validates; workers/4_publisher can call it
// (`node web-geo/scripts/pack_to_md.mjs <2_content_pack.json>`) or reimplement the same mapping.
//
// Usage:
//   node scripts/pack_to_md.mjs <pack.json> [<pack.json> ...] [--out-root <dir>] [--check]
//     --out-root  web-geo root to write under (default: this project's web-geo/)
//     --check     do not write; exit 1 if any target file differs from the generated output
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { readTextIfExists, writeTextIfChanged } from './lib/fsutil.mjs';

const WEB_GEO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// GeoFrontmatter keys, in contract order.
const FRONTMATTER_KEYS = [
  'slug',
  'category',
  'canonical_path',
  'title_h1',
  'seo_title',
  'published_date',
  'updated_date',
  'schema_org_type',
  'tags',
  'author_person',
  'citations',
];
// geo_article sibling keys carried into frontmatter (markdown_body becomes the file body).
const ARTICLE_KEYS = ['seo_geo_summary', 'answer_first_capsule', 'comparison_table', 'faqs'];

/** @returns {{ relPath: string, content: string }} */
export function packToMarkdown(pack) {
  const article = pack?.geo_article;
  if (!article?.frontmatter) throw new Error('pack.geo_article.frontmatter is missing');
  const fm = article.frontmatter;

  const unknown = Object.keys(fm).filter((k) => !FRONTMATTER_KEYS.includes(k));
  if (unknown.length) throw new Error(`unexpected frontmatter keys: ${unknown.join(', ')}`);

  const data = {};
  for (const key of FRONTMATTER_KEYS) {
    if (fm[key] === undefined) throw new Error(`geo_article.frontmatter.${key} is missing`);
    data[key] = fm[key];
  }
  for (const key of ARTICLE_KEYS) {
    if (article[key] === undefined) throw new Error(`geo_article.${key} is missing`);
    data[key] = article[key];
  }
  if (pack.compliance?.disclaimer) data.disclaimer = pack.compliance.disclaimer;

  if (typeof article.markdown_body !== 'string' || article.markdown_body.length === 0) {
    throw new Error('geo_article.markdown_body is missing');
  }

  // YAML 1.1 output quotes date-like strings ("2026-12-03"), so Astro's parser keeps them as strings.
  const yamlText = stringify(data, { version: '1.1', lineWidth: 0, minContentWidth: 0 });
  const body = article.markdown_body.endsWith('\n') ? article.markdown_body : `${article.markdown_body}\n`;

  return {
    relPath: path.posix.join('src', 'content', fm.category, `${fm.slug}.md`),
    content: `---\n${yamlText}---\n\n${body}`,
  };
}

async function main(argv) {
  const files = [];
  let outRoot = WEB_GEO_ROOT;
  let check = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--check') check = true;
    else if (a === '--out-root') outRoot = path.resolve(argv[++i]);
    else files.push(a);
  }
  if (files.length === 0) {
    console.error('usage: pack_to_md.mjs <pack.json> [...] [--out-root <dir>] [--check]');
    return 2;
  }

  let failures = 0;
  for (const file of files) {
    const pack = JSON.parse(await readFile(file, 'utf8'));
    const { relPath, content } = packToMarkdown(pack);
    const target = path.join(outRoot, relPath);
    if (check) {
      const same = (await readTextIfExists(target)) === content;
      console.log(`${same ? 'MATCH ' : 'DIFFER'} ${relPath} <- ${path.basename(file)}`);
      if (!same) failures += 1;
    } else {
      const written = await writeTextIfChanged(target, content);
      console.log(`${written ? 'WROTE ' : 'SAME  '} ${relPath} <- ${path.basename(file)}`);
    }
  }
  return failures ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(`[pack_to_md] FAILED: ${err.message}`);
      process.exit(1);
    });
}
