#!/usr/bin/env node
// Post-build acceptance check for dist/. Exit 0 only when every check passes.
//   node scripts/verify_dist.mjs [--dist <dir>]
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { SITE_URL, CATEGORY_ORDER, TRACKS, absoluteUrl } from '../site.config.mjs';
import { readTextIfExists, splitFrontmatter } from './lib/fsutil.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT_ROOT = path.resolve(ROOT, '..');
const distArg = process.argv.indexOf('--dist');
const DIST = distArg !== -1 ? path.resolve(process.argv[distArg + 1]) : path.join(ROOT, 'dist');

// Baseline evergreen articles that must always build.
const REQUIRED_ARTICLES = ['/pharma-beauty/topical-exosome-skincare-science/', '/ai-notes/contract-first-multi-agent-pipeline/'];

const results = [];
const check = (id, ok, detail = '') => results.push({ id, ok: Boolean(ok), detail });

const distFile = (urlPath) => path.join(DIST, ...urlPath.split('/').filter(Boolean), 'index.html');

const decodeEntities = (s) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&');

function extractJsonLd(html) {
  const re = /<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  const blocks = [];
  for (const m of html.matchAll(re)) blocks.push(m[1]);
  return blocks;
}

function graphNodes(docs) {
  return docs.flatMap((d) => (Array.isArray(d['@graph']) ? d['@graph'] : [d]));
}

const hasType = (node, type) => [].concat(node['@type']).includes(type);

async function loadContent() {
  const out = [];
  for (const category of CATEGORY_ORDER) {
    const dir = path.join(ROOT, 'src', 'content', category);
    for (const name of (await readdir(dir)).filter((n) => n.endsWith('.md') && !n.startsWith('_'))) {
      const file = path.join(dir, name);
      const { frontmatterText } = splitFrontmatter(await readFile(file, 'utf8'), file);
      out.push(parse(frontmatterText));
    }
  }
  return out;
}

async function loadBannedTerms() {
  const raw = await readTextIfExists(path.join(PROJECT_ROOT, 'config', 'tfda_banned_words.json'));
  if (raw === null) return null;
  const dict = JSON.parse(raw);
  const terms = Object.values(dict.categories ?? {})
    .flat()
    .map((e) => e.term)
    .filter(Boolean);
  const patterns = (dict.pattern_rules ?? []).map((r) => ({ id: r.id, re: new RegExp(r.regex, 'u') }));
  return { version: dict.dictionary_version, terms, patterns };
}

function visibleAndStructuredText(html) {
  // Keep JSON-LD text (it is published copy too); drop tags and CSS.
  return decodeEntities(html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '));
}

async function verifyArticle(data, bannedTerms) {
  const urlPath = data.canonical_path;
  const tag = urlPath;
  const html = await readTextIfExists(distFile(urlPath));
  check(`${tag} index.html exists`, html !== null, distFile(urlPath));
  if (html === null) return;

  const h1s = html.match(/<h1\b/gi) ?? [];
  check(`${tag} exactly one <h1>`, h1s.length === 1, `found ${h1s.length}`);

  const h2Texts = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) =>
    decodeEntities(m[1].replace(/<[^>]+>/g, '')).trim(),
  );
  const numberedH2s = h2Texts.filter((t) => /^(?:[一二三四五六七八九十百]+[、.．]|\d+[.、．)])/u.test(t));
  check(`${tag} no ordinal-prefixed <h2> headings`, numberedH2s.length === 0, numberedH2s.join(' | ') || 'clean');

  const canonical = /<link\s+rel="canonical"\s+href="([^"]+)"/i.exec(html)?.[1];
  check(`${tag} canonical = absolute contract URL`, canonical === absoluteUrl(urlPath), canonical);

  check(`${tag} Answer-First capsule rendered`, html.includes(data.answer_first_capsule));

  const blocks = extractJsonLd(html);
  check(`${tag} has ld+json block`, blocks.length > 0, `blocks=${blocks.length}`);
  const docs = [];
  blocks.forEach((b, i) => {
    try {
      docs.push(JSON.parse(b));
      check(`${tag} ld+json[${i}] is valid JSON`, true);
    } catch (err) {
      check(`${tag} ld+json[${i}] is valid JSON`, false, err.message);
    }
  });
  const nodes = graphNodes(docs);

  const person = nodes.find((n) => hasType(n, 'Person'));
  check(`${tag} Person node`, person, person?.name);
  const creds = Array.isArray(person?.hasCredential) ? person.hasCredential : [];
  check(
    `${tag} Person.hasCredential matches author_person.credentials`,
    creds.length === data.author_person.credentials.length &&
      creds.every((c, i) => c.name === data.author_person.credentials[i]),
    `${creds.length} credential(s)`,
  );
  if (data.category === 'pharma-beauty') {
    check(
      `${tag} Person.hasCredential includes pharmacist licence`,
      creds.some((c) => /藥師/.test(c.name ?? '')),
      creds.map((c) => c.name).join(' | '),
    );
  }
  check(
    `${tag} Person.knowsAbout`,
    Array.isArray(person?.knowsAbout) && person.knowsAbout.length >= 2,
    person?.knowsAbout?.join(' | '),
  );

  const expectedType = TRACKS[data.category].schemaOrgType;
  const article = nodes.find((n) => hasType(n, expectedType));
  check(`${tag} ${expectedType} node`, article);
  if (article) {
    check(`${tag} ${expectedType}.author -> Person @id`, article.author?.['@id'] && article.author['@id'] === person?.['@id']);
    check(`${tag} ${expectedType}.headline = title_h1`, article.headline === data.title_h1);
    check(`${tag} ${expectedType}.description = seo_geo_summary`, article.description === data.seo_geo_summary);
    check(`${tag} ${expectedType}.abstract = answer_first_capsule`, article.abstract === data.answer_first_capsule);
    check(
      `${tag} ${expectedType} dates`,
      article.datePublished === data.published_date && article.dateModified === data.updated_date,
      `${article.datePublished} / ${article.dateModified}`,
    );
    check(
      `${tag} ${expectedType}.mainEntityOfPage`,
      article.mainEntityOfPage?.['@id'] === absoluteUrl(urlPath),
    );
    check(
      `${tag} ${expectedType}.citation count`,
      Array.isArray(article.citation) && article.citation.length === data.citations.length,
      `${article.citation?.length}`,
    );
  }

  const faq = nodes.find((n) => hasType(n, 'FAQPage'));
  check(`${tag} FAQPage node`, faq);
  const qs = Array.isArray(faq?.mainEntity) ? faq.mainEntity : [];
  check(
    `${tag} FAQPage Question/acceptedAnswer = faqs`,
    qs.length === data.faqs.length &&
      qs.every(
        (q, i) =>
          hasType(q, 'Question') &&
          q.name === data.faqs[i].question &&
          hasType(q.acceptedAnswer ?? {}, 'Answer') &&
          q.acceptedAnswer.text === data.faqs[i].answer,
      ),
    `${qs.length} question(s)`,
  );

  check(`${tag} FAQ rendered as <details>`, (html.match(/<details\b/gi) ?? []).length === data.faqs.length);
  check(`${tag} no client JS bundles`, !/<script\b[^>]*\bsrc=/i.test(html));

  if (data.category === 'pharma-beauty') {
    if (bannedTerms === null) {
      check(`${tag} TFDA banned-word scan`, false, 'config/tfda_banned_words.json not found');
    } else {
      const textContent = visibleAndStructuredText(html);
      const hits = bannedTerms.terms.filter((t) => textContent.includes(t));
      check(
        `${tag} TFDA banned-word scan (${bannedTerms.version}, ${bannedTerms.terms.length} terms)`,
        hits.length === 0,
        hits.join(', ') || 'no hits',
      );
      const patternHits = bannedTerms.patterns
        .map((p) => ({ id: p.id, m: p.re.exec(textContent) }))
        .filter((p) => p.m)
        .map((p) => `${p.id}: ${p.m[0]}`);
      check(
        `${tag} TFDA pattern-rule scan (${bannedTerms.patterns.length} rules)`,
        patternHits.length === 0,
        patternHits.join(', ') || 'no hits',
      );
    }
  }
}

async function main() {
  const content = await loadContent();
  const bannedTerms = await loadBannedTerms();

  for (const p of REQUIRED_ARTICLES) {
    check(`content present for ${p}`, content.some((d) => d.canonical_path === p));
  }
  for (const data of content) await verifyArticle(data, bannedTerms);

  for (const p of ['/', '/pharma-beauty/', '/ai-notes/']) {
    check(`page ${p} exists`, (await readTextIfExists(distFile(p))) !== null);
  }

  const allUrls = content.map((d) => absoluteUrl(d.canonical_path));

  const llms = await readTextIfExists(path.join(DIST, 'llms.txt'));
  check('dist/llms.txt exists', llms !== null);
  if (llms !== null) {
    const missing = allUrls.filter((u) => !llms.includes(`](${u})`));
    check('dist/llms.txt links every evergreen URL', missing.length === 0, missing.join(', ') || `${allUrls.length} URL(s)`);
    check('dist/llms.txt starts with H1', llms.startsWith('# '));
  }

  const robots = await readTextIfExists(path.join(DIST, 'robots.txt'));
  check('dist/robots.txt exists', robots !== null);
  if (robots !== null) {
    const agents = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended'];
    const missingAgents = agents.filter((a) => !new RegExp(`User-agent:\\s*${a}\\s*\\nAllow:\\s*/`, 'i').test(robots));
    check('dist/robots.txt allows AI crawlers', missingAgents.length === 0, missingAgents.join(', ') || agents.join(', '));
    check('dist/robots.txt points to sitemap', robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
    check('dist/robots.txt points to llms.txt', robots.includes(`${SITE_URL}/llms.txt`));
    check('dist/robots.txt has no Disallow rules', !/^Disallow:\s*\/\S*/im.test(robots));
  }

  const sitemap = await readTextIfExists(path.join(DIST, 'sitemap.xml'));
  check('dist/sitemap.xml exists', sitemap !== null);
  if (sitemap !== null) {
    check('dist/sitemap.xml is a urlset', /<urlset\b[^>]*sitemaps\.org\/schemas\/sitemap\/0\.9/.test(sitemap));
    for (const d of content) {
      const u = absoluteUrl(d.canonical_path);
      const block = new RegExp(`<url>\\s*<loc>${u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>\\s*<lastmod>([^<]+)</lastmod>`).exec(sitemap);
      check(`dist/sitemap.xml has ${d.canonical_path} with lastmod=updated_date`, block && block[1] === d.updated_date, block?.[1]);
    }
  }

  const failed = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id}${r.detail ? `  [${r.detail}]` : ''}`);
  console.log(`\nverify_dist: ${results.length - failed.length}/${results.length} passed (dist=${DIST}, site=${SITE_URL})`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(`[verify_dist] FAILED: ${err.stack ?? err.message}`);
  process.exit(1);
});
