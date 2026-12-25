# Local Articles Directory (`src/content/articles`)

Every `.json` file in this directory is automatically loaded by **Nashr Journal** at build time (via `import.meta.glob`).

## Recommended publishing workflow

1. Compose or edit articles inside `/admin` (Editorial Studio).
2. Export your changes using **Export All** (`nashr-articles.json`) or single **Export JSON** (`<slug>.json`).
3. Import into this directory with validation and automatic SEO regeneration:
   ```bash
   npm run articles:import -- path/to/nashr-articles.json
   ```
   *(Or drop a single `<slug>.json` file directly into `src/content/articles/`.)*
4. Run `npm run build` — this regenerates `public/sitemap.xml` (published articles only) and `public/robots.txt`, then builds `dist/`.

## Manual JSON fields

- `id`: unique string (letters, digits, hyphens, underscores)
- `slug`: lowercase letters, digits, hyphens (URL: `/articles/<slug>`)
- `status`: `"published"` (public & indexed), `"draft"`, or `"scheduled"`
- `featured`: `true` or `false`
- `category` / `categoryFa`: English & Persian category names
- `tags`: array of strings
- `coverImage`: `/src/assets/images/...` or an `https://...` image URL
- `readingTime`: estimated minutes (number)
- `viewCount`: initial view count (number)
- `publishDate`: `"YYYY-MM-DD"`
- `authorId`, `authorName`, `authorNameFa`
- `references`: array of source/citation strings
- `en`: `{ title, subtitle, summary, content, seoTitle, seoDescription, ogImage }`
- `fa`: `{ title, subtitle, summary, content, seoTitle, seoDescription, ogImage }`
- `theme`: per-article color & light/dark configuration

For a complete Persian guide, see `GUIDE_FA.md` in the project root.
