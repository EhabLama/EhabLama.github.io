# Portfolio

Personal portfolio and CV, built with [Astro](https://astro.build) and deployed to GitHub Pages.

## Develop

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static output in dist/
```

## Content

- `src/content/cv.md`: CV. Frontmatter holds structured fields; the body is the CV text.
- `src/content/timeline/*.md`: one file per milestone (`year`, `type`: work | edu | project, `title`, `tags`, `order`). The body is the description.
- Schemas live in `src/content.config.ts`.

## Deploy

Every push to `main` builds and deploys via `.github/workflows/deploy.yml`.
One-time setup: in the repo go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
