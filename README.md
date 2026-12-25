# Nashr Journal

A bilingual **Persian (RTL) / English (LTR)** static academic publishing platform with per-article custom editorial themes and a local Editorial Studio (`/admin`).

Nashr Journal runs with **zero Firebase, zero backend server, zero database, and zero paid services**. Published articles are stored as static JSON files inside `src/content/articles/` and compiled directly into the deployed site so **every visitor** sees them.

---

## Tech Stack

- **React 19** + **TypeScript** + **Vite 8**
- **Tailwind CSS v4**
- **React Router v7**
- **Zod v4** (runtime JSON import validation)
- **DOMPurify** (HTML sanitization for article bodies)
- **Lucide React** (icons)

---

## Installation & Local Development

```bash
npm install
npm run dev
```

The app runs at `http://localhost:3000`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server on port 3000 |
| `npm run lint` | Run TypeScript type checks (`tsc --noEmit`) |
| `npm run seo:generate` | Regenerate `public/sitemap.xml` (published articles only) and `public/robots.txt` |
| `npm run articles:import -- <file.json>` | Validate & write exported articles (`nashr-articles.json` or a single `<slug>.json`) into `src/content/articles/` and regenerate SEO files (add `--replace` to delete stale static files) |
| `npm run settings:import -- <site-settings.json>` | Validate & merge exported site settings into `src/content/site-settings.json` (supports `--dry-run`) |
| `npm run images:import -- <site-images.json>` | Validate & apply exported independent site image settings into `src/content/site-images.json` |
| `npm run data:import -- <nashr-full-backup.json>` | Atomically validate & migrate settings, site images, and articles into `src/content/` without deleting existing articles (supports `--dry-run`) |
| `npm run build` | Generate `public/sitemap.xml` & `public/robots.txt` and build production bundle into `dist/` |
| `npm run preview` | Preview the built static site locally |

---

## Static Article Architecture

- **Published & static articles:** `src/content/articles/*.json` (automatically loaded at build time via `import.meta.glob`).
- **Site settings:** `src/content/site-settings.json`.
- **Independent site images:** `src/content/site-images.json` (9 independent slots + per-category images; empty `""` stays empty and never resurrects defaults). See `GUIDE_IMAGES_FA.md` for the Persian guide.
- **Bundled images:** `src/assets/images/` (automatically copied to `dist/src/assets/images/` during build).
- **SEO files:** `public/sitemap.xml` and `public/robots.txt` (generated automatically on every `npm run build`; only `status: "published"` articles are listed in `sitemap.xml`, and `/admin` is disallowed in `robots.txt`).
- **Temporary drafts & preferences:** Browser `localStorage` holds only local drafts/overrides, language preference, appearance mode, local contact notes, and local view counters. `localStorage` is **not** the permanent database.

### Article JSON Schema

Every article supports:

- `id`, `slug`, `status` (`"draft" | "published" | "scheduled"`), `featured`
- `authorId`, `authorName`, `authorNameFa`
- `publishDate`, `scheduledFor`
- `category`, `categoryFa`, `tags`
- `coverImage`, `additionalImages`, `references`
- `readingTime`, `viewCount`
- `en` / `fa` localized objects: `title`, `subtitle`, `summary`, `content` (sanitized HTML), `seoTitle`, `seoDescription`, `ogImage`
- `theme`: per-article color palette & light/dark mode config

See `src/content/articles/README.md` for details.

---

## Publishing Workflow (Making Articles Visible to All Visitors)

Because a static website cannot write directly to files on a deployed server from the browser, Nashr Journal uses a safe, repeatable JSON export/import workflow:

1. Open `/admin` (or click **Editorial Studio / مدیریت** in the footer).
2. Create or edit an article (title, subtitle, author, date, category, summary, cover image, full content, references, tags, SEO title/description, custom theme).
3. Click **Save Draft** to save temporarily in your browser.
4. Click **Preview** to inspect the article (`/articles/<slug>?preview=true` sets `noindex, nofollow` and stays hidden from public listings).
5. Click **Publish** when ready.
6. Click **Export All** in the `Articles` tab (downloads `nashr-articles.json`) or **Export JSON** for a single article (`<slug>.json`).
7. Sync into your repository:
   ```bash
   npm run articles:import -- path/to/nashr-articles.json
   ```
   *(Pass `--replace` if you also want deleted static files removed from `src/content/articles/`.)*
8. Rebuild and deploy:
   ```bash
   npm run build
   ```
   Every published article is now baked into the static build and visible to **all** visitors.

### Optional: Set Canonical Site URL for SEO

When building for production, set `SITE_URL` so `public/sitemap.xml` and `public/robots.txt` contain full absolute URLs:

```bash
SITE_URL=https://yourdomain.com npm run build
```

---

## Deploying

Deploy the `dist/` directory to any static host:

- **Netlify:** Build command `npm run build`, publish directory `dist`, add SPA redirect `/* /index.html 200`.
- **Vercel:** Framework preset `Vite`, build command `npm run build`, output directory `dist`.
- **Cloudflare Pages:** Build command `npm run build`, build output directory `dist`.
- **GitHub Pages:** Deploy `dist/` with SPA fallback (`404.html`).

---

## Security & Static Limitations

- **No authentication:** Because there is no backend server, `/admin` has no login gate or fake client-side password. Only edit/use it privately before building, or protect `/admin` at your hosting/CDN layer if deployed publicly.
- **No direct server writes:** Browser edits are stored temporarily in `localStorage` until you export JSON, import into `src/content/articles/`, rebuild, and redeploy.
- **Contact form & view counts:** Stored locally in the visitor's browser when no backend is configured; readers are encouraged to also use the direct `mailto:` email address on `/contact`.
- **Local image uploads:** Images uploaded inside `/admin` are processed as Data URLs (2 MB max). For production-grade large images, place files inside `src/assets/images/` and reference `/src/assets/images/<filename>`.
- **Persian guides:** See `GUIDE_FA.md` (general guide), `GUIDE_IMAGES_FA.md` (independent site images), and `GUIDE_GITHUB_FA.md` (full backup, GitHub upload & redeploy).
