#!/usr/bin/env node
// prebuild / predev: regenerate public/llms.txt and public/robots.txt from src/content/**.
// Deterministic output (no timestamps) and write-if-changed, so it is safe to run on every
// build and never conflicts with workers/4_publisher dropping new .md files.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { SITE_URL, SITE_NAME, SITE_DESCRIPTION, CATEGORY_ORDER, TRACKS, absoluteUrl } from '../site.config.mjs';
import { splitFrontmatter, writeTextIfChanged } from './lib/fsutil.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.join(ROOT, 'src', 'content');
const PUBLIC_DIR = path.join(ROOT, 'public');

const REQUIRED = ['slug', 'category', 'canonical_path', 'title_h1', 'seo_geo_summary', 'updated_date', 'published_date'];

const AI_CRAWLERS = [
  ['OAI-SearchBot', 'OpenAI ChatGPT Search index'],
  ['ChatGPT-User', 'OpenAI ChatGPT user-initiated browsing'],
  ['GPTBot', 'OpenAI'],
  ['PerplexityBot', 'Perplexity search index'],
  ['Perplexity-User', 'Perplexity user-initiated fetch'],
  ['ClaudeBot', 'Anthropic'],
  ['Claude-SearchBot', 'Anthropic Claude search index'],
  ['Claude-User', 'Anthropic Claude user-initiated fetch'],
  ['Google-Extended', 'Google Gemini / AI Overviews grounding'],
  ['Googlebot', 'Google Search (AI Overviews source)'],
  ['Bingbot', 'Bing / Copilot'],
  ['Applebot-Extended', 'Apple Intelligence'],
];

async function loadCategory(category) {
  const dir = path.join(CONTENT_DIR, category);
  let names;
  try {
    names = await readdir(dir);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const entries = [];
  for (const name of names.filter((n) => n.endsWith('.md') && !n.startsWith('_')).sort()) {
    const file = path.join(dir, name);
    const { frontmatterText } = splitFrontmatter(await readFile(file, 'utf8'), file);
    const data = parse(frontmatterText) ?? {};
    for (const key of REQUIRED) {
      if (data[key] === undefined || data[key] === null || data[key] === '') {
        throw new Error(`${file}: frontmatter is missing required field '${key}'`);
      }
    }
    for (const key of ['published_date', 'updated_date']) {
      if (data[key] instanceof Date) data[key] = data[key].toISOString().slice(0, 10);
      data[key] = String(data[key]);
    }
    if (data.category !== category) {
      throw new Error(`${file}: category '${data.category}' does not match folder '${category}'`);
    }
    entries.push(data);
  }
  return entries.sort(
    (a, b) =>
      b.updated_date.localeCompare(a.updated_date) ||
      b.published_date.localeCompare(a.published_date) ||
      a.slug.localeCompare(b.slug),
  );
}

const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();

function renderLlmsTxt(byCategory) {
  const lines = [
    `# ${SITE_NAME}`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    '本站為純靜態常青知識庫。每篇文章頂部皆有 Answer-First 結論膠囊，並附作者專業資歷、發布與最後審閱日期、結構化比較表、FAQ 與參考文獻；結構化資料以 Schema.org JSON-LD（Person、Article／TechArticle、FAQPage）提供。引用時請以各文章的 canonical URL 為準。',
  ];
  for (const category of CATEGORY_ORDER) {
    const track = TRACKS[category];
    lines.push('', `## ${track.label}`, '', track.description, '');
    const entries = byCategory[category];
    if (entries.length === 0) {
      lines.push('- （目前尚無文章）');
      continue;
    }
    for (const e of entries) {
      lines.push(
        `- [${oneLine(e.title_h1)}](${absoluteUrl(e.canonical_path)}): ${oneLine(e.seo_geo_summary)}（最後審閱：${e.updated_date}）`,
      );
    }
  }
  lines.push(
    '',
    '## Optional',
    '',
    `- [${TRACKS['pharma-beauty'].label}總覽](${absoluteUrl('/pharma-beauty/')})`,
    `- [${TRACKS['ai-notes'].label}總覽](${absoluteUrl('/ai-notes/')})`,
    `- [Sitemap](${absoluteUrl('/sitemap.xml')}): 全站 URL 與最後更新日期`,
    '',
  );
  return lines.join('\n');
}

function renderRobotsTxt() {
  const lines = ['# AI search / answer engines are explicitly welcome to crawl and cite this site.', ''];
  for (const [agent, note] of AI_CRAWLERS) {
    lines.push(`# ${note}`, `User-agent: ${agent}`, 'Allow: /', '');
  }
  lines.push(
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
    `# LLM-readable site index: ${SITE_URL}/llms.txt`,
    '',
  );
  return lines.join('\n');
}

async function main() {
  const byCategory = {};
  for (const category of CATEGORY_ORDER) byCategory[category] = await loadCategory(category);

  const llmsWritten = await writeTextIfChanged(path.join(PUBLIC_DIR, 'llms.txt'), renderLlmsTxt(byCategory));
  const robotsWritten = await writeTextIfChanged(path.join(PUBLIC_DIR, 'robots.txt'), renderRobotsTxt());

  const counts = CATEGORY_ORDER.map((c) => `${c}=${byCategory[c].length}`).join(', ');
  console.log(
    `[sync_llms_txt] site=${SITE_URL} ${counts} llms.txt=${llmsWritten ? 'updated' : 'unchanged'} robots.txt=${robotsWritten ? 'updated' : 'unchanged'}`,
  );
}

main().catch((err) => {
  console.error(`[sync_llms_txt] FAILED: ${err.message}`);
  process.exit(1);
});
