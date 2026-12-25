import { Download, ExternalLink, Trash2, Upload, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { createMediaItem, exportArticleAsJson, saveArticle } from '../../lib/db';
import { DEFAULT_LIGHT_THEME } from '../../lib/defaults';
import { uploadImageToStorage } from '../../lib/storage';
import {
  estimateReadingTime,
  generateId,
  sanitizeArticleHtml,
  slugify,
  SLUG_REGEX,
} from '../../lib/validation';
import type { ArticleRecord, ArticleStatus } from '../../types';
import { MediaPickerModal } from './MediaPickerModal';
import { RichTextEditor } from './RichTextEditor';
import { ThemeCustomizer } from './ThemeCustomizer';

interface ArticleEditorModalProps {
  initial?: ArticleRecord | null;
  authorId: string;
  authorName: string;
  authorNameFa: string;
  onSaved: () => Promise<void>;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const ArticleEditorModal: React.FC<ArticleEditorModalProps> = ({
  initial,
  authorId,
  authorName,
  authorNameFa,
  onSaved,
  onClose,
  onNotify,
}) => {
  const isNew = !initial;
  const [tab, setTab] = useState<'content' | 'theme' | 'seo'>('content');
  const [editorLang, setEditorLang] = useState<'en' | 'fa'>('en');
  const [saving, setSaving] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [uploadingCover, setUploadingCover] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<Omit<ArticleRecord, 'createdAt' | 'updatedAt'>>(() =>
    initial
      ? {
          id: initial.id,
          slug: initial.slug,
          status: initial.status,
          featured: initial.featured,
          category: initial.category,
          categoryFa: initial.categoryFa || '',
          tags: initial.tags || [],
          coverImage: initial.coverImage || '',
          additionalImages: initial.additionalImages || [],
          references: initial.references || [],
          readingTime: initial.readingTime || 5,
          viewCount: initial.viewCount || 0,
          publishDate: initial.publishDate || new Date().toISOString().slice(0, 10),
          scheduledFor: initial.scheduledFor || '',
          authorId: initial.authorId || authorId,
          authorName: initial.authorName || authorName,
          authorNameFa: initial.authorNameFa || authorNameFa,
          en: {
            title: initial.en.title || '',
            subtitle: initial.en.subtitle || '',
            summary: initial.en.summary || '',
            content: initial.en.content || '',
            seoTitle: initial.en.seoTitle || '',
            seoDescription: initial.en.seoDescription || '',
            ogImage: initial.en.ogImage || '',
          },
          fa: {
            title: initial.fa.title || '',
            subtitle: initial.fa.subtitle || '',
            summary: initial.fa.summary || '',
            content: initial.fa.content || '',
            seoTitle: initial.fa.seoTitle || '',
            seoDescription: initial.fa.seoDescription || '',
            ogImage: initial.fa.ogImage || '',
          },
          theme: { ...DEFAULT_LIGHT_THEME, ...initial.theme },
        }
      : {
          id: generateId('art'),
          slug: '',
          status: 'draft',
          featured: false,
          category: 'Research',
          categoryFa: 'پژوهش',
          tags: [],
          coverImage: '',
          additionalImages: [],
          references: [],
          readingTime: 5,
          viewCount: 0,
          publishDate: new Date().toISOString().slice(0, 10),
          scheduledFor: '',
          authorId,
          authorName,
          authorNameFa,
          en: { title: '', subtitle: '', summary: '', content: '', seoTitle: '', seoDescription: '', ogImage: '' },
          fa: { title: '', subtitle: '', summary: '', content: '', seoTitle: '', seoDescription: '', ogImage: '' },
          theme: { ...DEFAULT_LIGHT_THEME },
        }
  );

  const [tagsInput, setTagsInput] = useState((form.tags || []).join(', '));
  const [referencesInput, setReferencesInput] = useState((form.references || []).join('\n'));

  const handleCoverFile = async (file: File) => {
    setErrorMsg('');
    setUploadingCover(0);
    try {
      const uploaded = await uploadImageToStorage(file, 'covers', setUploadingCover);
      await createMediaItem(
        {
          id: generateId('med'),
          name: file.name,
          url: uploaded.url,
          storagePath: uploaded.storagePath,
          folder: 'Covers',
          alt: form.en.title || file.name,
          contentType: uploaded.contentType,
          sizeBytes: uploaded.sizeBytes,
          uploadedBy: authorId,
        },
        authorId
      );
      setForm((prev) => ({ ...prev, coverImage: uploaded.url }));
      onNotify('Cover image loaded locally.', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(null);
    }
  };

  const handleSave = async (targetStatus?: ArticleStatus) => {
    setErrorMsg('');
    const finalTitle = form.en.title.trim() || form.fa.title.trim();
    if (!finalTitle) {
      setErrorMsg('Please enter at least an English or Persian title.');
      return;
    }

    let finalSlug = (form.slug || slugify(form.en.title) || slugify(form.id)).toLowerCase().trim();
    if (!SLUG_REGEX.test(finalSlug)) {
      finalSlug = slugify(finalSlug) || slugify(form.id);
    }

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 12);

    if (form.en.content.length > 200000 || form.fa.content.length > 200000) {
      setErrorMsg('Article content exceeds the 200,000 character limit.');
      return;
    }

    const status = targetStatus || form.status;
    if (status === 'scheduled' && !form.scheduledFor) {
      setErrorMsg('Please select a scheduled publication date.');
      return;
    }

    const parsedReferences = referencesInput
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const payload: Omit<ArticleRecord, 'createdAt' | 'updatedAt'> = {
      ...form,
      slug: finalSlug,
      status,
      category: (form.category || '').trim().slice(0, 80) || 'General',
      categoryFa: (form.categoryFa || '').trim().slice(0, 80),
      authorName: (form.authorName || '').trim().slice(0, 120),
      authorNameFa: (form.authorNameFa || '').trim().slice(0, 120),
      coverImage: (form.coverImage || '').trim().slice(0, form.coverImage?.startsWith('data:image/') ? 3 * 1024 * 1024 : 1000),
      tags: parsedTags,
      references: parsedReferences,
      readingTime: estimateReadingTime(form.en.content, form.fa.content),
      en: {
        ...form.en,
        title: form.en.title.trim().slice(0, 240),
        subtitle: form.en.subtitle.trim().slice(0, 400),
        summary: form.en.summary.trim().slice(0, 1200),
        content: sanitizeArticleHtml(form.en.content),
        seoTitle: (form.en.seoTitle || '').trim().slice(0, 200),
        seoDescription: (form.en.seoDescription || '').trim().slice(0, 400),
        ogImage: (form.en.ogImage || '').trim().slice(0, form.en.ogImage?.startsWith('data:image/') ? 3 * 1024 * 1024 : 1000),
      },
      fa: {
        ...form.fa,
        title: form.fa.title.trim().slice(0, 240),
        subtitle: form.fa.subtitle.trim().slice(0, 400),
        summary: form.fa.summary.trim().slice(0, 1200),
        content: sanitizeArticleHtml(form.fa.content),
        seoTitle: (form.fa.seoTitle || '').trim().slice(0, 200),
        seoDescription: (form.fa.seoDescription || '').trim().slice(0, 400),
        ogImage: (form.fa.ogImage || '').trim().slice(0, form.fa.ogImage?.startsWith('data:image/') ? 3 * 1024 * 1024 : 1000),
      },
    };

    setSaving(true);
    try {
      await saveArticle(payload, isNew, authorId);
      onNotify(
        status === 'published'
          ? 'Article published locally. Export JSON to save permanently in src/content/articles/.'
          : status === 'scheduled'
          ? 'Article scheduled locally.'
          : 'Draft saved locally.',
        'success'
      );
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save article.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ backgroundColor: 'var(--site-bg)', color: 'var(--site-text)' }}>
      {/* Top Action Bar */}
      <header
        className="px-5 sm:px-8 h-16 border-b flex items-center justify-between gap-4 shrink-0"
        style={{ backgroundColor: 'var(--site-surface)', borderColor: 'var(--site-border)' }}
      >
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="p-2 rounded-sm hover:opacity-75"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold truncate" style={{ color: 'var(--site-heading)' }}>
              {isNew ? 'New Bilingual Article' : form.en.title || form.fa.title || 'Edit Article'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const nowIso = new Date().toISOString();
              const slugVal = (form.slug || slugify(form.en.title) || slugify(form.id)).toLowerCase().trim();
              exportArticleAsJson({
                ...form,
                slug: slugVal,
                tags: tagsInput.split(',').map((t) => t.trim().slice(0, 60)).filter(Boolean).slice(0, 12),
                references: referencesInput.split('\n').map((l) => l.trim()).filter(Boolean),
                readingTime: estimateReadingTime(form.en.content, form.fa.content),
                en: { ...form.en, content: sanitizeArticleHtml(form.en.content) },
                fa: { ...form.fa, content: sanitizeArticleHtml(form.fa.content) },
                createdAt: initial?.createdAt || nowIso,
                updatedAt: nowIso,
              });
              onNotify('Article JSON exported. Save it in src/content/articles/.', 'success');
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-80"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          {!isNew && form.slug && (
            <a
              href={`/articles/${form.slug}?preview=true`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-80"
              style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Preview
            </a>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft')}
            className="px-3.5 py-2 text-xs font-medium border rounded-sm hover:opacity-85 disabled:opacity-50"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('published')}
            className="px-4 py-2 text-xs font-medium rounded-sm hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
          >
            {saving ? 'Saving…' : 'Publish'}
          </button>
        </div>
      </header>

      {/* Section Tabs */}
      <div
        className="px-5 sm:px-8 border-b flex items-center gap-6 text-sm shrink-0"
        style={{ backgroundColor: 'var(--site-surface)', borderColor: 'var(--site-border)' }}
      >
        {(
          [
            ['content', 'Bilingual Content'],
            ['theme', 'Article Theme'],
            ['seo', 'SEO & Metadata'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-3 border-b-2 transition-colors whitespace-nowrap ${
              tab === id ? 'font-semibold' : 'opacity-65 hover:opacity-100'
            }`}
            style={{
              borderColor: tab === id ? 'var(--site-accent)' : 'transparent',
              color: tab === id ? 'var(--site-heading)' : 'var(--site-text)',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="px-5 sm:px-8 py-2.5 text-xs text-red-600 dark:text-red-400 border-b" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
          {errorMsg}
        </div>
      )}

      {/* Main Editor Body */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-8">
        <div className="max-w-5xl mx-auto">
          {tab === 'content' && (
            <div className="space-y-8">
              {/* Language Switcher inside Editor */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="inline-flex items-center p-1 border rounded-sm" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                  <button
                    type="button"
                    onClick={() => setEditorLang('en')}
                    className="px-4 py-1.5 text-xs font-medium rounded-sm"
                    style={
                      editorLang === 'en'
                        ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                        : { color: 'var(--site-muted)' }
                    }
                  >
                    English Version (LTR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorLang('fa')}
                    className="px-4 py-1.5 text-xs font-medium rounded-sm"
                    style={
                      editorLang === 'fa'
                        ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                        : { color: 'var(--site-muted)' }
                    }
                  >
                    نسخه فارسی (RTL)
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))}
                  />
                  <span>Featured article on homepage</span>
                </label>
              </div>

              {/* Independent Localized Fields */}
              <div className="space-y-5" dir={editorLang === 'fa' ? 'rtl' : 'ltr'}>
                <input
                  type="text"
                  value={form[editorLang].title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setForm((p) => ({
                      ...p,
                      slug:
                        isNew && editorLang === 'en' && !p.slug
                          ? slugify(nextTitle)
                          : p.slug,
                      [editorLang]: { ...p[editorLang], title: nextTitle },
                    }));
                  }}
                  placeholder={editorLang === 'fa' ? 'عنوان فارسی مقاله...' : 'English article title...'}
                  className="w-full px-4 py-3 text-2xl font-display font-semibold border rounded-sm bg-transparent focus:outline-none"
                  style={{ borderColor: 'var(--site-border)', color: 'var(--site-heading)' }}
                />

                <input
                  type="text"
                  value={form[editorLang].subtitle}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      [editorLang]: { ...p[editorLang], subtitle: e.target.value },
                    }))
                  }
                  placeholder={editorLang === 'fa' ? 'زیرعنوان فارسی...' : 'English subtitle...'}
                  className="w-full px-4 py-2.5 text-base border rounded-sm bg-transparent focus:outline-none"
                  style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                />

                <textarea
                  rows={2}
                  value={form[editorLang].summary}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      [editorLang]: { ...p[editorLang], summary: e.target.value },
                    }))
                  }
                  placeholder={
                    editorLang === 'fa'
                      ? 'چکیده کوتاه فارسی برای نمایش در کارت‌های مقاله...'
                      : 'Concise English summary displayed on article cards...'
                  }
                  className="w-full px-4 py-2.5 text-sm border rounded-sm bg-transparent focus:outline-none resize-y"
                  style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                />

                <RichTextEditor
                  value={form[editorLang].content}
                  onChange={(html) =>
                    setForm((p) => ({
                      ...p,
                      [editorLang]: { ...p[editorLang], content: html },
                    }))
                  }
                  dir={editorLang === 'fa' ? 'rtl' : 'ltr'}
                  placeholder={
                    editorLang === 'fa'
                      ? 'متن کامل مقاله پژوهشی را اینجا بنویسید...'
                      : 'Compose the full English research paper here...'
                  }
                  actorId={authorId}
                  onUploadComplete={(url) =>
                    setForm((p) => ({
                      ...p,
                      additionalImages: [...(p.additionalImages || []), url].slice(0, 20),
                    }))
                  }
                />
              </div>

              {/* Cover Image & Shared Metadata */}
              <div className="pt-8 border-t grid grid-cols-1 md:grid-cols-2 gap-6" style={{ borderColor: 'var(--site-border)' }}>
                <div>
                  <p className="text-xs font-semibold mb-2" style={{ color: 'var(--site-heading)' }}>
                    Cover Image
                  </p>
                  <div
                    className="border border-dashed rounded-sm p-4 space-y-3"
                    style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleCoverFile(f);
                    }}
                  >
                    {form.coverImage && (
                      <div className="aspect-[16/9] overflow-hidden rounded-sm bg-[var(--site-surface-alt)]">
                        <img
                          src={form.coverImage}
                          alt="Cover preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <input
                      type="text"
                      value={form.coverImage}
                      onChange={(e) => setForm((p) => ({ ...p, coverImage: e.target.value }))}
                      placeholder="https://... or /src/assets/images/..."
                      className="w-full px-3 py-2 text-xs border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm"
                        style={{ borderColor: 'var(--site-border)' }}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingCover !== null ? `Processing ${uploadingCover}%` : 'Upload cover'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverPickerOpen(true)}
                        className="px-3 py-1.5 text-xs font-medium border rounded-sm"
                        style={{ borderColor: 'var(--site-border)' }}
                      >
                        Choose from library
                      </button>
                      {form.coverImage && (
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, coverImage: '' }))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border rounded-sm hover:opacity-85"
                          style={{ borderColor: 'var(--site-border)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove cover
                        </button>
                      )}
                    </div>
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/*,.svg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleCoverFile(f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <label className="block">
                      <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                        Author (EN)
                      </span>
                      <input
                        type="text"
                        value={form.authorName || ''}
                        onChange={(e) => setForm((p) => ({ ...p, authorName: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                        style={{ borderColor: 'var(--site-border)' }}
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                        Author (FA)
                      </span>
                      <input
                        type="text"
                        dir="rtl"
                        value={form.authorNameFa || ''}
                        onChange={(e) => setForm((p) => ({ ...p, authorNameFa: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                        style={{ borderColor: 'var(--site-border)' }}
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <label className="block">
                      <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                        Category (EN)
                      </span>
                      <input
                        type="text"
                        value={form.category}
                        onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                        style={{ borderColor: 'var(--site-border)' }}
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                        Category (FA)
                      </span>
                      <input
                        type="text"
                        dir="rtl"
                        value={form.categoryFa || ''}
                        onChange={(e) => setForm((p) => ({ ...p, categoryFa: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                        style={{ borderColor: 'var(--site-border)' }}
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                      Keywords / Tags (comma-separated, up to 12)
                    </span>
                    <input
                      type="text"
                      value={tagsInput}
                      onChange={(e) => setTagsInput(e.target.value)}
                      placeholder="architecture, acoustics, geometry"
                      className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                      <span>References / Sources (one citation per line)</span>
                      <span className="font-mono-data">
                        {referencesInput.split('\n').map((l) => l.trim()).filter(Boolean).length} item(s)
                      </span>
                    </span>
                    <textarea
                      rows={3}
                      value={referencesInput}
                      onChange={(e) => setReferencesInput(e.target.value)}
                      placeholder="Author, Title, Journal, Year — نویسنده، عنوان، نشریه، سال"
                      className="w-full px-3 py-2 text-xs border rounded-sm bg-transparent resize-y"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-4">
                    <label className="block">
                      <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                        Publication Date
                      </span>
                      <input
                        type="date"
                        value={form.publishDate}
                        onChange={(e) => setForm((p) => ({ ...p, publishDate: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                        style={{ borderColor: 'var(--site-border)' }}
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                        Status
                      </span>
                      <select
                        value={form.status}
                        onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as ArticleStatus }))}
                        className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                        style={{ borderColor: 'var(--site-border)' }}
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                        <option value="scheduled">Scheduled</option>
                      </select>
                    </label>
                  </div>

                  {form.status === 'scheduled' && (
                    <label className="block">
                      <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>
                        Scheduled Publish Date
                      </span>
                      <input
                        type="datetime-local"
                        value={form.scheduledFor || ''}
                        onChange={(e) => setForm((p) => ({ ...p, scheduledFor: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                        style={{ borderColor: 'var(--site-border)' }}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'theme' && (
            <ThemeCustomizer
              value={form.theme}
              onChange={(nextTheme) => setForm((p) => ({ ...p, theme: nextTheme }))}
              sampleTitle={form.en.title || form.fa.title || 'Untitled Research Essay'}
              sampleSummary={
                form.en.summary ||
                form.fa.summary ||
                'Header, navigation, progress bar, prose, links, cards, and footer all dynamically adopt this visual theme.'
              }
            />
          )}

          {tab === 'seo' && (
            <div className="space-y-8 max-w-3xl">
              <label className="block">
                <span className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--site-heading)' }}>
                  URL Slug (lowercase letters, digits, hyphens)
                </span>
                <div className="flex items-center border rounded-sm overflow-hidden" style={{ borderColor: 'var(--site-border)' }}>
                  <span className="px-3 py-2.5 text-xs font-mono-data opacity-60 border-e" style={{ borderColor: 'var(--site-border)' }}>
                    /articles/
                  </span>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
                    placeholder="geometry-of-quiet"
                    className="flex-1 px-3 py-2.5 text-sm font-mono-data bg-transparent focus:outline-none"
                  />
                </div>
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--site-heading)' }}>
                    English SEO Metadata
                  </h3>
                  <label className="block">
                    <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Meta Title</span>
                    <input
                      type="text"
                      value={form.en.seoTitle || ''}
                      onChange={(e) => setForm((p) => ({ ...p, en: { ...p.en, seoTitle: e.target.value } }))}
                      placeholder={form.en.title}
                      className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Meta Description</span>
                    <textarea
                      rows={3}
                      value={form.en.seoDescription || ''}
                      onChange={(e) => setForm((p) => ({ ...p, en: { ...p.en, seoDescription: e.target.value } }))}
                      placeholder={form.en.summary}
                      className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Open Graph Image URL</span>
                    <input
                      type="text"
                      value={form.en.ogImage || ''}
                      onChange={(e) => setForm((p) => ({ ...p, en: { ...p.en, ogImage: e.target.value } }))}
                      placeholder={form.coverImage}
                      className="w-full px-3 py-2 text-xs border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>
                </div>

                <div className="space-y-4" dir="rtl">
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--site-heading)' }}>
                    فراداده سئو فارسی
                  </h3>
                  <label className="block">
                    <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>عنوان سئو</span>
                    <input
                      type="text"
                      value={form.fa.seoTitle || ''}
                      onChange={(e) => setForm((p) => ({ ...p, fa: { ...p.fa, seoTitle: e.target.value } }))}
                      placeholder={form.fa.title}
                      className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>توضیحات متا</span>
                    <textarea
                      rows={3}
                      value={form.fa.seoDescription || ''}
                      onChange={(e) => setForm((p) => ({ ...p, fa: { ...p.fa, seoDescription: e.target.value } }))}
                      placeholder={form.fa.summary}
                      className="w-full px-3 py-2 text-sm border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>تصویر اشتراک‌گذاری (OG Image)</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={form.fa.ogImage || ''}
                      onChange={(e) => setForm((p) => ({ ...p, fa: { ...p.fa, ogImage: e.target.value } }))}
                      placeholder={form.coverImage}
                      className="w-full px-3 py-2 text-xs border rounded-sm bg-transparent"
                      style={{ borderColor: 'var(--site-border)' }}
                    />
                  </label>
                </div>
              </div>

              {/* Search Snippet Preview */}
              <div className="p-5 border rounded-sm" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                <p className="text-[11px] font-medium mb-2" style={{ color: 'var(--site-muted)' }}>
                  Search Result Preview
                </p>
                <p className="text-xs font-mono-data mb-1" style={{ color: 'var(--site-muted)' }}>
                  {window.location.origin}/articles/{form.slug || 'your-slug'}
                </p>
                <p className="text-lg font-medium mb-1" style={{ color: 'var(--site-link)' }}>
                  {form.en.seoTitle || form.en.title || 'Article Title'}
                </p>
                <p className="text-sm line-clamp-2" style={{ color: 'var(--site-muted)' }}>
                  {form.en.seoDescription || form.en.summary || 'Article meta description will appear here.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {coverPickerOpen && (
        <MediaPickerModal
          actorId={authorId}
          onClose={() => setCoverPickerOpen(false)}
          onSelect={(url) => {
            setForm((p) => ({ ...p, coverImage: url }));
            setCoverPickerOpen(false);
          }}
        />
      )}
    </div>
  );
};
