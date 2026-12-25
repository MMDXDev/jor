import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSeoFiles } from './generate-seo.mjs';
import { importArticlesFromFile } from './import-articles.mjs';
import { importImagesConfigFromFile } from './import-images-config.mjs';
import { importSettingsFromFile } from './import-settings.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export function importFullSiteDataFromFile(
  inputPath,
  {
    settingsPath = path.join(ROOT_DIR, 'src', 'content', 'site-settings.json'),
    imagesPath = path.join(ROOT_DIR, 'src', 'content', 'site-images.json'),
    articlesDir = path.join(ROOT_DIR, 'src', 'content', 'articles'),
    publicDir = path.join(ROOT_DIR, 'public'),
    dryRun = false,
  } = {}
) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  const rawText = fs.readFileSync(inputPath, 'utf8');
  const parsed = JSON.parse(rawText);

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup JSON root must be an object.');
  }

  const hasKnownSection =
    parsed.siteSettings !== undefined ||
    parsed.siteImages !== undefined ||
    parsed.articles !== undefined;

  if (!hasKnownSection) {
    throw new Error(
      'Backup JSON must contain at least one of: siteSettings, siteImages, or articles.'
    );
  }

  // Stage and validate ALL sections inside a temp directory first so invalid data never touches repo files
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nashr-data-stage-'));
  const result = {
    settingsUpdated: false,
    imagesUpdated: false,
    articlesWritten: 0,
    publishedCount: 0,
    dryRun,
  };

  try {
    const stagedSettings = path.join(stageDir, 'site-settings.json');
    const stagedImages = path.join(stageDir, 'site-images.json');
    const stagedArticlesDir = path.join(stageDir, 'articles');
    const stagedPublicDir = path.join(stageDir, 'public');

    fs.mkdirSync(stagedArticlesDir, { recursive: true });
    fs.mkdirSync(stagedPublicDir, { recursive: true });

    if (parsed.siteSettings !== undefined) {
      fs.copyFileSync(settingsPath, stagedSettings);
      const inSettings = path.join(stageDir, 'in-settings.json');
      fs.writeFileSync(inSettings, JSON.stringify(parsed.siteSettings, null, 2));
      importSettingsFromFile(inSettings, { targetPath: stagedSettings });
    }

    if (parsed.siteImages !== undefined) {
      fs.copyFileSync(imagesPath, stagedImages);
      const inImages = path.join(stageDir, 'in-images.json');
      fs.writeFileSync(inImages, JSON.stringify(parsed.siteImages, null, 2));
      importImagesConfigFromFile(inImages, { targetPath: stagedImages });
    }

    if (parsed.articles !== undefined) {
      if (!Array.isArray(parsed.articles)) {
        throw new Error('articles must be an array.');
      }
      // Preserve existing static articles in staging so SEO generation sees the full set
      if (fs.existsSync(articlesDir)) {
        for (const f of fs.readdirSync(articlesDir)) {
          if (f.endsWith('.json')) {
            fs.copyFileSync(path.join(articlesDir, f), path.join(stagedArticlesDir, f));
          }
        }
      }
      if (parsed.articles.length > 0) {
        const inArticles = path.join(stageDir, 'in-articles.json');
        fs.writeFileSync(inArticles, JSON.stringify(parsed.articles, null, 2));
        const artRes = importArticlesFromFile(inArticles, {
          articlesDir: stagedArticlesDir,
          publicDir: stagedPublicDir,
          replace: false, // NEVER delete existing articles
          skipSeo: true,
        });
        if (artRes.errors.length > 0) {
          throw new Error(`Article validation errors:\n  - ${artRes.errors.join('\n  - ')}`);
        }
        result.articlesWritten = artRes.written;
      }
    }

    // All validations succeeded — apply safely without deleting unrelated existing files
    if (!dryRun) {
      if (parsed.siteSettings !== undefined) {
        fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
        fs.copyFileSync(stagedSettings, settingsPath);
        result.settingsUpdated = true;
      }
      if (parsed.siteImages !== undefined) {
        fs.mkdirSync(path.dirname(imagesPath), { recursive: true });
        fs.copyFileSync(stagedImages, imagesPath);
        result.imagesUpdated = true;
      }
      if (parsed.articles !== undefined && parsed.articles.length > 0) {
        fs.mkdirSync(articlesDir, { recursive: true });
        for (const f of fs.readdirSync(stagedArticlesDir)) {
          if (f.endsWith('.json')) {
            fs.copyFileSync(path.join(stagedArticlesDir, f), path.join(articlesDir, f));
          }
        }
      }
      const seo = generateSeoFiles({ articlesDir, publicDir });
      result.publishedCount = seo.publishedCount;
    } else {
      const seo = generateSeoFiles({ articlesDir: stagedArticlesDir, publicDir: stagedPublicDir });
      result.publishedCount = seo.publishedCount;
      result.settingsUpdated = parsed.siteSettings !== undefined;
      result.imagesUpdated = parsed.siteImages !== undefined;
    }

    return result;
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));
  if (!fileArg) {
    console.error('Usage: npm run data:import -- <path-to-nashr-full-backup.json> [--dry-run]');
    process.exit(1);
  }
  try {
    const res = importFullSiteDataFromFile(path.resolve(process.cwd(), fileArg), { dryRun });
    console.log(
      `[data:import] ${res.dryRun ? 'Validated (dry-run)' : 'Synced'}: ` +
        `settings=${res.settingsUpdated ? 'updated' : 'unchanged'}, ` +
        `images=${res.imagesUpdated ? 'updated' : 'unchanged'}, ` +
        `articles=${res.articlesWritten} written (existing preserved), ` +
        `sitemap=${res.publishedCount} published.`
    );
  } catch (err) {
    console.error('[data:import] Failed (no project files were modified):', err.message);
    process.exit(1);
  }
}
