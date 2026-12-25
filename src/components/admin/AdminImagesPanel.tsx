import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import {
  createMediaItem,
  exportSiteImagesAsJson,
  getLocalSiteImagesDiffCount,
  getStaticSiteImagesConfig,
  resetSingleImageSlotOverride,
  resetSiteImagesOverrides,
  saveSiteImagesConfig,
} from '../../lib/db';
import {
  downloadDataUrlAsFile,
  extractFileNameFromUrl,
  uploadImageToStorage,
} from '../../lib/storage';
import {
  generateId,
  IMAGE_SLOT_IDS,
  isSafeImageUrl,
  validateSiteImagesConfig,
} from '../../lib/validation';
import type {
  CategoryImageEntry,
  ImageSlotId,
  SiteImagesConfig,
} from '../../types';
import { MediaPickerModal } from './MediaPickerModal';

interface AdminImagesPanelProps {
  config: SiteImagesConfig;
  categories: string[];
  actorId: string;
  onChange: (next: SiteImagesConfig) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type PickerTarget =
  | { kind: 'slot'; id: ImageSlotId }
  | { kind: 'category'; name: string }
  | null;

const SECTION_ORDER = [
  'Home Page',
  'About Page',
  'Articles Archive',
  'Featured Section',
  'Banners',
  'Branding',
  'SEO',
];

export const AdminImagesPanel: React.FC<AdminImagesPanelProps> = ({
  config,
  categories,
  actorId,
  onChange,
  onRefresh,
  onNotify,
}) => {
  const staticBase = useMemo(() => getStaticSiteImagesConfig(), []);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const importRef = useRef<HTMLInputElement>(null);

  const pendingDiffs = getLocalSiteImagesDiffCount();

  const allCategoryNames = useMemo(() => {
    const set = new Set<string>([
      ...categories.filter(Boolean),
      ...Object.keys(config.categories || {}),
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [categories, config.categories]);

  const groupedSlots = useMemo(() => {
    const map = new Map<string, ImageSlotId[]>();
    for (const id of IMAGE_SLOT_IDS) {
      const slot = config.slots[id];
      if (!slot) continue;
      const list = map.get(slot.section) || [];
      list.push(id);
      map.set(slot.section, list);
    }
    return SECTION_ORDER.filter((s) => map.has(s)).map((section) => ({
      section,
      ids: map.get(section) || [],
    }));
  }, [config.slots]);

  const persist = async (next: SiteImagesConfig, label: string) => {
    const saved = await saveSiteImagesConfig(next, actorId, label);
    onChange(saved);
    return saved;
  };

  const updateSlot = async (
    id: ImageSlotId,
    patch: { url?: string; fileName?: string; altEn?: string; altFa?: string },
    label: string
  ) => {
    setErrorMsg('');
    if (patch.url !== undefined && patch.url.trim() && !isSafeImageUrl(patch.url.trim())) {
      setErrorMsg('Unsafe or invalid image URL. Use https://, /src/assets/images/..., or a safe uploaded image.');
      return;
    }
    const current = config.slots[id];
    const nextUrl = patch.url !== undefined ? patch.url.trim() : current.url;
    const next: SiteImagesConfig = {
      ...config,
      slots: {
        ...config.slots,
        [id]: {
          ...current,
          ...patch,
          url: nextUrl,
          fileName:
            patch.fileName !== undefined
              ? patch.fileName
              : nextUrl
              ? extractFileNameFromUrl(nextUrl)
              : '',
        },
      },
    };
    await persist(next, label);
  };

  const updateCategoryImage = async (
    catName: string,
    patch: Partial<CategoryImageEntry>,
    label: string
  ) => {
    setErrorMsg('');
    if (patch.url !== undefined && patch.url.trim() && !isSafeImageUrl(patch.url.trim())) {
      setErrorMsg('Unsafe or invalid category image URL.');
      return;
    }
    const current = config.categories?.[catName] || { url: '', fileName: '', altEn: '', altFa: '' };
    const nextUrl = patch.url !== undefined ? patch.url.trim() : current.url;
    const next: SiteImagesConfig = {
      ...config,
      categories: {
        ...(config.categories || {}),
        [catName]: {
          ...current,
          ...patch,
          url: nextUrl,
          fileName:
            patch.fileName !== undefined
              ? patch.fileName
              : nextUrl
              ? extractFileNameFromUrl(nextUrl)
              : '',
        },
      },
    };
    await persist(next, label);
  };

  const removeCategoryEntry = async (catName: string) => {
    const nextCats = { ...(config.categories || {}) };
    delete nextCats[catName];
    await persist({ ...config, categories: nextCats }, `Cleared category image: ${catName}`);
    onNotify(`Removed image entry for “${catName}”.`, 'success');
  };

  const handleUploadFile = async (target: PickerTarget, file: File) => {
    if (!target) return;
    const key = target.kind === 'slot' ? `slot:${target.id}` : `cat:${target.name}`;
    setErrorMsg('');
    setBusyKey(key);
    try {
      const uploaded = await uploadImageToStorage(file, 'general');
      await createMediaItem(
        {
          id: generateId('med'),
          name: file.name,
          url: uploaded.url,
          storagePath: uploaded.storagePath,
          folder: 'General',
          alt: file.name.replace(/\.[^.]+$/, ''),
          contentType: uploaded.contentType,
          sizeBytes: uploaded.sizeBytes,
          uploadedBy: actorId,
        },
        actorId
      );
      if (target.kind === 'slot') {
        await updateSlot(
          target.id,
          { url: uploaded.url, fileName: file.name },
          `Uploaded image for ${target.id}`
        );
        onNotify(`Updated ${config.slots[target.id].labelEn}.`, 'success');
      } else {
        await updateCategoryImage(
          target.name,
          { url: uploaded.url, fileName: file.name },
          `Uploaded category image: ${target.name}`
        );
        onNotify(`Updated image for category “${target.name}”.`, 'success');
      }
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleImportJson = async (file: File) => {
    setErrorMsg('');
    try {
      const rawText = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('Selected file is not valid JSON.');
      }
      const { config: validConfig, errors } = validateSiteImagesConfig(parsed, staticBase);
      if (!validConfig) {
        const msg = errors.join(' ') || 'Invalid site-images.json file.';
        setErrorMsg(msg);
        onNotify(msg, 'error');
        return;
      }
      await persist(validConfig, 'Imported site-images.json');
      setUrlDrafts({});
      onNotify('Imported site-images.json locally. Re-export or run npm run images:import to publish.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Import failed.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    }
  };

  const handleResetAll = () => {
    resetSiteImagesOverrides();
    setUrlDrafts({});
    onChange(staticBase);
    onNotify('All local image overrides cleared; restored src/content/site-images.json.', 'success');
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategoryName.trim().slice(0, 80);
    if (!clean) return;
    if (!config.categories?.[clean]) {
      await updateCategoryImage(clean, { url: '', fileName: '', altEn: clean, altFa: '' }, `Added category image slot: ${clean}`);
    }
    setNewCategoryName('');
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--site-border)' }}>
        <div>
          <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
            Site Images
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--site-muted)' }}>
            Independent image controls for every section, banner, category, and branding slot. Deleting an image clears it cleanly without restoring defaults.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-sm hover:opacity-85 whitespace-nowrap"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={() => {
              exportSiteImagesAsJson(config);
              onNotify('Exported site-images.json. Run npm run images:import to publish.', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm hover:opacity-90 whitespace-nowrap"
            style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Export site-images.json
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-sm hover:opacity-85 whitespace-nowrap"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportJson(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Honest Static Notice */}
      <div
        className="px-4 py-3 text-xs border rounded-sm leading-relaxed"
        style={{
          borderColor: pendingDiffs > 0 ? 'var(--site-accent)' : 'var(--site-border)',
          backgroundColor: 'var(--site-surface)',
          color: 'var(--site-muted)',
        }}
      >
        <strong style={{ color: 'var(--site-heading)' }}>
          {pendingDiffs > 0
            ? `${pendingDiffs} unsynced local image change(s). `
            : 'Synced with src/content/site-images.json. '}
        </strong>
        Browser changes are saved in localStorage only. To publish permanently for all visitors, export{' '}
        <code>site-images.json</code>, place any downloaded images in <code>src/assets/images/</code>, run{' '}
        <code>npm run images:import -- site-images.json</code>, and rebuild. Supported uploads: JPG, JPEG, PNG, WebP, GIF, AVIF, ICO, and safe SVG (max 2 MB).
      </div>

      {errorMsg && (
        <div
          className="px-4 py-3 text-xs border rounded-sm text-red-600 dark:text-red-400"
          style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
          role="alert"
        >
          {errorMsg}
        </div>
      )}

      {/* Independent Slot Groups */}
      {groupedSlots.map(({ section, ids }) => (
        <section key={section} className="space-y-4">
          <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
            {section}
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {ids.map((id) => {
              const slot = config.slots[id];
              const staticSlot = staticBase.slots[id];
              const isModified =
                (slot.url || '') !== (staticSlot?.url || '') ||
                (slot.altEn || '') !== (staticSlot?.altEn || '') ||
                (slot.altFa || '') !== (staticSlot?.altFa || '');
              const isDataUrl = Boolean(slot.url?.startsWith('data:'));
              const draftUrl = urlDrafts[`slot:${id}`] !== undefined ? urlDrafts[`slot:${id}`] : slot.url || '';
              const fileLabel = slot.fileName || extractFileNameFromUrl(slot.url) || '';

              return (
                <div
                  key={id}
                  className="p-5 border rounded-sm flex flex-col gap-4"
                  style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold" style={{ color: 'var(--site-heading)' }}>
                        {slot.labelEn}
                      </h3>
                      <p className="text-xs mt-0.5" dir="rtl" style={{ color: 'var(--site-muted)' }}>
                        {slot.labelFa}
                      </p>
                      {slot.descriptionEn && (
                        <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                          {slot.descriptionEn}
                        </p>
                      )}
                    </div>
                    <span
                      className="text-[10px] font-mono-data uppercase tracking-wider px-2 py-0.5 border rounded-sm shrink-0"
                      style={{
                        borderColor: isModified ? 'var(--site-accent)' : 'var(--site-border)',
                        color: isModified ? 'var(--site-accent)' : 'var(--site-muted)',
                      }}
                    >
                      {isModified ? 'local override' : slot.url ? 'static file' : 'empty'}
                    </span>
                  </div>

                  {/* Preview Box */}
                  <div
                    className="aspect-[16/9] rounded-sm overflow-hidden border flex items-center justify-center"
                    style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface-alt)' }}
                  >
                    {slot.url && isSafeImageUrl(slot.url) ? (
                      <img
                        src={slot.url}
                        alt={slot.altEn || slot.labelEn}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full ${id === 'site_logo' || id === 'site_favicon' ? 'object-contain p-4' : 'object-cover'}`}
                      />
                    ) : (
                      <span className="text-xs" style={{ color: 'var(--site-muted)' }}>
                        No image assigned
                      </span>
                    )}
                  </div>

                  {fileLabel && (
                    <p className="text-[11px] font-mono-data truncate" style={{ color: 'var(--site-muted)' }}>
                      File: {fileLabel}
                      {isDataUrl ? ' (browser Data URL — download & move to src/assets/images/ to publish)' : ''}
                    </p>
                  )}

                  {/* URL / Path Editor */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={draftUrl}
                      onChange={(e) =>
                        setUrlDrafts((prev) => ({ ...prev, [`slot:${id}`]: e.target.value }))
                      }
                      placeholder="/src/assets/images/... or https://..."
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs border rounded-sm bg-transparent focus:outline-none"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await updateSlot(
                          id,
                          { url: draftUrl },
                          `Updated URL for ${id}`
                        );
                        setUrlDrafts((prev) => {
                          const next = { ...prev };
                          delete next[`slot:${id}`];
                          return next;
                        });
                        onNotify(`Saved URL for ${slot.labelEn}.`, 'success');
                      }}
                      className="px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85 shrink-0"
                      style={{ borderColor: 'var(--site-border)' }}
                    >
                      Apply
                    </button>
                  </div>

                  {/* Alt Texts */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={slot.altEn || ''}
                      onChange={(e) => void updateSlot(id, { altEn: e.target.value }, `Updated EN alt for ${id}`)}
                      placeholder="Alt text (EN)"
                      className="px-2.5 py-1.5 text-xs border rounded-sm bg-transparent focus:outline-none"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={slot.altFa || ''}
                      onChange={(e) => void updateSlot(id, { altFa: e.target.value }, `Updated FA alt for ${id}`)}
                      placeholder="متن جایگزین (فارسی)"
                      className="px-2.5 py-1.5 text-xs border rounded-sm bg-transparent focus:outline-none"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--site-border)' }}>
                    <label
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm cursor-pointer hover:opacity-85"
                      style={{ borderColor: 'var(--site-border)' }}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{busyKey === `slot:${id}` ? 'Processing…' : slot.url ? 'Replace' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*,.svg,.ico"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadFile({ kind: 'slot', id }, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPickerTarget({ kind: 'slot', id })}
                      className="px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85"
                      style={{ borderColor: 'var(--site-border)' }}
                    >
                      Library
                    </button>
                    {isDataUrl && (
                      <button
                        type="button"
                        onClick={() => downloadDataUrlAsFile(slot.url, fileLabel || `${id}.png`)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85"
                        style={{ borderColor: 'var(--site-border)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    )}
                    {slot.url && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateSlot(id, { url: '', fileName: '' }, `Removed image for ${id}`);
                          setUrlDrafts((prev) => {
                            const next = { ...prev };
                            delete next[`slot:${id}`];
                            return next;
                          });
                          onNotify(`Removed image from ${slot.labelEn}.`, 'success');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border rounded-sm hover:opacity-85"
                        style={{ borderColor: 'var(--site-border)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                    {isModified && (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = await resetSingleImageSlotOverride(id, actorId);
                          onChange(next);
                          setUrlDrafts((prev) => {
                            const copy = { ...prev };
                            delete copy[`slot:${id}`];
                            return copy;
                          });
                          onNotify(`Reset ${slot.labelEn} to static file.`, 'success');
                        }}
                        className="inline-flex items-center gap-1 ms-auto text-[11px] hover:underline"
                        style={{ color: 'var(--site-link)' }}
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* Independent Category Images */}
      <section className="space-y-4 pt-6 border-t" style={{ borderColor: 'var(--site-border)' }}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
              Category Images
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--site-muted)' }}>
              Optional thumbnails displayed beside Research Disciplines on the homepage and as the category banner inside /articles.
            </p>
          </div>
          <form onSubmit={(e) => void handleAddCategory(e)} className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name (EN)…"
              className="px-3 py-1.5 text-xs border rounded-sm bg-transparent focus:outline-none w-48"
              style={{ borderColor: 'var(--site-border)' }}
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85"
              style={{ borderColor: 'var(--site-border)' }}
            >
              Add Category
            </button>
          </form>
        </div>

        {allCategoryNames.length === 0 ? (
          <p className="text-xs py-4" style={{ color: 'var(--site-muted)' }}>
            No categories detected yet. Add one above or publish an article with a category.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {allCategoryNames.map((catName) => {
              const entry = config.categories?.[catName];
              const isDataUrl = Boolean(entry?.url?.startsWith('data:'));
              return (
                <div
                  key={catName}
                  className="p-4 border rounded-sm space-y-3"
                  style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold truncate" style={{ color: 'var(--site-heading)' }}>
                      {catName}
                    </h3>
                    {entry?.url && (
                      <span className="text-[10px] font-mono-data truncate max-w-[120px]" style={{ color: 'var(--site-muted)' }}>
                        {entry.fileName || extractFileNameFromUrl(entry.url)}
                      </span>
                    )}
                  </div>

                  <div
                    className="aspect-[16/9] rounded-sm overflow-hidden border flex items-center justify-center"
                    style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface-alt)' }}
                  >
                    {entry?.url && isSafeImageUrl(entry.url) ? (
                      <img
                        src={entry.url}
                        alt={entry.altEn || catName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs" style={{ color: 'var(--site-muted)' }}>
                        None
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-sm cursor-pointer hover:opacity-85"
                      style={{ borderColor: 'var(--site-border)' }}
                    >
                      <Upload className="w-3 h-3" />
                      <span>{busyKey === `cat:${catName}` ? 'Uploading…' : entry?.url ? 'Replace' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*,.svg"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadFile({ kind: 'category', name: catName }, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPickerTarget({ kind: 'category', name: catName })}
                      className="px-2.5 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85"
                      style={{ borderColor: 'var(--site-border)' }}
                    >
                      Library
                    </button>
                    {isDataUrl && entry?.url && (
                      <button
                        type="button"
                        onClick={() => downloadDataUrlAsFile(entry.url, entry.fileName || `${catName}.png`)}
                        className="px-2.5 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85"
                        style={{ borderColor: 'var(--site-border)' }}
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    )}
                    {entry && (
                      <button
                        type="button"
                        onClick={() => void removeCategoryEntry(catName)}
                        className="inline-flex items-center gap-1 ms-auto text-xs text-red-600 dark:text-red-400 hover:underline"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {pickerTarget && (
        <MediaPickerModal
          actorId={actorId}
          onClose={() => setPickerTarget(null)}
          onSelect={async (url, alt) => {
            if (pickerTarget.kind === 'slot') {
              await updateSlot(
                pickerTarget.id,
                {
                  url,
                  fileName: extractFileNameFromUrl(url),
                  altEn: config.slots[pickerTarget.id].altEn || alt || '',
                },
                `Selected library image for ${pickerTarget.id}`
              );
              setUrlDrafts((prev) => {
                const next = { ...prev };
                delete next[`slot:${pickerTarget.id}`];
                return next;
              });
              onNotify(`Assigned image to ${config.slots[pickerTarget.id].labelEn}.`, 'success');
            } else {
              await updateCategoryImage(
                pickerTarget.name,
                {
                  url,
                  fileName: extractFileNameFromUrl(url),
                  altEn: alt || pickerTarget.name,
                },
                `Selected library image for category: ${pickerTarget.name}`
              );
              onNotify(`Assigned image to category “${pickerTarget.name}”.`, 'success');
            }
            setPickerTarget(null);
          }}
        />
      )}
    </div>
  );
};
