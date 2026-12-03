// @ts-check
import { defineConfig } from 'astro/config';

// User site: served from the root of https://ehablama.github.io (repo EhabLama.github.io)
// If the repository is renamed to anything other than <user>.github.io,
// set `base: '/<repo-name>'` here.
export default defineConfig({
  site: 'https://ehablama.github.io',
});
