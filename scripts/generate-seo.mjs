import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ARTICLES_DIR = path.join(ROOT_DIR, 'src', 'content', 'articles');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getBaseUrl() {
  const raw = process.env.SITE_URL || process.env.APP_URL || '';
  return raw.trim().replace(/\/+$/, '');
}

export function generateSeoFiles({
  articlesDir = ARTICLES_DIR,
  publicDir = PUBLIC_DIR,
  baseUrl = getBaseUrl(),
} = {}) {
  fs.mkdirSync(publicDir, { recursive: true });

  const published = [];
  if (fs.existsSync(articlesDir)) {
    const files = fs.readdirSync(articlesDir).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const fullPath = path.join(articlesDir, file);
      try {
        const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
        if (
          data &&
          typeof data === 'object' &&
          data.status === 'published' &&
          typeof data.slug === 'string' &&
          /^[a-z0-9-]+$/.test(data.slug.trim())
        ) {
          published.push({
            slug: data.slug.trim(),
            publishDate: String(data.publishDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
          });
        }
      } catch (err) {
        console.warn(`[seo] Skipping unreadable article file ${file}: ${err.message}`);
      }
    }
  }

  published.sort((a, b) => b.publishDate.localeCompare(a.publishDate));

  const staticPaths = ['/', '/articles', '/about', '/contact', '/search'];
  const urlEntries = [
    ...staticPaths.map(
      (p) => `  <url>\n    <loc>${escapeXml(baseUrl + p)}</loc>\n    <changefreq>weekly</changefreq>\n  </url>`
    ),
    ...published.map(
      (a) =>
        `  <url>\n    <loc>${escapeXml(`${baseUrl}/articles/${a.slug}`)}</loc>\n    <lastmod>${escapeXml(
          a.publishDate
        )}</lastmod>\n    <changefreq>monthly</changefreq>\n  </url>`
    ),
  ];

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries.join(
    '\n'
  )}\n</urlset>\n`;

  const robotsTxt = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    baseUrl ? `Sitemap: ${baseUrl}/sitemap.xml` : 'Sitemap: /sitemap.xml',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf8');
  fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf8');

  return { publishedCount: published.length, baseUrl };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = generateSeoFiles();
  console.log(
    `[seo] Generated public/sitemap.xml (${result.publishedCount} published articles) and public/robots.txt`
  );
}
