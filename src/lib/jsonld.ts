import { SITE_LANG, SITE_NAME, SITE_DESCRIPTION, TRACKS, absoluteUrl } from '../../site.config.mjs';
import type { Category, GeoData, GeoEntry } from './content';

type Node = Record<string, unknown>;

const WEBSITE_ID = absoluteUrl('/#website');

/** Stable Person @id per track, anchored on the category hub page. */
export function personId(category: Category): string {
  return absoluteUrl(`/${category}/#author`);
}

/**
 * Serialise JSON-LD for inline <script>. `</` becomes `<\/` (so `</script>` cannot close the
 * tag) and `<!--` is escaped; both are valid JSON string escapes, so JSON.parse still works.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/<\//g, '<\\/').replace(/<!--/g, '\\u003c!--');
}

function websiteNode(): Node {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    url: absoluteUrl('/'),
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    inLanguage: SITE_LANG,
  };
}

function personNode(d: GeoData): Node {
  const p = d.author_person;
  return {
    '@type': 'Person',
    '@id': personId(d.category),
    name: p.name,
    jobTitle: p.job_title,
    hasCredential: p.credentials.map((c) => ({
      '@type': 'EducationalOccupationalCredential',
      name: c,
    })),
    knowsAbout: p.knows_about,
    url: absoluteUrl(`/${d.category}/`),
  };
}

function breadcrumbNode(id: string, items: Array<{ name: string; path: string }>): Node {
  return {
    '@type': 'BreadcrumbList',
    '@id': id,
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: absoluteUrl(it.path),
    })),
  };
}

/** @graph for an evergreen article: WebSite, WebPage, Person, Article|TechArticle, FAQPage, BreadcrumbList. */
export function buildArticleGraph(d: GeoData): Node {
  const track = TRACKS[d.category];
  const url = absoluteUrl(d.canonical_path);
  const author = { '@id': personId(d.category) };

  const article: Node = {
    '@type': d.schema_org_type,
    '@id': `${url}#article`,
    headline: d.title_h1,
    name: d.seo_title,
    description: d.seo_geo_summary,
    abstract: d.answer_first_capsule,
    datePublished: d.published_date,
    dateModified: d.updated_date,
    inLanguage: SITE_LANG,
    keywords: d.tags,
    articleSection: track.label,
    author,
    publisher: author,
    mainEntityOfPage: { '@id': url },
    isPartOf: { '@id': WEBSITE_ID },
    url,
    citation: d.citations.map((c) => {
      const work: Node = {
        '@type': 'CreativeWork',
        name: c.title,
        publisher: { '@type': 'Organization', name: c.publisher },
        datePublished: String(c.year),
      };
      if (c.url) work.url = c.url;
      return work;
    }),
  };

  const faqPage: Node = {
    '@type': 'FAQPage',
    '@id': `${url}#faq`,
    url,
    inLanguage: SITE_LANG,
    isPartOf: { '@id': url },
    mainEntity: d.faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };

  const webPage: Node = {
    '@type': 'WebPage',
    '@id': url,
    url,
    name: d.seo_title,
    description: d.seo_geo_summary,
    inLanguage: SITE_LANG,
    isPartOf: { '@id': WEBSITE_ID },
    datePublished: d.published_date,
    dateModified: d.updated_date,
    breadcrumb: { '@id': `${url}#breadcrumb` },
    mainEntity: { '@id': `${url}#article` },
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteNode(),
      webPage,
      personNode(d),
      article,
      faqPage,
      breadcrumbNode(`${url}#breadcrumb`, [
        { name: SITE_NAME, path: '/' },
        { name: track.label, path: `/${d.category}/` },
        { name: d.title_h1, path: d.canonical_path },
      ]),
    ],
  };
}

/** @graph for a listing page (home or category hub). */
export function buildCollectionGraph(opts: {
  path: string;
  name: string;
  description: string;
  entries: GeoEntry[];
  breadcrumb?: Array<{ name: string; path: string }>;
  authors?: GeoData[];
}): Node {
  const url = absoluteUrl(opts.path);
  const page: Node = {
    '@type': 'CollectionPage',
    '@id': url,
    url,
    name: opts.name,
    description: opts.description,
    inLanguage: SITE_LANG,
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: opts.entries.map((e, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(e.data.canonical_path),
        name: e.data.title_h1,
      })),
    },
  };
  const graph: Node[] = [websiteNode(), page];
  if (opts.breadcrumb) {
    page.breadcrumb = { '@id': `${url}#breadcrumb` };
    graph.push(breadcrumbNode(`${url}#breadcrumb`, opts.breadcrumb));
  }
  for (const a of opts.authors ?? []) graph.push(personNode(a));
  return { '@context': 'https://schema.org', '@graph': graph };
}
