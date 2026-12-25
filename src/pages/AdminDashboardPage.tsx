import {
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Images,
  Inbox,
  LayoutDashboard,
  Palette,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminImagesPanel } from '../components/admin/AdminImagesPanel';
import { AdminMediaPanel } from '../components/admin/AdminMediaPanel';
import { AdminSettingsPanel } from '../components/admin/AdminSettingsPanel';
import { ArticleEditorModal } from '../components/admin/ArticleEditorModal';
import { ThemeCustomizer } from '../components/admin/ThemeCustomizer';
import { useApp } from '../context/AppContext';
import {
  exportAllArticlesAsJson,
  exportArticleAsJson,
  exportFullBackupAsJson,
  exportSettingsAsJson,
  exportSiteImagesAsJson,
  fetchActivityLogs,
  fetchAllArticlesAdmin,
  fetchContactMessages,
  fetchMediaItems,
  getArticleSourceInfo,
  getLocalSettingsDiffCount,
  getLocalSiteImagesDiffCount,
  importArticlesBatch,
  importFullBackupToLocal,
  removeArticle,
  removeContactMessage,
  renameCategoryAcrossArticles,
  saveArticle,
  saveSiteSettings,
  seedInitialDatabase,
  toggleMessageStatus,
} from '../lib/db';
import { generateRobotsTxt, generateSitemapXml } from '../lib/seo';
import {
  generateId,
  validateAndNormalizeImportedArticles,
  validateFullBackup,
} from '../lib/validation';
import type {
  ActivityLogRecord,
  ArticleRecord,
  ArticleThemeConfig,
  ContactMessageRecord,
  MediaItemRecord,
} from '../types';

type AdminSection =
  | 'overview'
  | 'articles'
  | 'themes'
  | 'images'
  | 'media'
  | 'settings'
  | 'seo'
  | 'inbox'
  | 'account';

const LOCAL_ACTOR_ID = 'local-author';

export const AdminDashboardPage: React.FC = () => {
  const {
    settings,
    setLocalSettings,
    siteImages,
    setLocalSiteImages,
    setActiveArticleTheme,
    notify,
  } = useApp();

  const [section, setSection] = useState<AdminSection>('overview');
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [media, setMedia] = useState<MediaItemRecord[]>([]);
  const [activity, setActivity] = useState<ActivityLogRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessageRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [editingArticle, setEditingArticle] = useState<ArticleRecord | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ArticleRecord | null>(null);

  const [articleSearch, setArticleSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'scheduled'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [siteThemeDraft, setSiteThemeDraft] = useState<ArticleThemeConfig>(settings.defaultTheme);
  const [savingTheme, setSavingTheme] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [importError, setImportError] = useState('');
  const [backupError, setBackupError] = useState('');
  const [editingCategory, setEditingCategory] = useState<{ oldEn: string; newEn: string; newFa: string } | null>(null);
  const [sourceInfo, setSourceInfo] = useState(() => getArticleSourceInfo());
  const importInputRef = useRef<HTMLInputElement>(null);
  const backupImportRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setActiveArticleTheme(null);
  }, [setActiveArticleTheme]);

  useEffect(() => {
    setSiteThemeDraft(settings.defaultTheme);
  }, [settings.defaultTheme]);

  const loadAll = useCallback(async () => {
    setLoadingData(true);
    try {
      const [arts, med, acts, msgs] = await Promise.all([
        fetchAllArticlesAdmin(100),
        fetchMediaItems(100),
        fetchActivityLogs(20),
        fetchContactMessages(50),
      ]);
      setArticles(arts);
      setMedia(med);
      setActivity(acts);
      setMessages(msgs);
      setSourceInfo(getArticleSourceInfo());
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load dashboard data.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const stats = useMemo(() => {
    const published = articles.filter((a) => a.status === 'published').length;
    const drafts = articles.filter((a) => a.status === 'draft').length;
    const scheduled = articles.filter((a) => a.status === 'scheduled').length;
    const views = articles.reduce((sum, a) => sum + (a.viewCount || 0), 0);
    const unread = messages.filter((m) => m.status === 'unread').length;
    return { total: articles.length, published, drafts, scheduled, views, unread };
  }, [articles, messages]);

  const categories = useMemo(
    () => Array.from(new Set(articles.map((a) => a.category).filter(Boolean))),
    [articles]
  );

  const filteredArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return articles.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (!q) return true;
      return [a.en.title, a.fa.title, a.slug, a.category].join(' ').toLowerCase().includes(q);
    });
  }, [articles, articleSearch, statusFilter, categoryFilter]);

  const categorySummary = useMemo(() => {
    const map = new Map<string, { name: string; nameFa: string; count: number }>();
    for (const art of articles) {
      const key = art.category || 'General';
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.nameFa && art.categoryFa) existing.nameFa = art.categoryFa;
      } else {
        map.set(key, { name: key, nameFa: art.categoryFa || '', count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [articles]);

  const sitemapXml = useMemo(
    () =>
      generateSitemapXml(
        window.location.origin,
        articles
          .filter((a) => a.status === 'published')
          .map((a) => ({ slug: a.slug, publishDate: a.publishDate }))
      ),
    [articles]
  );

  const robotsTxt = useMemo(
    () => generateRobotsTxt(window.location.origin),
    []
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedInitialDatabase(LOCAL_ACTOR_ID, settings.authorNameEn);
      notify('Local browser overrides cleared; reloaded static JSON files from src/content/articles/.', 'success');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reset failed.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleImportJson = async (file: File) => {
    setImportError('');
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('Selected file is not valid JSON.');
      }

      const result = validateAndNormalizeImportedArticles(
        parsed,
        settings.defaultTheme,
        settings.authorNameEn || 'Mohammad Pahlvani',
        settings.authorNameFa || 'محمد پهلوانی'
      );

      if (result.valid.length === 0) {
        const msg = result.errors.join(' ') || 'No valid articles found in JSON file.';
        setImportError(msg);
        notify(msg, 'error');
        return;
      }

      const { created, updated } = await importArticlesBatch(result.valid, LOCAL_ACTOR_ID);
      if (result.errors.length > 0) {
        setImportError(`Imported ${result.valid.length} article(s), skipped ${result.errors.length}: ${result.errors[0]}`);
      }
      notify(
        `Imported ${result.valid.length} article(s) (${created} new, ${updated} updated)${
          result.errors.length ? `, skipped ${result.errors.length} invalid` : ''
        }.`,
        'success'
      );
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import JSON file.';
      setImportError(msg);
      notify(msg, 'error');
    }
  };

  const handleImportFullBackup = async (file: File) => {
    setBackupError('');
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('Selected backup file is not valid JSON.');
      }

      const { payload, errors } = validateFullBackup(
        parsed,
        settings,
        siteImages,
        settings.authorNameEn || 'Mohammad Pahlvani',
        settings.authorNameFa || 'محمد پهلوانی'
      );

      if (!payload || errors.length > 0) {
        const msg = errors.slice(0, 3).join(' | ') || 'Invalid full backup JSON.';
        setBackupError(msg);
        notify('Full backup rejected — all existing local data was preserved.', 'error');
        return;
      }

      const summary = await importFullBackupToLocal(payload, LOCAL_ACTOR_ID);
      if (payload.siteSettings) setLocalSettings(payload.siteSettings);
      if (payload.siteImages) setLocalSiteImages(payload.siteImages);
      await loadAll();
      notify(
        `Backup imported safely: settings=${summary.settingsUpdated ? 'updated' : 'no'}, images=${summary.imagesUpdated ? 'updated' : 'no'}, articles=+${summary.articlesCreated}/~${summary.articlesUpdated}, media=+${summary.mediaAdded}.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import full backup.';
      setBackupError(msg);
      notify('Backup import failed — existing data was preserved.', 'error');
    }
  };

  const handleRenameCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const count = await renameCategoryAcrossArticles(
      editingCategory.oldEn,
      editingCategory.newEn,
      editingCategory.newFa,
      LOCAL_ACTOR_ID
    );
    if (count > 0) {
      notify(`Updated category on ${count} article(s) locally.`, 'success');
      if (categoryFilter === editingCategory.oldEn) {
        setCategoryFilter(editingCategory.newEn.trim());
      }
      await loadAll();
    }
    setEditingCategory(null);
  };

  const handleDuplicate = async (article: ArticleRecord) => {
    const copyId = generateId('art');
    const payload: Omit<ArticleRecord, 'createdAt' | 'updatedAt'> = {
      ...article,
      id: copyId,
      slug: `${article.slug}-copy-${Date.now().toString(36).slice(-4)}`.slice(0, 150),
      status: 'draft',
      featured: false,
      viewCount: 0,
      authorId: LOCAL_ACTOR_ID,
      en: { ...article.en, title: `${article.en.title} (Copy)` },
      fa: { ...article.fa, title: article.fa.title ? `${article.fa.title} (کپی)` : '' },
    };
    await saveArticle(payload, true, LOCAL_ACTOR_ID);
    notify('Article duplicated as local draft.', 'success');
    await loadAll();
  };

  const handleToggleStatus = async (article: ArticleRecord) => {
    const nextStatus = article.status === 'published' ? 'draft' : 'published';
    const { createdAt, updatedAt, ...rest } = article;
    await saveArticle({ ...rest, status: nextStatus }, false, LOCAL_ACTOR_ID);
    notify(`Article marked as ${nextStatus} locally.`, 'success');
    await loadAll();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await removeArticle(deleteTarget.id, deleteTarget.en.title || deleteTarget.fa.title, LOCAL_ACTOR_ID);
    setDeleteTarget(null);
    notify('Article removed locally. Delete its JSON file from src/content/articles/ to remove permanently.', 'success');
    await loadAll();
  };

  const handleSaveSiteTheme = async () => {
    setSavingTheme(true);
    try {
      const { updatedAt, ...rest } = settings;
      const next = { ...rest, defaultTheme: siteThemeDraft, defaultAppearance: siteThemeDraft.appearance };
      await saveSiteSettings(next, LOCAL_ACTOR_ID);
      setLocalSettings({ ...settings, ...next });
      notify('Default website theme saved locally.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save theme.', 'error');
    } finally {
      setSavingTheme(false);
    }
  };

  const handleDownloadSitemap = () => {
    const blob = new Blob([sitemapXml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadRobots = () => {
    const blob = new Blob([robotsTxt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'robots.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'articles', label: 'Articles', icon: <FileText className="w-4 h-4" /> },
    { id: 'themes', label: 'Themes', icon: <Palette className="w-4 h-4" /> },
    { id: 'images', label: 'Site Images', icon: <Images className="w-4 h-4" /> },
    { id: 'media', label: 'Media Library', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'settings', label: 'Site Settings', icon: <Settings className="w-4 h-4" /> },
    { id: 'seo', label: 'SEO & Sitemap', icon: <Globe className="w-4 h-4" /> },
    {
      id: 'inbox',
      label: stats.unread > 0 ? `Inbox (${stats.unread})` : 'Inbox',
      icon: <Inbox className="w-4 h-4" />,
    },
    { id: 'account', label: 'Local Mode', icon: <Shield className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row" dir="ltr" style={{ backgroundColor: 'var(--site-bg)', color: 'var(--site-text)' }}>
      {/* Sidebar */}
      <aside
        className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-e flex flex-col"
        style={{ backgroundColor: 'var(--site-surface)', borderColor: 'var(--site-border)' }}
      >
        <div className="px-6 h-16 border-b flex items-center justify-between" style={{ borderColor: 'var(--site-border)' }}>
          <Link to="/" className="font-display text-lg font-semibold truncate" style={{ color: 'var(--site-heading)' }}>
            {settings.siteNameEn}
          </Link>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible flex-1">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 text-sm rounded-sm transition-colors whitespace-nowrap shrink-0 text-start ${
                  active ? 'font-semibold' : 'opacity-75 hover:opacity-100'
                }`}
                style={
                  active
                    ? { backgroundColor: 'var(--site-surface-alt)', color: 'var(--site-heading)' }
                    : { color: 'var(--site-text)' }
                }
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex flex-col gap-2 p-4 border-t text-xs" style={{ borderColor: 'var(--site-border)' }}>
          <Link to="/" className="inline-flex items-center gap-2 py-1.5 hover:underline" style={{ color: 'var(--site-link)' }}>
            <ExternalLink className="w-3.5 h-3.5" />
            View public site
          </Link>
          <button
            type="button"
            onClick={() => exportSettingsAsJson(settings)}
            className="inline-flex items-center gap-2 py-1.5 opacity-75 hover:opacity-100 text-start"
          >
            <Download className="w-3.5 h-3.5" />
            Export site-settings.json
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="h-16 px-6 sm:px-8 border-b flex items-center justify-between gap-4" style={{ backgroundColor: 'var(--site-surface)', borderColor: 'var(--site-border)' }}>
          <span className="text-xs" style={{ color: 'var(--site-muted)' }}>
            Editorial Studio / <strong style={{ color: 'var(--site-heading)' }}>{navItems.find((n) => n.id === section)?.label}</strong>
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingArticle(null);
                setEditorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-sm whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              New Article
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 max-w-6xl">
          {loadingData && articles.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--site-muted)' }}>
              Loading local articles…
            </p>
          ) : section === 'overview' ? (
            <div className="space-y-10">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                    Dashboard Overview
                  </h1>
                  <p className="text-sm mt-1" style={{ color: 'var(--site-muted)' }}>
                    Static local files loaded from src/content/articles/ with optional browser-local edits.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeed}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-sm hover:opacity-85 disabled:opacity-50"
                  style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                >
                  <Database className="w-3.5 h-3.5" />
                  {seeding ? 'Resetting…' : 'Reset Local Overrides'}
                </button>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border rounded-sm divide-y lg:divide-y-0 lg:divide-x" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                {[
                  { label: 'Total Articles', value: stats.total },
                  { label: 'Published', value: stats.published },
                  { label: 'Drafts & Scheduled', value: stats.drafts + stats.scheduled },
                  { label: 'Total Views', value: stats.views.toLocaleString() },
                ].map((kpi) => (
                  <div key={kpi.label} className="p-6" style={{ borderColor: 'var(--site-border)' }}>
                    <p className="text-xs mb-2" style={{ color: 'var(--site-muted)' }}>
                      {kpi.label}
                    </p>
                    <p className="font-display text-3xl font-semibold font-mono-data" style={{ color: 'var(--site-heading)' }}>
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Recent Activity & Quick Articles */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
                      Publications
                    </h2>
                    <button type="button" onClick={() => setSection('articles')} className="text-xs hover:underline" style={{ color: 'var(--site-link)' }}>
                      Manage all
                    </button>
                  </div>
                  <div className="border rounded-sm overflow-hidden" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                    {articles.length === 0 ? (
                      <div className="p-8 text-center text-sm" style={{ color: 'var(--site-muted)' }}>
                        No articles yet. Create one, import a JSON file, or click “Reset Local Overrides” above.
                      </div>
                    ) : (
                      <div className="divide-y" style={{ borderColor: 'var(--site-border)' }}>
                        {articles.slice(0, 5).map((art) => (
                          <div key={art.id} className="p-4 flex items-center justify-between gap-4" style={{ borderColor: 'var(--site-border)' }}>
                            <div className="min-w-0 flex items-center gap-3">
                              <span
                                className="w-2.5 h-8 rounded-sm shrink-0"
                                style={{ backgroundColor: art.theme?.accentColor || 'var(--site-accent)' }}
                                title="Article theme accent"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate" style={{ color: 'var(--site-heading)' }}>
                                  {art.en.title || art.fa.title}
                                </p>
                                <p className="text-xs" style={{ color: 'var(--site-muted)' }}>
                                  {art.category} · {art.status} · {(art.viewCount || 0).toLocaleString()} views
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingArticle(art);
                                setEditorOpen(true);
                              }}
                              className="text-xs font-medium hover:underline shrink-0"
                              style={{ color: 'var(--site-link)' }}
                            >
                              Edit
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <h2 className="font-display text-lg font-semibold mb-4" style={{ color: 'var(--site-heading)' }}>
                    Recent Activity
                  </h2>
                  <div className="border rounded-sm divide-y" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                    {activity.length === 0 ? (
                      <div className="p-8 text-center text-sm" style={{ color: 'var(--site-muted)' }}>
                        No editorial activity logged yet.
                      </div>
                    ) : (
                      activity.slice(0, 8).map((log) => (
                        <div key={log.id} className="p-3.5 text-xs" style={{ borderColor: 'var(--site-border)' }}>
                          <p className="font-medium" style={{ color: 'var(--site-heading)' }}>
                            {log.action}
                          </p>
                          <p className="truncate mt-0.5" style={{ color: 'var(--site-muted)' }}>
                            {log.targetTitle}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : section === 'articles' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                  Article Management
                </h1>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center border rounded-sm px-2.5 py-1.5" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                    <Search className="w-3.5 h-3.5 me-2 opacity-50" />
                    <input
                      type="search"
                      value={articleSearch}
                      onChange={(e) => setArticleSearch(e.target.value)}
                      placeholder="Search title or slug…"
                      className="text-xs bg-transparent focus:outline-none w-40"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                    className="text-xs border rounded-sm px-2.5 py-1.5 bg-transparent"
                    style={{ borderColor: 'var(--site-border)' }}
                  >
                    <option value="all">All statuses</option>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="text-xs border rounded-sm px-2.5 py-1.5 bg-transparent"
                    style={{ borderColor: 'var(--site-border)' }}
                  >
                    <option value="all">All categories</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85 whitespace-nowrap"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportAllArticlesAsJson(articles, settings.siteNameEn);
                      notify(`Exported ${articles.length} article(s) to nashr-articles.json`, 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm hover:opacity-85 whitespace-nowrap"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export All
                  </button>
                  <input
                    ref={importInputRef}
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

              {importError && (
                <div
                  className="px-4 py-3 text-xs border rounded-sm text-red-600 dark:text-red-400"
                  style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
                  role="alert"
                >
                  {importError}
                </div>
              )}

              {sourceInfo.totalPendingChanges > 0 && (
                <div
                  className="px-4 py-3 text-xs border rounded-sm flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: 'var(--site-accent)', backgroundColor: 'var(--site-surface)' }}
                >
                  <span style={{ color: 'var(--site-text)' }}>
                    <strong>{sourceInfo.totalPendingChanges}</strong> unsynced browser change(s). Export{' '}
                    <code>nashr-articles.json</code> and run <code>npm run articles:import -- nashr-articles.json</code>{' '}
                    before rebuilding to publish for all visitors.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      exportAllArticlesAsJson(articles, settings.siteNameEn);
                      notify(`Exported ${articles.length} article(s) to nashr-articles.json`, 'success');
                    }}
                    className="underline font-medium shrink-0"
                    style={{ color: 'var(--site-link)' }}
                  >
                    Export All JSON
                  </button>
                </div>
              )}

              <div className="border rounded-sm overflow-x-auto" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-xs text-start" style={{ borderColor: 'var(--site-border)', color: 'var(--site-muted)' }}>
                      <th className="py-3 px-4 font-medium text-start">Title</th>
                      <th className="py-3 px-4 font-medium text-start">Category</th>
                      <th className="py-3 px-4 font-medium text-start">Status</th>
                      <th className="py-3 px-4 font-medium text-end">Views</th>
                      <th className="py-3 px-4 font-medium text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--site-border)' }}>
                    {filteredArticles.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-sm" style={{ color: 'var(--site-muted)' }}>
                          No articles found.
                        </td>
                      </tr>
                    ) : (
                      filteredArticles.map((art) => (
                        <tr key={art.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <span
                                className="w-2 h-7 rounded-sm shrink-0"
                                style={{ backgroundColor: art.theme?.accentColor || 'var(--site-accent)' }}
                              />
                              <div>
                                <p className="font-medium" style={{ color: 'var(--site-heading)' }}>
                                  {art.en.title || art.fa.title}
                                </p>
                                <p className="text-xs font-mono-data" style={{ color: 'var(--site-muted)' }}>
                                  /{art.slug}
                                  {sourceInfo.byId[art.id] === 'local'
                                    ? ' · local draft'
                                    : sourceInfo.byId[art.id] === 'modified'
                                    ? ' · modified locally'
                                    : ' · static file'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs" style={{ color: 'var(--site-muted)' }}>
                            {art.category}
                          </td>
                          <td className="py-3.5 px-4 text-xs capitalize">
                            {art.status}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-end font-mono-data">
                            {(art.viewCount || 0).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-end">
                            <div className="inline-flex items-center gap-3 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingArticle(art);
                                  setEditorOpen(true);
                                }}
                                className="hover:underline font-medium"
                                style={{ color: 'var(--site-link)' }}
                              >
                                Edit
                              </button>
                              <a
                                href={`/articles/${art.slug}?preview=true`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:underline"
                                style={{ color: 'var(--site-muted)' }}
                              >
                                Preview
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(art)}
                                className="hover:underline"
                                style={{ color: 'var(--site-muted)' }}
                              >
                                {art.status === 'published' ? 'Unpublish' : 'Publish'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  exportArticleAsJson(art);
                                  notify(`Exported ${art.slug}.json`, 'success');
                                }}
                                title="Export JSON"
                                className="opacity-70 hover:opacity-100"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDuplicate(art)}
                                title="Duplicate"
                                className="opacity-70 hover:opacity-100"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(art)}
                                title="Delete"
                                className="text-red-600 dark:text-red-400 hover:opacity-75"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Category Management */}
              {categorySummary.length > 0 && (
                <div className="pt-4 space-y-3">
                  <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
                    Categories
                  </h2>
                  <div className="border rounded-sm divide-y" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                    {categorySummary.map((cat) => (
                      <div key={cat.name} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs" style={{ borderColor: 'var(--site-border)' }}>
                        {editingCategory?.oldEn === cat.name ? (
                          <form onSubmit={(e) => void handleRenameCategory(e)} className="flex flex-wrap items-center gap-2 w-full">
                            <input
                              type="text"
                              required
                              value={editingCategory.newEn}
                              onChange={(e) => setEditingCategory({ ...editingCategory, newEn: e.target.value })}
                              placeholder="Category (EN)"
                              className="px-2.5 py-1.5 border rounded-sm bg-transparent"
                              style={{ borderColor: 'var(--site-border)' }}
                            />
                            <input
                              type="text"
                              dir="rtl"
                              value={editingCategory.newFa}
                              onChange={(e) => setEditingCategory({ ...editingCategory, newFa: e.target.value })}
                              placeholder="دسته‌بندی (FA)"
                              className="px-2.5 py-1.5 border rounded-sm bg-transparent"
                              style={{ borderColor: 'var(--site-border)' }}
                            />
                            <button
                              type="submit"
                              className="px-3 py-1.5 rounded-sm font-medium"
                              style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCategory(null)}
                              className="px-2.5 py-1.5 border rounded-sm"
                              style={{ borderColor: 'var(--site-border)' }}
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setCategoryFilter(categoryFilter === cat.name ? 'all' : cat.name)}
                                className="font-medium hover:underline"
                                style={{ color: 'var(--site-heading)' }}
                              >
                                {cat.name}
                              </button>
                              {cat.nameFa && (
                                <span dir="rtl" style={{ color: 'var(--site-muted)' }}>
                                  {cat.nameFa}
                                </span>
                              )}
                              <span className="font-mono-data" style={{ color: 'var(--site-muted)' }}>
                                ({cat.count})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingCategory({ oldEn: cat.name, newEn: cat.name, newFa: cat.nameFa })}
                              className="hover:underline"
                              style={{ color: 'var(--site-link)' }}
                            >
                              Rename
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : section === 'themes' ? (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--site-border)' }}>
                <div>
                  <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                    Theme Management
                  </h1>
                  <p className="text-sm mt-1" style={{ color: 'var(--site-muted)' }}>
                    Customize the default website palette. Individual article themes are edited inside each article’s Theme tab.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingTheme}
                  onClick={() => void handleSaveSiteTheme()}
                  className="px-5 py-2.5 text-xs font-medium rounded-sm disabled:opacity-50"
                  style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
                >
                  {savingTheme ? 'Saving…' : 'Save Default Theme'}
                </button>
              </div>

              <ThemeCustomizer value={siteThemeDraft} onChange={setSiteThemeDraft} />

              <div className="pt-8 border-t" style={{ borderColor: 'var(--site-border)' }}>
                <h2 className="font-display text-lg font-semibold mb-4" style={{ color: 'var(--site-heading)' }}>
                  Individual Article Themes
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {articles.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => {
                        setEditingArticle(art);
                        setEditorOpen(true);
                      }}
                      className="p-4 border rounded-sm text-start transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: art.theme?.backgroundColor || 'var(--site-surface)',
                        borderColor: art.theme?.borderColor || 'var(--site-border)',
                        color: art.theme?.headingColor || 'var(--site-heading)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 mb-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: art.theme?.primaryColor }} />
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: art.theme?.accentColor }} />
                        <span className="text-[11px] ms-auto opacity-75">{art.theme?.appearance}</span>
                      </div>
                      <p className="font-display text-sm font-semibold truncate">{art.en.title || art.fa.title}</p>
                      <p className="text-[11px] mt-1 opacity-75">Edit article theme →</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : section === 'images' ? (
            <AdminImagesPanel
              config={siteImages}
              categories={categories}
              actorId={LOCAL_ACTOR_ID}
              onChange={(next) => setLocalSiteImages(next)}
              onRefresh={loadAll}
              onNotify={notify}
            />
          ) : section === 'media' ? (
            <AdminMediaPanel
              items={media}
              actorId={LOCAL_ACTOR_ID}
              onRefresh={loadAll}
              onNotify={notify}
            />
          ) : section === 'settings' ? (
            <AdminSettingsPanel
              initialSettings={settings}
              actorId={LOCAL_ACTOR_ID}
              onSaved={(next) => setLocalSettings(next)}
              onNotify={notify}
              onOpenImagesTab={() => setSection('images')}
            />
          ) : section === 'seo' ? (
            <div className="space-y-8 max-w-4xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--site-border)' }}>
                <div>
                  <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                    SEO &amp; Sitemap
                  </h1>
                  <p className="text-sm mt-1" style={{ color: 'var(--site-muted)' }}>
                    Review article slugs, meta titles, and export an up-to-date sitemap.xml.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadRobots}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-sm hover:opacity-85"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download robots.txt
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSitemap}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-sm"
                    style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download sitemap.xml
                  </button>
                </div>
              </div>

              <div className="border rounded-sm divide-y" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                {articles.map((art) => (
                  <div key={art.id} className="p-4 flex items-center justify-between gap-4" style={{ borderColor: 'var(--site-border)' }}>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: 'var(--site-heading)' }}>
                        {art.en.seoTitle || art.en.title}
                      </p>
                      <p className="text-xs font-mono-data truncate mt-0.5" style={{ color: 'var(--site-muted)' }}>
                        /articles/{art.slug} · {art.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArticle(art);
                        setEditorOpen(true);
                      }}
                      className="text-xs font-medium hover:underline shrink-0"
                      style={{ color: 'var(--site-link)' }}
                    >
                      Edit SEO
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h2 className="text-sm font-semibold mb-2" style={{ color: 'var(--site-heading)' }}>
                    Generated sitemap.xml (published only)
                  </h2>
                  <pre
                    className="p-4 border rounded-sm text-xs font-mono-data overflow-x-auto"
                    style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
                  >
                    {sitemapXml}
                  </pre>
                </div>
                <div>
                  <h2 className="text-sm font-semibold mb-2" style={{ color: 'var(--site-heading)' }}>
                    Generated robots.txt
                  </h2>
                  <pre
                    className="p-4 border rounded-sm text-xs font-mono-data overflow-x-auto"
                    style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
                  >
                    {robotsTxt}
                  </pre>
                </div>
              </div>
            </div>
          ) : section === 'inbox' ? (
            <div className="space-y-6 max-w-4xl">
              <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                Correspondence Inbox
              </h1>
              {messages.length === 0 ? (
                <p className="text-sm py-12" style={{ color: 'var(--site-muted)' }}>
                  No inquiries received yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="p-5 border rounded-sm space-y-2.5"
                      style={{
                        borderColor: msg.status === 'unread' ? 'var(--site-accent)' : 'var(--site-border)',
                        backgroundColor: 'var(--site-surface)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold" style={{ color: 'var(--site-heading)' }}>
                            {msg.subject}
                          </p>
                          <p className="text-xs" style={{ color: 'var(--site-muted)' }}>
                            {msg.name} · {msg.email} · {msg.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              await toggleMessageStatus(msg.id, msg.status === 'unread' ? 'read' : 'unread');
                              await loadAll();
                            }}
                            className="hover:underline"
                            style={{ color: 'var(--site-link)' }}
                          >
                            Mark {msg.status === 'unread' ? 'read' : 'unread'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await removeContactMessage(msg.id);
                              await loadAll();
                            }}
                            className="text-red-600 dark:text-red-400 hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--site-text)' }}>
                        {msg.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6 max-w-xl">
              <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                Local Static Mode
              </h1>
              <div className="p-6 border rounded-sm space-y-3" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                <p className="text-xs font-medium" style={{ color: 'var(--site-accent)' }}>No Backend / No Authentication</p>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                  Nashr Journal runs completely without Firebase, cloud databases, or paid services. There is no login gate or fake authentication here. Edits made inside this studio are stored locally in this browser’s localStorage.
                </p>
              </div>

              <div className="p-6 border rounded-sm space-y-3" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
                  Static Publishing Workflow (All Visitors)
                </h2>
                <ol className="list-decimal list-inside space-y-2 text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                  <li>Write or edit articles, settings, bio, author info, and images inside this studio.</li>
                  <li>Preview changes locally — everything stays safe in <code>localStorage</code> until published.</li>
                  <li>Click <strong>Export Full Backup</strong> to download <code>nashr-full-backup.json</code> (settings + images + all articles + media), or export each JSON file individually.</li>
                  <li>Sync into the repository with <code>npm run data:import -- nashr-full-backup.json</code> (add <code>--dry-run</code> to verify first) — existing articles are never deleted.</li>
                  <li>Commit &amp; push the updated files in <code>src/content/</code> (and any images in <code>src/assets/images/</code>) to GitHub, then rebuild with <code>npm run build</code>.</li>
                </ol>
                {(() => {
                  const settingsDiffs = getLocalSettingsDiffCount();
                  const imagesDiffs = getLocalSiteImagesDiffCount();
                  if (sourceInfo.totalPendingChanges === 0 && settingsDiffs === 0 && imagesDiffs === 0) {
                    return null;
                  }
                  return (
                    <p className="text-xs pt-2" style={{ color: 'var(--site-accent)' }}>
                      Pending local overrides: {sourceInfo.localOnlyCount} new / {sourceInfo.modifiedCount} modified / {sourceInfo.deletedStaticCount} hidden article(s) · {settingsDiffs} setting field(s) · {imagesDiffs} image slot(s).
                    </p>
                  );
                })()}
                {backupError && (
                  <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                    {backupError}
                  </p>
                )}
                <div className="pt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      exportFullBackupAsJson({ settings, siteImages, articles });
                      notify('Exported nashr-full-backup.json (settings, images, articles, and local media).', 'success');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-sm hover:opacity-90"
                    style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Full Backup (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => backupImportRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-sm hover:opacity-85"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import Full Backup
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportAllArticlesAsJson(articles, settings.siteNameEn);
                      notify(`Exported ${articles.length} article(s) to nashr-articles.json`, 'success');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-sm hover:opacity-85"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export All Articles (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSettingsAsJson(settings)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-sm hover:opacity-85"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export site-settings.json
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSiteImagesAsJson(siteImages)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-sm hover:opacity-85"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export site-images.json
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSeed()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border rounded-sm hover:opacity-85"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    <Database className="w-3.5 h-3.5" />
                    Reset Local Overrides
                  </button>
                  <input
                    ref={backupImportRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImportFullBackup(f);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {editorOpen && (
        <ArticleEditorModal
          initial={editingArticle}
          authorId={LOCAL_ACTOR_ID}
          authorName={settings.authorNameEn || 'Mohammad Pahlvani'}
          authorNameFa={settings.authorNameFa || 'محمد پهلوانی'}
          onSaved={loadAll}
          onClose={() => setEditorOpen(false)}
          onNotify={notify}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="max-w-sm w-full p-6 border rounded-sm" style={{ backgroundColor: 'var(--site-surface)', borderColor: 'var(--site-border)' }}>
            <h3 className="font-display text-lg font-semibold mb-2" style={{ color: 'var(--site-heading)' }}>
              Delete article?
            </h3>
            <p className="text-sm mb-5" style={{ color: 'var(--site-muted)' }}>
              This hides “{deleteTarget.en.title || deleteTarget.fa.title}” locally in this browser. To delete it permanently, also remove its JSON file from src/content/articles/.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-xs font-medium border rounded-sm" style={{ borderColor: 'var(--site-border)' }}>
                Cancel
              </button>
              <button type="button" onClick={() => void handleConfirmDelete()} className="px-4 py-2 text-xs font-medium rounded-sm bg-red-600 text-white">
                Delete Locally
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
