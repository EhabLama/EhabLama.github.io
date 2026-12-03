import { getCollection, getEntry } from 'astro:content';

export const TYPE_LABEL = { work: 'Work', edu: 'Education', project: 'Project' } as const;

export async function loadSite() {
  const cv = await getEntry('cv', 'cv');
  if (!cv) throw new Error('src/content/cv.md is missing');
  const entries = (await getCollection('timeline')).sort(
    (a, b) => b.data.year - a.data.year || b.data.order - a.data.order,
  );
  const years = [...new Set(entries.map((e) => e.data.year))];
  const byYear = years.map((year) => ({ year, items: entries.filter((e) => e.data.year === year) }));
  return { cv, entries, byYear };
}
