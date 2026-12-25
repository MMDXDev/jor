import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSeoFiles } from './generate-seo.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_ARTICLES_DIR = path.join(ROOT_DIR, 'src', 'content', 'articles');

const SLUG_REGEX = /^[a-z0-9-]+$/;
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

const DANGEROUS_SVG_RE =
  /<\s*(script|iframe|object|embed|foreignObject|link|meta|base)\b|on[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i;

export function isSafeUrl(url) {
  if (!url) return true;
  const trimmed = String(url).trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//') && !trimmed.includes('..');
  if (trimmed.startsWith('data:image/')) {
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('data:image/svg+xml')) {
      const commaIdx = trimmed.indexOf(',');
      if (commaIdx === -1) return false;
      const meta = lower.slice(0, commaIdx);
      const payload = trimmed.slice(commaIdx + 1);
      let decoded = '';
      try {
        decoded = meta.includes(';base64')
          ? Buffer.from(payload, 'base64').toString('utf8')
          : decodeURIComponent(payload);
      } catch {
        return false;
      }
      if (DANGEROUS_SVG_RE.test(decoded)) return false;
    }
    return /^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)(;|,)/i.test(
      trimmed
    );
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function validateArticle(raw, index) {
  const label = `Item #${index + 1}`;
  if (!raw || typeof raw !== 'object') {
    return { error: `${label}: expected a JSON object.` };
  }

  const enTitle = String(raw.en?.title || '').trim();
  const faTitle = String(raw.fa?.title || '').trim();
  if (!enTitle && !faTitle) {
    return { error: `${label}: missing both English and Persian titles.` };
  }

  const id = String(raw.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!id || !ID_REGEX.test(id)) {
    return { error: `${label} (${enTitle || faTitle}): invalid or missing id.` };
  }

  const slug = slugify(raw.slug || enTitle || id) || slugify(id);
  if (!SLUG_REGEX.test(slug)) {
    return { error: `${label} (${enTitle || faTitle}): invalid slug.` };
  }

  const status = raw.status === 'published' || raw.status === 'scheduled' ? raw.status : 'draft';
  const coverImage = isSafeUrl(String(raw.coverImage || '').trim())
    ? String(raw.coverImage || '').trim()
    : '';

  const clean = {
    id,
    slug,
    status,
    featured: Boolean(raw.featured),
    category: String(raw.category || 'Research').trim().slice(0, 80) || 'Research',
    categoryFa: String(raw.categoryFa || '').trim().slice(0, 80),
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim().slice(0, 60)).filter(Boolean).slice(0, 20)
      : [],
    coverImage,
    additionalImages: Array.isArray(raw.additionalImages)
      ? raw.additionalImages.map((u) => String(u).trim()).filter((u) => u && isSafeUrl(u)).slice(0, 20)
      : [],
    references: Array.isArray(raw.references)
      ? raw.references.map((r) => String(r).trim().slice(0, 1000)).filter(Boolean).slice(0, 100)
      : [],
    readingTime:
      typeof raw.readingTime === 'number' && Number.isFinite(raw.readingTime) && raw.readingTime >= 1
        ? Math.min(240, Math.round(raw.readingTime))
        : 5,
    viewCount:
      typeof raw.viewCount === 'number' && Number.isFinite(raw.viewCount) && raw.viewCount >= 0
        ? Math.round(raw.viewCount)
        : 0,
    publishDate: String(raw.publishDate || new Date().toISOString().slice(0, 10)).slice(0, 40),
    ...(raw.scheduledFor ? { scheduledFor: String(raw.scheduledFor).slice(0, 40) } : {}),
    authorId: String(raw.authorId || 'local-author').slice(0, 120),
    authorName: String(raw.authorName || '').trim().slice(0, 120),
    authorNameFa: String(raw.authorNameFa || '').trim().slice(0, 120),
    en: {
      title: enTitle.slice(0, 240),
      subtitle: String(raw.en?.subtitle || '').trim().slice(0, 400),
      summary: String(raw.en?.summary || '').trim().slice(0, 1200),
      content: String(raw.en?.content || ''),
      seoTitle: String(raw.en?.seoTitle || '').trim().slice(0, 200),
      seoDescription: String(raw.en?.seoDescription || '').trim().slice(0, 400),
      ogImage: isSafeUrl(String(raw.en?.ogImage || '').trim()) ? String(raw.en?.ogImage || '').trim() : '',
    },
    fa: {
      title: faTitle.slice(0, 240),
      subtitle: String(raw.fa?.subtitle || '').trim().slice(0, 400),
      summary: String(raw.fa?.summary || '').trim().slice(0, 1200),
      content: String(raw.fa?.content || ''),
      seoTitle: String(raw.fa?.seoTitle || '').trim().slice(0, 200),
      seoDescription: String(raw.fa?.seoDescription || '').trim().slice(0, 400),
      ogImage: isSafeUrl(String(raw.fa?.ogImage || '').trim()) ? String(raw.fa?.ogImage || '').trim() : '',
    },
    theme: raw.theme && typeof raw.theme === 'object' ? raw.theme : undefined,
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };

  return { article: clean };
}

export function importArticlesFromFile(
  inputPath,
  {
    articlesDir = DEFAULT_ARTICLES_DIR,
    publicDir = path.join(ROOT_DIR, 'public'),
    replace = false,
    skipSeo = false,
    dryRun = false,
  } = {}
) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  const rawText = fs.readFileSync(inputPath, 'utf8');
  const parsed = JSON.parse(rawText);

  let items = [];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.articles)) {
    items = parsed.articles;
  } else if (parsed && typeof parsed === 'object') {
    items = [parsed];
  } else {
    throw new Error('JSON file must be an article object, an array, or an exported nashr-articles.json bundle.');
  }

  const valid = [];
  const errors = [];
  items.forEach((item, idx) => {
    const res = validateArticle(item, idx);
    if (res.error) errors.push(res.error);
    else valid.push(res.article);
  });

  if (valid.length === 0) {
    throw new Error(`No valid articles found.\n${errors.join('\n')}`);
  }

  const writtenSlugs = new Set();
  const resolvedDir = path.resolve(articlesDir);
  if (!dryRun) {
    fs.mkdirSync(articlesDir, { recursive: true });
  }

  for (const article of valid) {
    const filePath = path.join(articlesDir, `${article.slug}.json`);
    const resolvedTarget = path.resolve(filePath);
    if (!resolvedTarget.startsWith(resolvedDir + path.sep)) {
      errors.push(`Rejected unsafe target path for slug: ${article.slug}`);
      continue;
    }
    if (!dryRun) {
      fs.writeFileSync(resolvedTarget, JSON.stringify(article, null, 2) + '\n', 'utf8');
    }
    writtenSlugs.add(article.slug);
  }

  let removedCount = 0;
  if (replace && !dryRun && fs.existsSync(articlesDir)) {
    for (const file of fs.readdirSync(articlesDir)) {
      if (!file.endsWith('.json')) continue;
      const slug = file.replace(/\.json$/, '');
      if (!writtenSlugs.has(slug)) {
        fs.unlinkSync(path.join(articlesDir, file));
        removedCount += 1;
      }
    }
  }

  const seo = skipSeo || dryRun ? null : generateSeoFiles({ articlesDir, publicDir });
  return { written: writtenSlugs.size, removed: removedCount, errors, seo, dryRun };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const replace = args.includes('--replace');
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));
  if (!fileArg) {
    console.error('Usage: npm run articles:import -- <path-to-exported-json> [--replace] [--dry-run]');
    process.exit(1);
  }
  try {
    const result = importArticlesFromFile(path.resolve(process.cwd(), fileArg), { replace, dryRun });
    const seoNote = result.seo
      ? `. Updated sitemap.xml (${result.seo.publishedCount} published) & robots.txt.`
      : ' (dry-run, no files modified).';
    console.log(
      `[import] ${result.dryRun ? 'Validated' : 'Wrote'} ${result.written} article file(s) ${result.dryRun ? 'for' : 'to'} src/content/articles/` +
        (result.removed ? `, removed ${result.removed} stale file(s)` : '') +
        seoNote
    );
    if (result.errors.length > 0) {
      console.warn('[import] Skipped invalid entries:\n' + result.errors.map((e) => `  - ${e}`).join('\n'));
    }
  } catch (err) {
    console.error('[import] Failed:', err.message);
    process.exit(1);
  }
}
