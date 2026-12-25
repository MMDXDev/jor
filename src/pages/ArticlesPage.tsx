import { Search } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArticleCard } from '../components/ArticleCard';
import { PublicLayout } from '../components/PublicLayout';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { fetchPublishedArticles } from '../lib/db';
import { updateDocumentMeta } from '../lib/seo';
import type { ArticleRecord } from '../types';

export const ArticlesPage: React.FC = () => {
  const { settings, siteImages, lang, setActiveArticleTheme } = useApp();
  const articlesBanner = siteImages.slots.articles_banner;
  const ogDefaultSlot = siteImages.slots.seo_og_default;
  const [searchParams, setSearchParams] = useSearchParams();
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [queryText, setQueryText] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [yearFilter, setYearFilter] = useState<string>('all');

  const activeCategory = searchParams.get('category') || 'all';

  useEffect(() => {
    setActiveArticleTheme(null);
  }, [setActiveArticleTheme]);

  useEffect(() => {
    updateDocumentMeta({
      title:
        lang === 'fa'
          ? `همه مقالات – ${settings.siteNameFa}`
          : `All Articles – ${settings.siteNameEn}`,
      description:
        lang === 'fa'
          ? 'آرشیو کامل مقالات پژوهشی، جستارها و یادداشت‌های علمی دوزبانه.'
          : 'Complete archive of bilingual Persian and English research papers and essays.',
      lang,
      ogImage: articlesBanner?.url || ogDefaultSlot?.url || '',
    });
  }, [settings, lang, articlesBanner?.url, ogDefaultSlot?.url]);

  useEffect(() => {
    let active = true;
    fetchPublishedArticles(100)
      .then((rows) => {
        if (active) setArticles(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    articles.forEach((a) => map.set(a.category, a.categoryFa || a.category));
    return Array.from(map.entries());
  }, [articles]);

  const years = useMemo(() => {
    const set = new Set<string>();
    articles.forEach((a) => {
      if (a.publishDate && a.publishDate.length >= 4) {
        set.add(a.publishDate.slice(0, 4));
      }
    });
    return Array.from(set).sort().reverse();
  }, [articles]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = articles.filter((a) => {
      if (activeCategory !== 'all' && a.category !== activeCategory) return false;
      if (yearFilter !== 'all' && !a.publishDate?.startsWith(yearFilter)) return false;
      if (!q) return true;
      const hay = [
        a.en.title,
        a.en.subtitle,
        a.en.summary,
        a.fa.title,
        a.fa.subtitle,
        a.fa.summary,
        a.category,
        a.categoryFa || '',
        ...(a.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    return list.sort((a, b) =>
      sortOrder === 'newest'
        ? (b.publishDate || '').localeCompare(a.publishDate || '')
        : (a.publishDate || '').localeCompare(b.publishDate || '')
    );
  }, [articles, activeCategory, yearFilter, queryText, sortOrder]);

  const handleCategoryClick = (cat: string) => {
    const next = new URLSearchParams(searchParams);
    if (cat === 'all') next.delete('category');
    else next.set('category', cat);
    setSearchParams(next);
  };

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
        <header className="pb-10 border-b" style={{ borderColor: 'var(--site-border)' }}>
          {(() => {
            const activeCatImg =
              activeCategory !== 'all' ? siteImages.categories?.[activeCategory] : undefined;
            const bannerUrl = activeCatImg?.url || articlesBanner?.url || '';
            const bannerAlt = activeCatImg?.url
              ? lang === 'fa'
                ? activeCatImg.altFa || activeCategory
                : activeCatImg.altEn || activeCategory
              : lang === 'fa'
              ? articlesBanner?.altFa || 'بنر آرشیو مقالات'
              : articlesBanner?.altEn || 'Articles archive banner';
            if (!bannerUrl) return null;
            return (
              <div
                className="mb-8 overflow-hidden rounded-sm border max-h-[260px]"
                style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface-alt)' }}
              >
                <SafeImage
                  src={bannerUrl}
                  alt={bannerAlt}
                  className="w-full h-full max-h-[260px] object-cover"
                  hideWhenEmpty
                />
              </div>
            );
          })()}
          <h1 className="font-display text-4xl sm:text-5xl font-semibold mb-3" style={{ color: 'var(--site-heading)' }}>
            {lang === 'fa' ? 'آرشیو مقالات' : 'All Publications'}
          </h1>
          <p className="text-base sm:text-lg max-w-2xl" style={{ color: 'var(--site-muted)' }}>
            {lang === 'fa'
              ? 'پژوهش‌ها، جستارها و یادداشت‌های منتشرشده در هر دو زبان فارسی و انگلیسی.'
              : 'Research papers, essays, and archival notes available in both Persian and English.'}
          </p>
        </header>

        {/* Controls Bar */}
        <div className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b" style={{ borderColor: 'var(--site-border)' }}>
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-md border w-fit" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
            <button
              type="button"
              onClick={() => handleCategoryClick('all')}
              className="px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap"
              style={
                activeCategory === 'all'
                  ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                  : { color: 'var(--site-muted)' }
              }
            >
              {lang === 'fa' ? 'همه' : 'All'}
            </button>
            {categories.map(([cat, catFa]) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className="px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap"
                style={
                  activeCategory === cat
                    ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                    : { color: 'var(--site-muted)' }
                }
              >
                {lang === 'fa' ? catFa : cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center border rounded-sm px-3 py-1.5" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
              <Search className="w-3.5 h-3.5 me-2 opacity-50" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={lang === 'fa' ? 'فیلتر بر اساس عنوان یا برچسب...' : 'Filter title or tag...'}
                className="bg-transparent text-sm focus:outline-none w-48"
                style={{ color: 'var(--site-text)' }}
              />
            </div>

            {years.length > 0 && (
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filter by year"
                className="text-sm border rounded-sm px-3 py-1.5 focus:outline-none"
                style={{
                  borderColor: 'var(--site-border)',
                  backgroundColor: 'var(--site-surface)',
                  color: 'var(--site-text)',
                }}
              >
                <option value="all">{lang === 'fa' ? 'همه سال‌ها' : 'All years'}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
              aria-label="Sort order"
              className="text-sm border rounded-sm px-3 py-1.5 focus:outline-none"
              style={{
                borderColor: 'var(--site-border)',
                backgroundColor: 'var(--site-surface)',
                color: 'var(--site-text)',
              }}
            >
              <option value="newest">{lang === 'fa' ? 'جدیدترین' : 'Newest first'}</option>
              <option value="oldest">{lang === 'fa' ? 'قدیمی‌ترین' : 'Oldest first'}</option>
            </select>
          </div>
        </div>

        {/* Grid */}
        <div className="py-12">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-96 rounded-sm" style={{ backgroundColor: 'var(--site-surface-alt)' }} />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-lg font-medium mb-2" style={{ color: 'var(--site-heading)' }}>
                {lang === 'fa' ? 'مقاله‌ای با این مشخصات یافت نشد.' : 'No articles match these filters.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQueryText('');
                  setYearFilter('all');
                  handleCategoryClick('all');
                }}
                className="mt-3 text-sm font-medium underline underline-offset-4"
                style={{ color: 'var(--site-link)' }}
              >
                {lang === 'fa' ? 'پاک‌سازی فیلترها' : 'Reset filters'}
              </button>
            </div>
          ) : (
            <>
              <p className="text-xs font-mono-data mb-6" style={{ color: 'var(--site-muted)' }}>
                {filtered.length} {lang === 'fa' ? 'مقاله' : filtered.length === 1 ? 'article' : 'articles'}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {filtered.map((article) => (
                  <ArticleCard key={article.id} article={article} lang={lang} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
};
