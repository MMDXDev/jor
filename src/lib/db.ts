import siteImagesJson from '../content/site-images.json';
import siteSettingsJson from '../content/site-settings.json';
import type {
  ActivityLogRecord,
  ArticleRecord,
  ContactMessageRecord,
  ImageSlotId,
  MediaItemRecord,
  SiteImagesConfig,
  SiteSettingsRecord,
} from '../types';
import { DEFAULT_SITE_SETTINGS } from './defaults';
import { generateId } from './validation';

const LOCAL_ARTICLES_KEY = 'nashr_local_articles_v1';
const LOCAL_DELETED_ARTICLES_KEY = 'nashr_local_deleted_articles_v1';
const LOCAL_SETTINGS_KEY = 'nashr_local_settings_v1';
const LOCAL_SITE_IMAGES_KEY = 'nashr_local_site_images_v1';
const LOCAL_MEDIA_KEY = 'nashr_local_media_v1';
const LOCAL_DELETED_MEDIA_KEY = 'nashr_local_deleted_media_v1';
const LOCAL_ACTIVITY_KEY = 'nashr_local_activity_v1';
const LOCAL_MESSAGES_KEY = 'nashr_local_messages_v1';
const LOCAL_VIEWS_KEY = 'nashr_local_views_v1';

// Automatically load every JSON article placed in src/content/articles/
const staticArticleModules = import.meta.glob<ArticleRecord>('../content/articles/*.json', {
  eager: true,
  import: 'default',
});

// Expose bundled editorial assets from src/assets/images/ inside the Media Library
const bundledImageModules = import.meta.glob<string>('../assets/images/*.{jpg,jpeg,png,webp,gif,avif,svg}', {
  eager: true,
  import: 'default',
});

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error('Browser local storage is full. Export your articles as JSON files or remove large local images.');
  }
}

function getStaticArticles(): ArticleRecord[] {
  return Object.values(staticArticleModules).filter(
    (item): item is ArticleRecord =>
      Boolean(
        item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          item.id.trim().length > 0 &&
          typeof item.slug === 'string' &&
          item.slug.trim().length > 0 &&
          item.en &&
          typeof item.en === 'object' &&
          item.fa &&
          typeof item.fa === 'object'
      )
  );
}

export type ArticleSyncState = 'static' | 'modified' | 'local';

export function getArticleSourceInfo(): {
  byId: Record<string, ArticleSyncState>;
  modifiedCount: number;
  localOnlyCount: number;
  deletedStaticCount: number;
  totalPendingChanges: number;
} {
  const staticIds = new Set(getStaticArticles().map((a) => a.id));
  const localMap = readJson<Record<string, ArticleRecord>>(LOCAL_ARTICLES_KEY, {});
  const deletedIds = new Set(readJson<string[]>(LOCAL_DELETED_ARTICLES_KEY, []));

  const byId: Record<string, ArticleSyncState> = {};
  let modifiedCount = 0;
  let localOnlyCount = 0;

  for (const id of staticIds) {
    if (!deletedIds.has(id)) {
      byId[id] = localMap[id] ? 'modified' : 'static';
      if (localMap[id]) modifiedCount += 1;
    }
  }
  for (const id of Object.keys(localMap)) {
    if (!deletedIds.has(id) && !staticIds.has(id)) {
      byId[id] = 'local';
      localOnlyCount += 1;
    }
  }

  let deletedStaticCount = 0;
  for (const id of deletedIds) {
    if (staticIds.has(id)) deletedStaticCount += 1;
  }

  return {
    byId,
    modifiedCount,
    localOnlyCount,
    deletedStaticCount,
    totalPendingChanges: modifiedCount + localOnlyCount + deletedStaticCount,
  };
}

function getBundledMediaItems(): MediaItemRecord[] {
  return Object.entries(bundledImageModules).map(([modulePath, resolvedUrl]) => {
    const fileName = modulePath.split('/').pop() || modulePath;
    const isCover = fileName.startsWith('cover_');
    return {
      id: `bundled_${fileName.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      name: fileName,
      url: typeof resolvedUrl === 'string' && resolvedUrl ? resolvedUrl : `/src/assets/images/${fileName}`,
      folder: isCover ? 'Covers' : 'General',
      alt: fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
      uploadedBy: 'static-assets',
      createdAt: null,
    };
  });
}

function getMergedArticles(): ArticleRecord[] {
  const staticList = getStaticArticles();
  const localMap = readJson<Record<string, ArticleRecord>>(LOCAL_ARTICLES_KEY, {});
  const deletedIds = new Set(readJson<string[]>(LOCAL_DELETED_ARTICLES_KEY, []));
  const viewDeltas = readJson<Record<string, number>>(LOCAL_VIEWS_KEY, {});

  const byId = new Map<string, ArticleRecord>();
  for (const art of staticList) {
    if (!deletedIds.has(art.id)) {
      byId.set(art.id, art);
    }
  }
  for (const [id, art] of Object.entries(localMap)) {
    if (!deletedIds.has(id)) {
      byId.set(id, art);
    }
  }

  return Array.from(byId.values())
    .map((art) => ({
      ...art,
      viewCount: (art.viewCount || 0) + (viewDeltas[art.id] || 0),
    }))
    .sort((a, b) => (b.publishDate || '').localeCompare(a.publishDate || ''));
}

export async function fetchPublishedArticles(maxCount = 50): Promise<ArticleRecord[]> {
  return getMergedArticles()
    .filter((a) => a.status === 'published')
    .slice(0, maxCount);
}

export async function fetchPublishedArticleBySlug(slug: string): Promise<ArticleRecord | null> {
  return (
    getMergedArticles().find((a) => a.status === 'published' && a.slug === slug) || null
  );
}

export async function fetchAllArticlesAdmin(maxCount = 100): Promise<ArticleRecord[]> {
  return getMergedArticles().slice(0, maxCount);
}

export async function saveArticle(
  payload: Omit<ArticleRecord, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actorId: string
): Promise<void> {
  const localMap = readJson<Record<string, ArticleRecord>>(LOCAL_ARTICLES_KEY, {});
  const deletedIds = readJson<string[]>(LOCAL_DELETED_ARTICLES_KEY, []).filter((id) => id !== payload.id);
  const existing = localMap[payload.id] || getStaticArticles().find((a) => a.id === payload.id);
  const nowIso = new Date().toISOString();

  localMap[payload.id] = {
    ...payload,
    createdAt: isNew ? nowIso : existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  writeJson(LOCAL_ARTICLES_KEY, localMap);
  writeJson(LOCAL_DELETED_ARTICLES_KEY, deletedIds);
  await logActivity(
    isNew ? 'Created local article' : 'Updated local article',
    payload.en.title || payload.fa.title || payload.slug,
    'article',
    actorId
  );
}

export async function removeArticle(id: string, title: string, actorId: string): Promise<void> {
  const localMap = readJson<Record<string, ArticleRecord>>(LOCAL_ARTICLES_KEY, {});
  delete localMap[id];
  writeJson(LOCAL_ARTICLES_KEY, localMap);

  const deletedIds = new Set(readJson<string[]>(LOCAL_DELETED_ARTICLES_KEY, []));
  deletedIds.add(id);
  writeJson(LOCAL_DELETED_ARTICLES_KEY, Array.from(deletedIds));

  await logActivity('Deleted local article', title, 'article', actorId);
}

export async function incrementArticleView(article: ArticleRecord): Promise<void> {
  try {
    const viewDeltas = readJson<Record<string, number>>(LOCAL_VIEWS_KEY, {});
    viewDeltas[article.id] = (viewDeltas[article.id] || 0) + 1;
    writeJson(LOCAL_VIEWS_KEY, viewDeltas);
  } catch {
    // Non-blocking local counter update
  }
}

export function resetLocalArticleOverrides(): void {
  localStorage.removeItem(LOCAL_ARTICLES_KEY);
  localStorage.removeItem(LOCAL_DELETED_ARTICLES_KEY);
  localStorage.removeItem(LOCAL_SETTINGS_KEY);
}

export async function importArticlesBatch(
  items: Array<Omit<ArticleRecord, 'createdAt' | 'updatedAt'>>,
  actorId: string
): Promise<{ created: number; updated: number }> {
  const existingMap = new Map(getMergedArticles().map((a) => [a.id, a]));
  const localMap = readJson<Record<string, ArticleRecord>>(LOCAL_ARTICLES_KEY, {});
  const deletedSet = new Set(readJson<string[]>(LOCAL_DELETED_ARTICLES_KEY, []));
  const nowIso = new Date().toISOString();

  let created = 0;
  let updated = 0;

  for (const payload of items) {
    const isNew = !existingMap.has(payload.id);
    const prev = existingMap.get(payload.id);
    localMap[payload.id] = {
      ...payload,
      createdAt: isNew ? nowIso : prev?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    deletedSet.delete(payload.id);
    if (isNew) created += 1;
    else updated += 1;
  }

  writeJson(LOCAL_ARTICLES_KEY, localMap);
  writeJson(LOCAL_DELETED_ARTICLES_KEY, Array.from(deletedSet));
  await logActivity(
    'Imported JSON articles',
    `${created} new, ${updated} updated`,
    'article',
    actorId
  );
  return { created, updated };
}

export async function renameCategoryAcrossArticles(
  oldCategory: string,
  newCategoryEn: string,
  newCategoryFa: string,
  actorId: string
): Promise<number> {
  const targetEn = newCategoryEn.trim().slice(0, 80);
  const targetFa = newCategoryFa.trim().slice(0, 80);
  if (!oldCategory || !targetEn) return 0;

  const all = getMergedArticles();
  const localMap = readJson<Record<string, ArticleRecord>>(LOCAL_ARTICLES_KEY, {});
  const nowIso = new Date().toISOString();
  let updatedCount = 0;

  for (const art of all) {
    if (art.category === oldCategory) {
      localMap[art.id] = {
        ...art,
        category: targetEn,
        categoryFa: targetFa || art.categoryFa || '',
        updatedAt: nowIso,
      };
      updatedCount += 1;
    }
  }

  if (updatedCount > 0) {
    writeJson(LOCAL_ARTICLES_KEY, localMap);
    await logActivity('Renamed category', `${oldCategory} → ${targetEn}`, 'article', actorId);
  }
  return updatedCount;
}

export function getStaticSiteSettings(): SiteSettingsRecord {
  const fileSettings = (siteSettingsJson as SiteSettingsRecord) || DEFAULT_SITE_SETTINGS;
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...fileSettings,
    id: 'site',
  };
}

export function hasLocalSettingsOverride(): boolean {
  return Boolean(readJson<Partial<SiteSettingsRecord> | null>(LOCAL_SETTINGS_KEY, null));
}

export function getLocalSettingsDiffCount(): number {
  const base = getStaticSiteSettings();
  const local = readJson<Partial<SiteSettingsRecord> | null>(LOCAL_SETTINGS_KEY, null);
  if (!local) return 0;
  const ignoreKeys = new Set(['id', 'updatedAt']);
  let count = 0;
  const keys = new Set([...Object.keys(base), ...Object.keys(local)]);
  for (const key of keys) {
    if (ignoreKeys.has(key)) continue;
    const a = JSON.stringify((base as unknown as Record<string, unknown>)[key] ?? '');
    const b = JSON.stringify((local as unknown as Record<string, unknown>)[key] ?? '');
    if (a !== b) count += 1;
  }
  return count;
}

export async function fetchSiteSettings(): Promise<SiteSettingsRecord> {
  const fileSettings = getStaticSiteSettings();
  const localOverrides = readJson<Partial<SiteSettingsRecord> | null>(LOCAL_SETTINGS_KEY, null);
  return {
    ...fileSettings,
    ...(localOverrides || {}),
    id: 'site',
  };
}

export async function saveSiteSettings(
  settings: Omit<SiteSettingsRecord, 'updatedAt'>,
  actorId: string
): Promise<void> {
  const next: SiteSettingsRecord = {
    ...DEFAULT_SITE_SETTINGS,
    ...settings,
    id: 'site',
    updatedAt: new Date().toISOString(),
  };
  writeJson(LOCAL_SETTINGS_KEY, next);
  await logActivity('Updated local site settings', settings.siteNameEn, 'settings', actorId);
}

export function getStaticSiteImagesConfig(): SiteImagesConfig {
  const base = siteImagesJson as unknown as SiteImagesConfig;
  return {
    version: base.version || 1,
    updatedAt: base.updatedAt,
    slots: { ...base.slots },
    categories: { ...(base.categories || {}) },
  };
}

export function hasLocalSiteImagesOverride(): boolean {
  return Boolean(readJson<Partial<SiteImagesConfig> | null>(LOCAL_SITE_IMAGES_KEY, null));
}

export function getLocalSiteImagesDiffCount(): number {
  const base = getStaticSiteImagesConfig();
  const local = readJson<Partial<SiteImagesConfig> | null>(LOCAL_SITE_IMAGES_KEY, null);
  if (!local) return 0;
  let diffs = 0;
  if (local.slots) {
    for (const id of Object.keys(base.slots) as ImageSlotId[]) {
      const a = base.slots[id];
      const b = local.slots[id];
      if (!b) continue;
      if (
        (a.url || '') !== (b.url || '') ||
        (a.altEn || '') !== (b.altEn || '') ||
        (a.altFa || '') !== (b.altFa || '')
      ) {
        diffs += 1;
      }
    }
  }
  const allCats = new Set([
    ...Object.keys(base.categories || {}),
    ...Object.keys(local.categories || {}),
  ]);
  for (const cat of allCats) {
    const a = base.categories?.[cat];
    const b = local.categories?.[cat];
    if (
      (a?.url || '') !== (b?.url || '') ||
      (a?.altEn || '') !== (b?.altEn || '') ||
      (a?.altFa || '') !== (b?.altFa || '')
    ) {
      diffs += 1;
    }
  }
  return diffs;
}

export async function fetchSiteImagesConfig(): Promise<SiteImagesConfig> {
  const base = getStaticSiteImagesConfig();
  const local = readJson<Partial<SiteImagesConfig> | null>(LOCAL_SITE_IMAGES_KEY, null);
  if (!local) return base;

  const mergedSlots = { ...base.slots };
  if (local.slots) {
    for (const id of Object.keys(base.slots) as ImageSlotId[]) {
      if (local.slots[id]) {
        mergedSlots[id] = {
          ...base.slots[id],
          ...local.slots[id],
          id,
        };
      }
    }
  }

  return {
    version: 1,
    updatedAt: local.updatedAt || base.updatedAt,
    slots: mergedSlots,
    categories: local.categories !== undefined ? { ...local.categories } : { ...(base.categories || {}) },
  };
}

export async function saveSiteImagesConfig(
  config: SiteImagesConfig,
  actorId: string,
  actionLabel = 'Updated site images'
): Promise<SiteImagesConfig> {
  const next: SiteImagesConfig = {
    version: 1,
    updatedAt: new Date().toISOString(),
    slots: { ...config.slots },
    categories: { ...(config.categories || {}) },
  };
  writeJson(LOCAL_SITE_IMAGES_KEY, next);
  await logActivity(actionLabel, 'site-images.json', 'media', actorId);
  return next;
}

export function resetSiteImagesOverrides(): void {
  localStorage.removeItem(LOCAL_SITE_IMAGES_KEY);
}

export async function resetSingleImageSlotOverride(
  slotId: ImageSlotId,
  actorId: string
): Promise<SiteImagesConfig> {
  const current = await fetchSiteImagesConfig();
  const base = getStaticSiteImagesConfig();
  const next: SiteImagesConfig = {
    ...current,
    updatedAt: new Date().toISOString(),
    slots: {
      ...current.slots,
      [slotId]: { ...base.slots[slotId] },
    },
  };
  writeJson(LOCAL_SITE_IMAGES_KEY, next);
  await logActivity('Reset image slot to static file', slotId, 'media', actorId);
  return next;
}

export function exportSiteImagesAsJson(config: SiteImagesConfig): void {
  const blob = new Blob([JSON.stringify(config, null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'site-images.json';
  a.click();
  URL.revokeObjectURL(url);
}

export async function fetchMediaItems(maxCount = 100): Promise<MediaItemRecord[]> {
  const localItems = readJson<MediaItemRecord[]>(LOCAL_MEDIA_KEY, []);
  const deletedIds = new Set(readJson<string[]>(LOCAL_DELETED_MEDIA_KEY, []));
  const bundled = getBundledMediaItems().filter((b) => !deletedIds.has(b.id));
  const seen = new Set(localItems.map((i) => i.id));
  return [...localItems.filter((i) => !deletedIds.has(i.id)), ...bundled.filter((b) => !seen.has(b.id))].slice(0, maxCount);
}

export async function createMediaItem(
  item: Omit<MediaItemRecord, 'createdAt'>,
  actorId: string
): Promise<void> {
  const localItems = readJson<MediaItemRecord[]>(LOCAL_MEDIA_KEY, []);
  const deletedIds = readJson<string[]>(LOCAL_DELETED_MEDIA_KEY, []).filter((id) => id !== item.id);
  const next: MediaItemRecord = {
    ...item,
    createdAt: new Date().toISOString(),
  };
  writeJson(LOCAL_MEDIA_KEY, [next, ...localItems]);
  writeJson(LOCAL_DELETED_MEDIA_KEY, deletedIds);
  await logActivity('Added local media', item.name, 'media', actorId);
}

export async function updateMediaMeta(
  id: string,
  meta: { name: string; folder: string; alt: string }
): Promise<void> {
  const localItems = readJson<MediaItemRecord[]>(LOCAL_MEDIA_KEY, []).map((item) =>
    item.id === id ? { ...item, ...meta } : item
  );
  writeJson(LOCAL_MEDIA_KEY, localItems);
}

export async function removeMediaItem(id: string, name: string, actorId: string): Promise<void> {
  const localItems = readJson<MediaItemRecord[]>(LOCAL_MEDIA_KEY, []).filter((i) => i.id !== id);
  writeJson(LOCAL_MEDIA_KEY, localItems);
  if (id.startsWith('bundled_')) {
    const deletedIds = new Set(readJson<string[]>(LOCAL_DELETED_MEDIA_KEY, []));
    deletedIds.add(id);
    writeJson(LOCAL_DELETED_MEDIA_KEY, Array.from(deletedIds));
  }
  await logActivity('Removed media item', name, 'media', actorId);
}

export function restoreDeletedBundledMedia(): void {
  localStorage.removeItem(LOCAL_DELETED_MEDIA_KEY);
}

export function getDeletedBundledMediaCount(): number {
  return readJson<string[]>(LOCAL_DELETED_MEDIA_KEY, []).length;
}

export async function fetchActivityLogs(maxCount = 20): Promise<ActivityLogRecord[]> {
  return readJson<ActivityLogRecord[]>(LOCAL_ACTIVITY_KEY, []).slice(0, maxCount);
}

export async function logActivity(
  action: string,
  targetTitle: string,
  targetType: ActivityLogRecord['targetType'],
  actorId: string
): Promise<void> {
  try {
    const existing = readJson<ActivityLogRecord[]>(LOCAL_ACTIVITY_KEY, []);
    const next: ActivityLogRecord = {
      id: generateId('act'),
      action: action.slice(0, 100),
      targetTitle: (targetTitle || 'Untitled').slice(0, 200),
      targetType,
      actorId,
      createdAt: new Date().toISOString(),
    };
    writeJson(LOCAL_ACTIVITY_KEY, [next, ...existing].slice(0, 40));
  } catch {
    // Activity log failures must not interrupt primary saves
  }
}

export async function submitContactMessage(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const existing = readJson<ContactMessageRecord[]>(LOCAL_MESSAGES_KEY, []);
  const next: ContactMessageRecord = {
    id: generateId('msg'),
    name: input.name.trim().slice(0, 120),
    email: input.email.trim().slice(0, 200),
    subject: input.subject.trim().slice(0, 200),
    message: input.message.trim().slice(0, 5000),
    status: 'unread',
    createdAt: new Date().toISOString(),
  };
  writeJson(LOCAL_MESSAGES_KEY, [next, ...existing]);
}

export async function fetchContactMessages(maxCount = 50): Promise<ContactMessageRecord[]> {
  return readJson<ContactMessageRecord[]>(LOCAL_MESSAGES_KEY, []).slice(0, maxCount);
}

export async function toggleMessageStatus(id: string, status: 'unread' | 'read'): Promise<void> {
  const next = readJson<ContactMessageRecord[]>(LOCAL_MESSAGES_KEY, []).map((m) =>
    m.id === id ? { ...m, status } : m
  );
  writeJson(LOCAL_MESSAGES_KEY, next);
}

export async function removeContactMessage(id: string): Promise<void> {
  const next = readJson<ContactMessageRecord[]>(LOCAL_MESSAGES_KEY, []).filter((m) => m.id !== id);
  writeJson(LOCAL_MESSAGES_KEY, next);
}

export async function seedInitialDatabase(_actorId: string, _actorName?: string): Promise<number> {
  const before = getMergedArticles().length;
  resetLocalArticleOverrides();
  const after = getMergedArticles().length;
  return Math.max(0, after - before);
}

export function exportArticleAsJson(article: ArticleRecord): void {
  const blob = new Blob([JSON.stringify(article, null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${article.slug || article.id}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportSettingsAsJson(settings: SiteSettingsRecord): void {
  const blob = new Blob([JSON.stringify(settings, null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'site-settings.json';
  a.click();
  URL.revokeObjectURL(url);
}

export function exportAllArticlesAsJson(
  articles: ArticleRecord[],
  siteName = 'Nashr Journal'
): void {
  const bundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    siteName,
    articles,
  };
  const blob = new Blob([JSON.stringify(bundle, null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nashr-articles.json';
  a.click();
  URL.revokeObjectURL(url);
}

export function getLocalMediaOnly(): MediaItemRecord[] {
  return readJson<MediaItemRecord[]>(LOCAL_MEDIA_KEY, []);
}

export function exportFullBackupAsJson(data: {
  settings: SiteSettingsRecord;
  siteImages: SiteImagesConfig;
  articles: ArticleRecord[];
}): void {
  const bundle = {
    version: 1,
    type: 'nashr-full-backup',
    exportedAt: new Date().toISOString(),
    siteSettings: data.settings,
    siteImages: data.siteImages,
    articles: data.articles,
    media: getLocalMediaOnly(),
  };
  const blob = new Blob([JSON.stringify(bundle, null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nashr-full-backup.json';
  a.click();
  URL.revokeObjectURL(url);
}

export async function importFullBackupToLocal(
  payload: {
    siteSettings?: SiteSettingsRecord;
    siteImages?: SiteImagesConfig;
    articles?: Array<Omit<ArticleRecord, 'createdAt' | 'updatedAt'>>;
    media?: MediaItemRecord[];
  },
  actorId: string
): Promise<{
  settingsUpdated: boolean;
  imagesUpdated: boolean;
  articlesCreated: number;
  articlesUpdated: number;
  mediaAdded: number;
}> {
  let settingsUpdated = false;
  let imagesUpdated = false;
  let articlesCreated = 0;
  let articlesUpdated = 0;
  let mediaAdded = 0;

  if (payload.siteSettings) {
    const { updatedAt: _u, ...rest } = payload.siteSettings;
    await saveSiteSettings(rest, actorId);
    settingsUpdated = true;
  }

  if (payload.siteImages) {
    await saveSiteImagesConfig(payload.siteImages, actorId, 'Imported site images from full backup');
    imagesUpdated = true;
  }

  if (payload.articles && payload.articles.length > 0) {
    const res = await importArticlesBatch(payload.articles, actorId);
    articlesCreated = res.created;
    articlesUpdated = res.updated;
  }

  if (payload.media && payload.media.length > 0) {
    const existing = readJson<MediaItemRecord[]>(LOCAL_MEDIA_KEY, []);
    const seen = new Set(existing.map((m) => m.id));
    const additions: MediaItemRecord[] = [];
    for (const item of payload.media) {
      if (!seen.has(item.id)) {
        additions.push({
          ...item,
          createdAt: item.createdAt || new Date().toISOString(),
        });
        seen.add(item.id);
      }
    }
    if (additions.length > 0) {
      writeJson(LOCAL_MEDIA_KEY, [...additions, ...existing]);
      mediaAdded = additions.length;
    }
  }

  await logActivity(
    'Imported full site backup',
    `settings:${settingsUpdated ? 'yes' : 'no'}, images:${imagesUpdated ? 'yes' : 'no'}, articles:+${articlesCreated}/~${articlesUpdated}, media:+${mediaAdded}`,
    'settings',
    actorId
  );

  return { settingsUpdated, imagesUpdated, articlesCreated, articlesUpdated, mediaAdded };
}
