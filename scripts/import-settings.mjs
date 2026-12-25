import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isSafeImageUrl } from './import-images-config.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_TARGET = path.join(ROOT_DIR, 'src', 'content', 'site-settings.json');

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const COLOR_RE =
  /^$|^#[0-9a-fA-F]{3,8}$|^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$|^hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(\s*,\s*(0|1|0?\.\d+))?\s*\)$/;

function isSafeLinkUrl(url) {
  if (!url) return false;
  const trimmed = String(url).trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//') && !trimmed.includes('..');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function isSafeGradient(val) {
  if (!val || val === 'none') return true;
  if (typeof val !== 'string' || val.length > 400) return false;
  if (/url\s*\(|expression\s*\(|javascript:|;|}/i.test(val)) return false;
  return /^(linear-gradient|radial-gradient)\([a-zA-Z0-9#%.,\s()-]+\)$/.test(val.trim());
}

export function validateSettingsObject(incoming, base) {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    return { settings: null, errors: ['Settings JSON root must be an object.'] };
  }

  const errors = [];
  const merged = {
    ...base,
    ...incoming,
    id: 'site',
    defaultTheme:
      incoming.defaultTheme && typeof incoming.defaultTheme === 'object'
        ? { ...(base.defaultTheme || {}), ...incoming.defaultTheme }
        : base.defaultTheme,
  };

  if (typeof merged.siteNameEn !== 'string' || !merged.siteNameEn.trim()) {
    errors.push('siteNameEn must be a non-empty string.');
  }
  if (typeof merged.siteNameFa !== 'string' || !merged.siteNameFa.trim()) {
    errors.push('siteNameFa must be a non-empty string.');
  }
  if (merged.defaultLanguage !== 'en' && merged.defaultLanguage !== 'fa') {
    errors.push('defaultLanguage must be "en" or "fa".');
  }
  if (merged.defaultAppearance !== 'light' && merged.defaultAppearance !== 'dark') {
    errors.push('defaultAppearance must be "light" or "dark".');
  }
  if (merged.contactEmail && (typeof merged.contactEmail !== 'string' || !EMAIL_RE.test(merged.contactEmail.trim()))) {
    errors.push('contactEmail is not a valid email address.');
  }

  for (const imgKey of ['logoUrl', 'faviconUrl', 'heroImage', 'aboutImage']) {
    if (merged[imgKey] !== undefined && !isSafeImageUrl(String(merged[imgKey]))) {
      errors.push(`${imgKey} contains an unsafe or invalid image URL.`);
    }
  }

  if (merged.defaultTheme && typeof merged.defaultTheme === 'object') {
    const t = merged.defaultTheme;
    if (t.appearance !== 'light' && t.appearance !== 'dark') {
      errors.push('defaultTheme.appearance must be "light" or "dark".');
    }
    for (const key of [
      'primaryColor',
      'secondaryColor',
      'accentColor',
      'backgroundColor',
      'textColor',
      'cardColor',
      'borderColor',
      'buttonColor',
      'headingColor',
      'linkColor',
    ]) {
      if (t[key] !== undefined && (typeof t[key] !== 'string' || !COLOR_RE.test(t[key].trim()))) {
        errors.push(`defaultTheme.${key} is not a valid color token.`);
      }
    }
    if (!isSafeGradient(t.gradient)) {
      errors.push('defaultTheme.gradient contains invalid syntax.');
    }
  } else {
    errors.push('defaultTheme must be an object.');
  }

  if (merged.navItems !== undefined) {
    if (!Array.isArray(merged.navItems)) {
      errors.push('navItems must be an array.');
    } else {
      merged.navItems.forEach((item, idx) => {
        if (!item || typeof item !== 'object') {
          errors.push(`navItems[${idx}] must be an object.`);
          return;
        }
        if (typeof item.labelEn !== 'string' || !item.labelEn.trim()) {
          errors.push(`navItems[${idx}].labelEn is required.`);
        }
        if (typeof item.labelFa !== 'string' || !item.labelFa.trim()) {
          errors.push(`navItems[${idx}].labelFa is required.`);
        }
        if (typeof item.path !== 'string' || !item.path.startsWith('/') || item.path.startsWith('//')) {
          errors.push(`navItems[${idx}].path must start with "/".`);
        }
      });
    }
  }

  if (merged.socialLinks !== undefined) {
    if (!Array.isArray(merged.socialLinks)) {
      errors.push('socialLinks must be an array.');
    } else {
      merged.socialLinks.forEach((link, idx) => {
        if (!link || typeof link !== 'object') {
          errors.push(`socialLinks[${idx}] must be an object.`);
          return;
        }
        if (typeof link.platform !== 'string' || !link.platform.trim()) {
          errors.push(`socialLinks[${idx}].platform is required.`);
        }
        if (typeof link.label !== 'string' || !link.label.trim()) {
          errors.push(`socialLinks[${idx}].label is required.`);
        }
        if (!isSafeLinkUrl(link.url)) {
          errors.push(`socialLinks[${idx}].url is unsafe or invalid.`);
        }
      });
    }
  }

  if (errors.length > 0) {
    return { settings: null, errors };
  }

  merged.updatedAt =
    typeof incoming.updatedAt === 'string' && incoming.updatedAt.trim()
      ? incoming.updatedAt
      : new Date().toISOString();

  return { settings: merged, errors: [] };
}

export function importSettingsFromFile(
  inputPath,
  { targetPath = DEFAULT_TARGET, dryRun = false } = {}
) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Base settings file not found: ${targetPath}`);
  }

  const base = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const incoming = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const { settings, errors } = validateSettingsObject(incoming, base);

  if (!settings || errors.length > 0) {
    throw new Error(`Validation failed:\n  - ${errors.join('\n  - ')}`);
  }

  if (!dryRun) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
  }

  return {
    targetPath,
    siteNameEn: settings.siteNameEn,
    siteNameFa: settings.siteNameFa,
    dryRun,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));
  if (!fileArg) {
    console.error('Usage: npm run settings:import -- <path-to-site-settings.json> [--dry-run]');
    process.exit(1);
  }
  try {
    const res = importSettingsFromFile(path.resolve(process.cwd(), fileArg), { dryRun });
    console.log(
      `[settings:import] ${res.dryRun ? 'Validated (dry-run)' : 'Updated'} ${res.targetPath} (${res.siteNameEn} / ${res.siteNameFa}).`
    );
  } catch (err) {
    console.error('[settings:import] Failed:', err.message);
    process.exit(1);
  }
}
