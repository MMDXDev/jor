import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_TARGET = path.join(ROOT_DIR, 'src', 'content', 'site-images.json');

const IMAGE_SLOT_IDS = [
  'home_hero',
  'home_intro',
  'about_profile',
  'articles_banner',
  'featured_fallback',
  'home_banner',
  'site_logo',
  'site_favicon',
  'seo_og_default',
];

const DANGEROUS_SVG_RE =
  /<\s*(script|iframe|object|embed|foreignObject|link|meta|base)\b|on[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i;

export function isSafeImageUrl(url) {
  if (!url) return true;
  const trimmed = String(url).trim();
  if (!trimmed) return true;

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

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('..');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function importImagesConfigFromFile(
  inputPath,
  { targetPath = DEFAULT_TARGET } = {}
) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Base config not found: ${targetPath}`);
  }

  const base = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const incoming = JSON.parse(fs.readFileSync(inputPath, 'utf8'));

  if (!incoming || typeof incoming !== 'object' || !incoming.slots || typeof incoming.slots !== 'object') {
    throw new Error('Invalid site-images.json: missing top-level "slots" object.');
  }

  const errors = [];
  const nextSlots = { ...base.slots };

  for (const id of IMAGE_SLOT_IDS) {
    if (!(id in incoming.slots)) continue;
    const rawSlot = incoming.slots[id];
    if (!rawSlot || typeof rawSlot !== 'object') {
      errors.push(`Slot "${id}" must be an object.`);
      continue;
    }
    const url = typeof rawSlot.url === 'string' ? rawSlot.url.trim() : '';
    if (!isSafeImageUrl(url)) {
      errors.push(`Slot "${id}" contains an unsafe or invalid URL.`);
      continue;
    }
    nextSlots[id] = {
      ...base.slots[id],
      url,
      fileName: typeof rawSlot.fileName === 'string' ? rawSlot.fileName.trim().slice(0, 240) : '',
      altEn:
        typeof rawSlot.altEn === 'string'
          ? rawSlot.altEn.trim().slice(0, 240)
          : base.slots[id]?.altEn || '',
      altFa:
        typeof rawSlot.altFa === 'string'
          ? rawSlot.altFa.trim().slice(0, 240)
          : base.slots[id]?.altFa || '',
    };
  }

  const nextCategories = {};
  if (incoming.categories && typeof incoming.categories === 'object') {
    for (const [rawKey, rawVal] of Object.entries(incoming.categories)) {
      const key = String(rawKey).trim().slice(0, 80);
      if (!key || !rawVal || typeof rawVal !== 'object') continue;
      const url = typeof rawVal.url === 'string' ? rawVal.url.trim() : '';
      if (!isSafeImageUrl(url)) {
        errors.push(`Category "${key}" contains an unsafe or invalid URL.`);
        continue;
      }
      nextCategories[key] = {
        url,
        fileName: typeof rawVal.fileName === 'string' ? rawVal.fileName.trim().slice(0, 240) : '',
        altEn: typeof rawVal.altEn === 'string' ? rawVal.altEn.trim().slice(0, 240) : '',
        altFa: typeof rawVal.altFa === 'string' ? rawVal.altFa.trim().slice(0, 240) : '',
      };
    }
  }

  if (errors.length > 0) {
    throw new Error(`Validation failed:\n  - ${errors.join('\n  - ')}`);
  }

  const output = {
    version: 1,
    updatedAt: new Date().toISOString(),
    slots: nextSlots,
    categories: nextCategories,
  };

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

  return {
    targetPath,
    slotCount: IMAGE_SLOT_IDS.length,
    assignedSlots: IMAGE_SLOT_IDS.filter((id) => Boolean(output.slots[id]?.url)).length,
    categoryCount: Object.keys(output.categories).length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const fileArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!fileArg) {
    console.error('Usage: npm run images:import -- <path-to-site-images.json>');
    process.exit(1);
  }
  try {
    const res = importImagesConfigFromFile(path.resolve(process.cwd(), fileArg));
    console.log(
      `[images:import] Updated ${res.targetPath} (${res.assignedSlots}/${res.slotCount} active slots, ${res.categoryCount} category image(s)).`
    );
  } catch (err) {
    console.error('[images:import] Failed:', err.message);
    process.exit(1);
  }
}
