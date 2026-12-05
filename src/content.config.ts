import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One Markdown file per milestone. The body is the description.
const timeline = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/timeline' }),
  schema: z.object({
    year: z.number().int(),
    type: z.enum(['work', 'edu', 'project']),
    title: z.string(),
    label: z.string().optional(),    // overrides the type label, e.g. "Certification"
    org: z.string().optional(),      // company, school, or "Personal"
    period: z.string().optional(),   // e.g. "Jun – Sep"
    tags: z.array(z.string()).default([]),
    link: z.string().url().optional(),
    order: z.number().default(0),    // higher shows first within a year
    pinned: z.boolean().default(false), // always shown open
  }),
});

// The CV. Frontmatter feeds the header, sidebar and contact; the body is the CV text.
const cv = defineCollection({
  loader: glob({ pattern: 'cv.md', base: './src/content' }),
  schema: z.object({
    name: z.string(),
    role: z.string(),
    location: z.string(),
    summary: z.string(),
    sample: z.boolean().default(false),
    pdf: z.string().optional(),      // e.g. /cv.pdf (put the file in public/)
    skills: z.array(z.object({ label: z.string(), items: z.array(z.string()) })),
    hobbies: z.array(z.object({
      label: z.string(),
      scene: z.enum(['guitar', 'surf', 'games']),
      text: z.string().optional(),
      // a chord progression that cycles in place of the text: one array of chords per bar
      chords: z.object({ song: z.string(), by: z.string(), bpm: z.number(), bars: z.array(z.array(z.string())) }).optional(),
    })).default([]),
    timezone: z.string().default('Asia/Makassar'), // IANA zone for the live clock in the hero
    links: z.array(z.object({ label: z.string(), text: z.string(), href: z.string() })),
  }),
});

export const collections = { timeline, cv };
