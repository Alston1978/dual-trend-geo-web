import type { APIRoute } from 'astro';
import { CATEGORY_ORDER, absoluteUrl } from '../../site.config.mjs';
import { getAllArticles, getCategoryArticles, latestDate } from '../lib/content';

const xmlEscape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** Static /sitemap.xml: home, category hubs, and every evergreen article with <lastmod> = updated_date. */
export const GET: APIRoute = async () => {
  const all = await getAllArticles();
  const urls: Array<{ loc: string; lastmod?: string }> = [{ loc: absoluteUrl('/'), lastmod: latestDate(all) }];

  for (const category of CATEGORY_ORDER) {
    const entries = await getCategoryArticles(category);
    urls.push({ loc: absoluteUrl(`/${category}/`), lastmod: latestDate(entries) });
  }
  for (const e of all) {
    urls.push({ loc: absoluteUrl(e.data.canonical_path), lastmod: e.data.updated_date });
  }

  const body = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${xmlEscape(u.loc)}</loc>\n${u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : ''}  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
