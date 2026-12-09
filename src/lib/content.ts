import { getCollection, type CollectionEntry } from 'astro:content';
import { CATEGORY_ORDER } from '../../site.config.mjs';

export type Category = 'pharma-beauty' | 'ai-notes';
export type GeoEntry = CollectionEntry<'pharma-beauty'> | CollectionEntry<'ai-notes'>;
export type GeoData = GeoEntry['data'];

/** Newest review first, then newest publish, then slug for a stable order. */
export function byFreshness(a: GeoEntry, b: GeoEntry): number {
  return (
    b.data.updated_date.localeCompare(a.data.updated_date) ||
    b.data.published_date.localeCompare(a.data.published_date) ||
    a.data.slug.localeCompare(b.data.slug)
  );
}

export async function getCategoryArticles(category: Category): Promise<GeoEntry[]> {
  const entries = (await getCollection(category)) as GeoEntry[];
  return entries.sort(byFreshness);
}

export async function getAllArticles(): Promise<GeoEntry[]> {
  const lists = await Promise.all(CATEGORY_ORDER.map((c) => getCategoryArticles(c)));
  return lists.flat().sort(byFreshness);
}

export function latestDate(entries: GeoEntry[]): string | undefined {
  return entries.map((e) => e.data.updated_date).sort().at(-1);
}
