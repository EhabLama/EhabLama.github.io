import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One Markdown file per milestone. The body becomes the description.
const timeline = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/timeline' }),
  schema: z.object({
    year: z.number().int(),
    type: z.enum(['work', 'edu', 'project']),
    title: z.string(),
    tags: z.array(z.string()).default([]),
    link: z.string().url().optional(),
    // Higher shows first within a year.
    order: z.number().default(0),
  }),
});

// The CV: frontmatter drives the terminal greeting, skills and contact;
// the Markdown body is the CV text itself.
const cv = defineCollection({
  loader: glob({ pattern: 'cv.md', base: './src/content' }),
  schema: z.object({
    name: z.string(),
    handle: z.string(),
    role: z.string(),
    location: z.string(),
    stack: z.array(z.string()),
    status: z.string(),
    codingSince: z.number().int(),
    sample: z.boolean().default(false),
    pdf: z.string().optional(),
    skills: z.array(z.object({ label: z.string(), items: z.string() })),
    links: z.array(z.object({ label: z.string(), text: z.string(), href: z.string() })),
  }),
});

export const collections = { timeline, cv };
