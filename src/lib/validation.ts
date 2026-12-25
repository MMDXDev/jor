import DOMPurify from 'dompurify';
import { z } from 'zod';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const SLUG_REGEX = /^[a-z0-9-]+$/;
export const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const colorTokenSchema = z
  .string()
  .max(64)
  .refine(
    (val) =>
      val === '' ||
      /^#[0-9a-fA-F]{3,8}$/.test(val) ||
      /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$/.test(val) ||
      /^hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(\s*,\s*(0|1|0?\.\d+))?\s*\)$/.test(val),
    'Must be a valid hex, rgb(), or hsl() color'
  );

export function isSafeCssGradient(val?: string): boolean {
  if (!val || val === 'none') return true;
  if (val.length > 400) return false;
  if (/url\s*\(|expression\s*\(|javascript:|;|}/i.test(val)) return false;
  return /^(linear-gradient|radial-gradient)\([a-zA-Z0-9#%.,\s()-]+\)$/.test(val.trim());
}

export function isSafeUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url?: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:image/')) {
    const lower = trimmed.toLowerCase();
    if (
      lower.startsWith('data:image/svg+xml') &&
      /(<script|<iframe|<object|<embed|<foreignobject|on[a-z]+\s*=|javascript:|vbscript:|data:text\/html)/i.test(
        (() => {
          try {
            const commaIdx = trimmed.indexOf(',');
            if (commaIdx === -1) return '';
            const meta = lower.slice(0, commaIdx);
            const payload = trimmed.slice(commaIdx + 1);
            if (meta.includes(';base64')) {
              return typeof atob === 'function' ? atob(payload) : Buffer.from(payload, 'base64').toString('utf8');
            }
            return decodeURIComponent(payload);
          } catch {
            return trimmed;
          }
        })()
      )
    ) {
      return false;
    }
    return /^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)(;|,)/i.test(trimmed);
  }
  return isSafeUrl(trimmed);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

export function generateId(prefix = 'item'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const localizedArticleSchema = z.object({
  title: z.string().max(240),
  subtitle: z.string().max(400),
  summary: z.string().max(1200),
  content: z.string().max(200000),
  seoTitle: z.string().max(200).optional(),
  seoDescription: z.string().max(400).optional(),
  ogImage: z.string().max(3 * 1024 * 1024).refine((v) => !v || isSafeImageUrl(v), 'Unsafe image URL').optional(),
});

export const themeConfigSchema = z.object({
  appearance: z.enum(['light', 'dark']),
  primaryColor: colorTokenSchema,
  secondaryColor: colorTokenSchema,
  accentColor: colorTokenSchema,
  backgroundColor: colorTokenSchema,
  textColor: colorTokenSchema,
  cardColor: colorTokenSchema,
  borderColor: colorTokenSchema,
  buttonColor: colorTokenSchema,
  headingColor: colorTokenSchema,
  linkColor: colorTokenSchema,
  gradient: z
    .string()
    .max(400)
    .refine((v) => isSafeCssGradient(v), 'Invalid gradient syntax')
    .optional(),
});

export const contactMessageSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().regex(EMAIL_REGEX, 'Please enter a valid email address').max(200),
  subject: z.string().trim().min(1, 'Subject is required').max(200),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(5000),
});

export function sanitizeArticleHtml(dirtyHtml: string): string {
  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: [
      'h1',
      'h2',
      'h3',
      'h4',
      'p',
      'br',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'ul',
      'ol',
      'li',
      'blockquote',
      'a',
      'code',
      'pre',
      'hr',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'figure',
      'figcaption',
      'img',
      'div',
      'span',
      'iframe',
      'sup',
      'sub',
    ],
    ALLOWED_ATTR: [
      'href',
      'target',
      'rel',
      'src',
      'alt',
      'title',
      'width',
      'height',
      'class',
      'style',
      'loading',
      'allowfullscreen',
      'allow',
      'frameborder',
      'referrerpolicy',
    ],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'object', 'embed', 'form', 'input'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });

  // Ensure external links open safely and iframes only point to trusted embed hosts
  const doc = new DOMParser().parseFromString(clean, 'text/html');
  doc.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href') || '';
    if (!isSafeUrl(href)) {
      anchor.removeAttribute('href');
    } else if (href.startsWith('http')) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });
  doc.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!isSafeImageUrl(src)) {
      img.remove();
    } else {
      img.setAttribute('referrerpolicy', 'no-referrer');
      img.setAttribute('loading', 'lazy');
    }
  });
  doc.querySelectorAll('iframe').forEach((frame) => {
    const src = frame.getAttribute('src') || '';
    try {
      const parsed = new URL(src);
      const allowedHosts = ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'www.aparat.com'];
      if (!allowedHosts.includes(parsed.hostname)) {
        frame.remove();
      }
    } catch {
      frame.remove();
    }
  });
  return doc.body.innerHTML;
}

export function getContrastingTextColor(bgHex: string): string {
  const clean = bgHex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#121210' : '#ffffff';
}

export function estimateReadingTime(htmlEn: string, htmlFa: string): number {
  const strip = (s: string) => s.replace(/<[^>]+>/g, ' ').trim();
  const enWords = strip(htmlEn).split(/\s+/).filter(Boolean).length;
  const faWords = strip(htmlFa).split(/\s+/).filter(Boolean).length;
  const maxWords = Math.max(enWords, faWords);
  return Math.max(1, Math.min(240, Math.ceil(maxWords / 200)));
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export const articleRecordSchema = z.object({
  id: z.string().trim().min(1).max(120).regex(ID_REGEX, 'ID must contain only letters, digits, hyphens, or underscores'),
  slug: z.string().trim().min(1).max(150).regex(SLUG_REGEX, 'Slug must contain only lowercase letters, digits, and hyphens'),
  status: z.enum(['draft', 'published', 'scheduled']),
  featured: z.boolean().optional().default(false),
  category: z.string().trim().min(1).max(80).optional().default('General'),
  categoryFa: z.string().max(80).optional().default(''),
  tags: z.array(z.string().max(60)).max(20).optional().default([]),
  coverImage: z.string().max(3 * 1024 * 1024).refine((v) => !v || isSafeImageUrl(v), 'Unsafe cover image URL').optional().default(''),
  additionalImages: z.array(z.string().max(3 * 1024 * 1024).refine((v) => !v || isSafeImageUrl(v), 'Unsafe image URL')).max(20).optional().default([]),
  references: z.array(z.string().max(1000)).max(100).optional().default([]),
  readingTime: z.number().int().min(1).max(240).optional().default(5),
  viewCount: z.number().int().min(0).max(100000000).optional().default(0),
  publishDate: z.string().max(40).optional().default(''),
  scheduledFor: z.string().max(40).optional().default(''),
  authorId: z.string().max(120).optional().default('local-author'),
  authorName: z.string().max(120).optional().default(''),
  authorNameFa: z.string().max(120).optional().default(''),
  en: localizedArticleSchema,
  fa: localizedArticleSchema,
  theme: themeConfigSchema.optional(),
  createdAt: z.union([z.string(), z.number(), z.null()]).optional(),
  updatedAt: z.union([z.string(), z.number(), z.null()]).optional(),
});

export const articleBundleSchema = z.object({
  version: z.number().optional(),
  exportedAt: z.string().optional(),
  siteName: z.string().optional(),
  articles: z.array(z.unknown()),
});

export interface ImportValidationResult<T> {
  valid: T[];
  errors: string[];
}

export function validateAndNormalizeImportedArticles(
  raw: unknown,
  fallbackTheme: z.infer<typeof themeConfigSchema>,
  fallbackAuthorEn = 'Mohammad Pahlvani',
  fallbackAuthorFa = 'محمد پهلوانی'
): ImportValidationResult<Omit<z.infer<typeof articleRecordSchema>, 'theme'> & { theme: z.infer<typeof themeConfigSchema> }> {
  const valid: Array<Omit<z.infer<typeof articleRecordSchema>, 'theme'> & { theme: z.infer<typeof themeConfigSchema> }> = [];
  const errors: string[] = [];

  let candidates: unknown[] = [];
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (raw && typeof raw === 'object' && 'articles' in raw && Array.isArray((raw as { articles?: unknown }).articles)) {
    const bundleParsed = articleBundleSchema.safeParse(raw);
    if (!bundleParsed.success) {
      return { valid: [], errors: ['Invalid article bundle structure.'] };
    }
    candidates = bundleParsed.data.articles;
  } else if (raw && typeof raw === 'object') {
    candidates = [raw];
  } else {
    return { valid: [], errors: ['JSON root must be an article object, an array of articles, or an exported bundle.'] };
  }

  if (candidates.length === 0) {
    return { valid: [], errors: ['No articles found in the imported JSON file.'] };
  }

  candidates.forEach((entry, index) => {
    const label = `Item #${index + 1}`;
    if (!entry || typeof entry !== 'object') {
      errors.push(`${label}: Expected a JSON object.`);
      return;
    }
    const obj = entry as Record<string, unknown>;
    const rawEn = (obj.en && typeof obj.en === 'object' ? obj.en : {}) as Record<string, unknown>;
    const rawFa = (obj.fa && typeof obj.fa === 'object' ? obj.fa : {}) as Record<string, unknown>;

    const enTitle = String(rawEn.title || '').trim();
    const faTitle = String(rawFa.title || '').trim();
    if (!enTitle && !faTitle) {
      errors.push(`${label}: Missing both English and Persian title.`);
      return;
    }

    const rawId = String(obj.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const id = rawId || generateId('art');
    const rawSlugSource = String(obj.slug || enTitle || id).toLowerCase().trim();
    const slug = slugify(rawSlugSource) || slugify(id);
    if (!SLUG_REGEX.test(slug)) {
      errors.push(`${label} (“${enTitle || faTitle}”): Could not generate a valid URL slug.`);
      return;
    }

    const rawCover = String(obj.coverImage || '').trim();
    const safeCover = isSafeImageUrl(rawCover) ? rawCover : '';

    const normalized = {
      id,
      slug,
      status: obj.status === 'published' || obj.status === 'scheduled' ? obj.status : 'draft',
      featured: Boolean(obj.featured),
      category: String(obj.category || 'Research').trim().slice(0, 80) || 'Research',
      categoryFa: String(obj.categoryFa || '').trim().slice(0, 80),
      tags: Array.isArray(obj.tags)
        ? obj.tags.map((t) => String(t).trim().slice(0, 60)).filter(Boolean).slice(0, 20)
        : [],
      coverImage: safeCover,
      additionalImages: Array.isArray(obj.additionalImages)
        ? obj.additionalImages
            .map((u) => String(u).trim())
            .filter((u) => u && isSafeImageUrl(u))
            .slice(0, 20)
        : [],
      references: Array.isArray(obj.references)
        ? obj.references.map((r) => String(r).trim().slice(0, 1000)).filter(Boolean).slice(0, 100)
        : [],
      readingTime:
        typeof obj.readingTime === 'number' && Number.isFinite(obj.readingTime) && obj.readingTime >= 1
          ? Math.min(240, Math.round(obj.readingTime))
          : estimateReadingTime(String(rawEn.content || ''), String(rawFa.content || '')),
      viewCount:
        typeof obj.viewCount === 'number' && Number.isFinite(obj.viewCount) && obj.viewCount >= 0
          ? Math.min(100000000, Math.round(obj.viewCount))
          : 0,
      publishDate: String(obj.publishDate || new Date().toISOString().slice(0, 10)).slice(0, 40),
      scheduledFor: String(obj.scheduledFor || '').slice(0, 40),
      authorId: String(obj.authorId || 'local-author').slice(0, 120),
      authorName: String(obj.authorName || fallbackAuthorEn).trim().slice(0, 120),
      authorNameFa: String(obj.authorNameFa || fallbackAuthorFa).trim().slice(0, 120),
      en: {
        title: enTitle.slice(0, 240),
        subtitle: String(rawEn.subtitle || '').trim().slice(0, 400),
        summary: String(rawEn.summary || '').trim().slice(0, 1200),
        content: sanitizeArticleHtml(String(rawEn.content || '')),
        seoTitle: String(rawEn.seoTitle || '').trim().slice(0, 200),
        seoDescription: String(rawEn.seoDescription || '').trim().slice(0, 400),
        ogImage: isSafeImageUrl(String(rawEn.ogImage || '').trim()) ? String(rawEn.ogImage || '').trim() : '',
      },
      fa: {
        title: faTitle.slice(0, 240),
        subtitle: String(rawFa.subtitle || '').trim().slice(0, 400),
        summary: String(rawFa.summary || '').trim().slice(0, 1200),
        content: sanitizeArticleHtml(String(rawFa.content || '')),
        seoTitle: String(rawFa.seoTitle || '').trim().slice(0, 200),
        seoDescription: String(rawFa.seoDescription || '').trim().slice(0, 400),
        ogImage: isSafeImageUrl(String(rawFa.ogImage || '').trim()) ? String(rawFa.ogImage || '').trim() : '',
      },
      theme: obj.theme && typeof obj.theme === 'object' ? { ...fallbackTheme, ...(obj.theme as Record<string, unknown>) } : { ...fallbackTheme },
      createdAt: typeof obj.createdAt === 'string' || typeof obj.createdAt === 'number' ? obj.createdAt : undefined,
      updatedAt: typeof obj.updatedAt === 'string' || typeof obj.updatedAt === 'number' ? obj.updatedAt : undefined,
    };

    const parsed = articleRecordSchema.safeParse(normalized);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      errors.push(`${label} (“${enTitle || faTitle}”): ${firstIssue ? `${firstIssue.path.join('.')}: ${firstIssue.message}` : 'Validation failed.'}`);
      return;
    }

    valid.push({
      ...parsed.data,
      theme: parsed.data.theme || { ...fallbackTheme },
    });
  });

  return { valid, errors };
}

export const IMAGE_SLOT_IDS = [
  'home_hero',
  'home_intro',
  'about_profile',
  'articles_banner',
  'featured_fallback',
  'home_banner',
  'site_logo',
  'site_favicon',
  'seo_og_default',
] as const;

export const safeImageUrlSchema = z
  .string()
  .max(3 * 1024 * 1024)
  .refine((val) => isSafeImageUrl(val), 'Invalid or unsafe image URL');

export const siteImageSlotSchema = z.object({
  id: z.enum(IMAGE_SLOT_IDS),
  labelEn: z.string().max(120),
  labelFa: z.string().max(120),
  descriptionEn: z.string().max(400).optional(),
  descriptionFa: z.string().max(400).optional(),
  section: z.string().max(80),
  url: safeImageUrlSchema,
  fileName: z.string().max(240).optional(),
  altEn: z.string().max(240).optional(),
  altFa: z.string().max(240).optional(),
});

export const categoryImageEntrySchema = z.object({
  url: safeImageUrlSchema,
  fileName: z.string().max(240).optional(),
  altEn: z.string().max(240).optional(),
  altFa: z.string().max(240).optional(),
});

export const siteImagesConfigSchema = z.object({
  version: z.number().int().min(1).optional().default(1),
  updatedAt: z.string().max(80).optional(),
  slots: z.record(z.string(), siteImageSlotSchema),
  categories: z.record(z.string(), categoryImageEntrySchema).optional().default({}),
});

export function validateSiteImagesConfig(
  raw: unknown,
  baseConfig: import('../types').SiteImagesConfig
): { config: import('../types').SiteImagesConfig | null; errors: string[] } {
  if (!raw || typeof raw !== 'object') {
    return { config: null, errors: ['JSON root must be an object.'] };
  }
  const obj = raw as Record<string, unknown>;
  const rawSlots = obj.slots && typeof obj.slots === 'object' ? (obj.slots as Record<string, unknown>) : null;
  if (!rawSlots) {
    return { config: null, errors: ['Missing "slots" object in site-images JSON.'] };
  }

  const errors: string[] = [];
  const nextSlots = { ...baseConfig.slots };

  for (const id of IMAGE_SLOT_IDS) {
    const incoming = rawSlots[id];
    if (incoming === undefined) continue;
    if (!incoming || typeof incoming !== 'object') {
      errors.push(`Slot "${id}" must be an object.`);
      continue;
    }
    const inc = incoming as Record<string, unknown>;
    const rawUrl = typeof inc.url === 'string' ? inc.url.trim() : '';
    if (!isSafeImageUrl(rawUrl)) {
      errors.push(`Slot "${id}" has an unsafe or invalid image URL.`);
      continue;
    }
    nextSlots[id] = {
      ...baseConfig.slots[id],
      url: rawUrl,
      fileName: typeof inc.fileName === 'string' ? inc.fileName.trim().slice(0, 240) : '',
      altEn: typeof inc.altEn === 'string' ? inc.altEn.trim().slice(0, 240) : baseConfig.slots[id].altEn || '',
      altFa: typeof inc.altFa === 'string' ? inc.altFa.trim().slice(0, 240) : baseConfig.slots[id].altFa || '',
    };
  }

  const nextCategories: Record<string, import('../types').CategoryImageEntry> = {};
  if (obj.categories && typeof obj.categories === 'object') {
    for (const [catName, entry] of Object.entries(obj.categories as Record<string, unknown>)) {
      const cleanName = catName.trim().slice(0, 80);
      if (!cleanName || !entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const url = typeof e.url === 'string' ? e.url.trim() : '';
      if (!isSafeImageUrl(url)) {
        errors.push(`Category "${cleanName}" has an unsafe or invalid image URL.`);
        continue;
      }
      nextCategories[cleanName] = {
        url,
        fileName: typeof e.fileName === 'string' ? e.fileName.trim().slice(0, 240) : '',
        altEn: typeof e.altEn === 'string' ? e.altEn.trim().slice(0, 240) : '',
        altFa: typeof e.altFa === 'string' ? e.altFa.trim().slice(0, 240) : '',
      };
    }
  }

  if (errors.length > 0) {
    return { config: null, errors };
  }

  return {
    config: {
      version: 1,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
      slots: nextSlots,
      categories: nextCategories,
    },
    errors: [],
  };
}

export const socialLinkSchema = z.object({
  platform: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(120),
  url: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine((u) => isSafeUrl(u), 'Social link URL must be https://, http://, mailto:, or a relative path'),
});

export const navMenuItemSchema = z.object({
  labelEn: z.string().trim().min(1).max(80),
  labelFa: z.string().trim().min(1).max(80),
  path: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((p) => p.startsWith('/') && !p.startsWith('//'), 'Navigation path must start with "/"'),
});

export const siteSettingsRecordSchema = z.object({
  id: z.literal('site').optional().default('site'),
  siteNameEn: z.string().trim().min(1, 'Site name (EN) is required').max(160),
  siteNameFa: z.string().trim().min(1, 'Site name (FA) is required').max(160),
  taglineEn: z.string().max(300).optional(),
  taglineFa: z.string().max(300).optional(),
  logoUrl: safeImageUrlSchema.optional(),
  faviconUrl: safeImageUrlSchema.optional(),
  defaultLanguage: z.enum(['en', 'fa']),
  defaultAppearance: z.enum(['light', 'dark']),
  defaultTheme: themeConfigSchema,
  heroTitleEn: z.string().max(400).optional(),
  heroTitleFa: z.string().max(400).optional(),
  heroSubtitleEn: z.string().max(1200).optional(),
  heroSubtitleFa: z.string().max(1200).optional(),
  heroImage: safeImageUrlSchema.optional(),
  authorNameEn: z.string().max(160).optional(),
  authorNameFa: z.string().max(160).optional(),
  authorRoleEn: z.string().max(240).optional(),
  authorRoleFa: z.string().max(240).optional(),
  aboutTitleEn: z.string().max(240).optional(),
  aboutTitleFa: z.string().max(240).optional(),
  aboutBioEn: z.string().max(20000).optional(),
  aboutBioFa: z.string().max(20000).optional(),
  aboutImage: safeImageUrlSchema.optional(),
  researchInterestsEn: z.string().max(1200).optional(),
  researchInterestsFa: z.string().max(1200).optional(),
  contactEmail: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === '' || EMAIL_REGEX.test(v), 'Invalid contact email')
    .optional(),
  contactLocationEn: z.string().max(200).optional(),
  contactLocationFa: z.string().max(200).optional(),
  socialLinks: z.array(socialLinkSchema).max(15).optional(),
  navItems: z.array(navMenuItemSchema).max(12).optional(),
  footerTextEn: z.string().max(400).optional(),
  footerTextFa: z.string().max(400).optional(),
  updatedAt: z.union([z.string(), z.number(), z.null()]).optional(),
});

export function validateSiteSettings(
  raw: unknown,
  baseSettings: import('../types').SiteSettingsRecord
): { settings: import('../types').SiteSettingsRecord | null; errors: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { settings: null, errors: ['Settings JSON root must be an object.'] };
  }
  const incoming = raw as Record<string, unknown>;
  // Merge over existing settings so partial compatible exports never drop existing fields
  const merged = {
    ...baseSettings,
    ...incoming,
    id: 'site',
    defaultTheme:
      incoming.defaultTheme && typeof incoming.defaultTheme === 'object'
        ? { ...baseSettings.defaultTheme, ...(incoming.defaultTheme as Record<string, unknown>) }
        : baseSettings.defaultTheme,
  };

  const parsed = siteSettingsRecordSchema.safeParse(merged);
  if (!parsed.success) {
    return {
      settings: null,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`),
    };
  }

  return {
    settings: {
      ...parsed.data,
      id: 'site',
      updatedAt: typeof incoming.updatedAt === 'string' ? incoming.updatedAt : new Date().toISOString(),
    },
    errors: [],
  };
}

export interface FullBackupPayload {
  version: number;
  type: 'nashr-full-backup';
  exportedAt: string;
  siteSettings?: import('../types').SiteSettingsRecord;
  siteImages?: import('../types').SiteImagesConfig;
  articles?: Array<
    Omit<z.infer<typeof articleRecordSchema>, 'theme'> & {
      theme: z.infer<typeof themeConfigSchema>;
    }
  >;
  media?: import('../types').MediaItemRecord[];
}

export function validateFullBackup(
  raw: unknown,
  baseSettings: import('../types').SiteSettingsRecord,
  baseImages: import('../types').SiteImagesConfig,
  fallbackAuthorEn = 'Mohammad Pahlvani',
  fallbackAuthorFa = 'محمد پهلوانی'
): { payload: FullBackupPayload | null; errors: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { payload: null, errors: ['Backup JSON root must be an object.'] };
  }
  const obj = raw as Record<string, unknown>;
  const errors: string[] = [];

  const hasKnownSection =
    'siteSettings' in obj || 'siteImages' in obj || 'articles' in obj || 'media' in obj;
  if (!hasKnownSection) {
    return {
      payload: null,
      errors: ['Backup JSON must contain at least one of: siteSettings, siteImages, articles, or media.'],
    };
  }

  let validSettings: import('../types').SiteSettingsRecord | undefined;
  if (obj.siteSettings !== undefined) {
    const res = validateSiteSettings(obj.siteSettings, baseSettings);
    if (!res.settings) {
      errors.push(...res.errors.map((e) => `siteSettings.${e}`));
    } else {
      validSettings = res.settings;
    }
  }

  let validImages: import('../types').SiteImagesConfig | undefined;
  if (obj.siteImages !== undefined) {
    const res = validateSiteImagesConfig(obj.siteImages, baseImages);
    if (!res.config) {
      errors.push(...res.errors.map((e) => `siteImages: ${e}`));
    } else {
      validImages = res.config;
    }
  }

  let validArticles: FullBackupPayload['articles'];
  if (obj.articles !== undefined) {
    if (!Array.isArray(obj.articles)) {
      errors.push('articles must be an array.');
    } else if (obj.articles.length > 0) {
      const res = validateAndNormalizeImportedArticles(
        obj.articles,
        validSettings?.defaultTheme || baseSettings.defaultTheme,
        validSettings?.authorNameEn || fallbackAuthorEn,
        validSettings?.authorNameFa || fallbackAuthorFa
      );
      if (res.errors.length > 0) {
        errors.push(...res.errors.map((e) => `articles: ${e}`));
      } else {
        validArticles = res.valid;
      }
    } else {
      validArticles = [];
    }
  }

  let validMedia: import('../types').MediaItemRecord[] | undefined;
  if (obj.media !== undefined) {
    if (!Array.isArray(obj.media)) {
      errors.push('media must be an array.');
    } else {
      const list: import('../types').MediaItemRecord[] = [];
      obj.media.forEach((m, idx) => {
        if (!m || typeof m !== 'object') {
          errors.push(`media[${idx}]: expected object.`);
          return;
        }
        const rec = m as Record<string, unknown>;
        const id = String(rec.id || '').trim();
        const name = String(rec.name || '').trim();
        const url = String(rec.url || '').trim();
        if (!id || !ID_REGEX.test(id) || !name || !url || !isSafeImageUrl(url)) {
          errors.push(`media[${idx}]: invalid id, name, or unsafe image URL.`);
          return;
        }
        list.push({
          id,
          name: name.slice(0, 180),
          url,
          storagePath: typeof rec.storagePath === 'string' ? rec.storagePath.slice(0, 240) : undefined,
          folder: typeof rec.folder === 'string' && rec.folder.trim() ? rec.folder.trim().slice(0, 60) : 'General',
          alt: typeof rec.alt === 'string' ? rec.alt.slice(0, 240) : '',
          contentType: typeof rec.contentType === 'string' ? rec.contentType.slice(0, 80) : undefined,
          sizeBytes: typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes) ? rec.sizeBytes : undefined,
          uploadedBy: typeof rec.uploadedBy === 'string' ? rec.uploadedBy.slice(0, 120) : 'local-author',
          createdAt: typeof rec.createdAt === 'string' || typeof rec.createdAt === 'number' ? rec.createdAt : null,
        });
      });
      validMedia = list;
    }
  }

  if (errors.length > 0) {
    return { payload: null, errors };
  }

  return {
    payload: {
      version: 1,
      type: 'nashr-full-backup',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      siteSettings: validSettings,
      siteImages: validImages,
      articles: validArticles,
      media: validMedia,
    },
    errors: [],
  };
}
