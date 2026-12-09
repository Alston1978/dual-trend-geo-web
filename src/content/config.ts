/**
 * Content Collections — 1:1 mirror of schemas/content_pack.schema.json `geo_article`.
 *
 * Markdown file layout written by workers/4_publisher (see scripts/pack_to_md.mjs):
 *   src/content/<category>/<slug>.md
 *   ---
 *   <every GeoFrontmatter field, flattened>          (geo_article.frontmatter)
 *   seo_geo_summary / answer_first_capsule /
 *   comparison_table / faqs                          (geo_article siblings)
 *   disclaimer                                       (optional, from compliance.disclaimer)
 *   ---
 *   <geo_article.markdown_body>
 *
 * Length limits count Unicode code points, matching JSON Schema minLength/maxLength.
 * Objects are .strict() to mirror `additionalProperties: false`.
 */
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CANONICAL_RE = /^\/(pharma-beauty|ai-notes)\/[a-z0-9]+(-[a-z0-9]+)*\/$/;
const URL_RE = /^https?:\/\/.+/;
const QUESTION_END_RE = /[？?]\s*$/;

const codePoints = (s: string) => Array.from(s).length;

/** String with JSON-Schema-style code-point length bounds. */
const text = (min: number, max?: number) =>
  z.string().refine((s) => codePoints(s) >= min && (max === undefined || codePoints(s) <= max), {
    message: max === undefined ? `must be at least ${min} characters` : `must be ${min}–${max} characters`,
  });

/** YYYY-MM-DD. Unquoted YAML dates parse as Date objects; normalise them back to the contract string. */
const isoDate = z.preprocess(
  (v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString().slice(0, 10) : v),
  z.string().regex(DATE_RE, 'must be YYYY-MM-DD'),
);

const authorPerson = z
  .object({
    name: text(2),
    job_title: text(2),
    credentials: z.array(text(2)).min(1),
    knows_about: z.array(text(2)).min(2),
  })
  .strict();

const citation = z
  .object({
    title: text(3),
    publisher: text(2),
    year: z.number().int().min(1990).max(2100),
    url: z.string().regex(URL_RE, 'must start with http:// or https://').nullable(),
  })
  .strict();

const comparisonTable = z
  .object({
    caption: text(4, 120),
    headers: z.array(text(1)).min(3).max(6),
    rows: z.array(z.array(text(1)).min(3).max(6)).min(2).max(10),
  })
  .strict();

const faqItem = z
  .object({
    question: text(6, 120),
    answer: text(15, 500),
  })
  .strict();

type Category = 'pharma-beauty' | 'ai-notes';

const SCHEMA_ORG_TYPE = {
  'pharma-beauty': 'Article',
  'ai-notes': 'TechArticle',
} as const;

function geoArticleSchema<C extends Category>(category: C) {
  return z
    .object({
      // --- GeoFrontmatter (geo_article.frontmatter) ---
      slug: z.string().regex(SLUG_RE, 'must be English kebab-case'),
      category: z.literal(category),
      canonical_path: z.string().regex(CANONICAL_RE),
      title_h1: text(8, 90).refine((s) => QUESTION_END_RE.test(s), {
        message: 'title_h1 must be phrased as a question ending with ？ or ?',
      }),
      seo_title: text(10, 65),
      published_date: isoDate,
      updated_date: isoDate,
      schema_org_type: z.literal(SCHEMA_ORG_TYPE[category]),
      tags: z.array(text(2, 32)).min(2).max(8),
      author_person: authorPerson,
      citations: z.array(citation).min(1),
      // --- geo_article siblings ---
      seo_geo_summary: text(40, 180),
      answer_first_capsule: text(20, 80),
      comparison_table: comparisonTable,
      faqs: z.array(faqItem).min(3).max(8),
      // --- optional: compliance.disclaimer carried into the page footer ---
      disclaimer: text(10, 240).optional(),
    })
    .strict()
    .superRefine((d, ctx) => {
      const expected = `/${d.category}/${d.slug}/`;
      if (d.canonical_path !== expected) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['canonical_path'],
          message: `canonical_path must equal '${expected}'`,
        });
      }
    });
}

const pharmaBeauty = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/pharma-beauty' }),
  schema: geoArticleSchema('pharma-beauty'),
});

const aiNotes = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/ai-notes' }),
  schema: geoArticleSchema('ai-notes'),
});

export const collections = {
  'pharma-beauty': pharmaBeauty,
  'ai-notes': aiNotes,
};
