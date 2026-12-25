import { Search } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArticleCard } from '../components/ArticleCard';
import { PublicLayout } from '../components/PublicLayout';
import { useApp } from '../context/AppContext';
import { fetchPublishedArticles } from '../lib/db';
import { updateDocumentMeta } from '../lib/seo';
import { stripHtml } from '../lib/validation';
import type { ArticleRecord } from '../types';

export const SearchPage: React.FC = () => {
  const { settings, siteImages, lang, setActiveArticleTheme } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [inputValue, setInputValue] = useState(initialQuery);
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveArticleTheme(null);
  }, [setActiveArticleTheme]);

  useEffect(() => {
    setInputValue(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    updateDocumentMeta({
      title:
        lang === 'fa'
          ? `جستجو – ${settings.siteNameFa}`
          : `Search – ${settings.siteNameEn}`,
      description:
        lang === 'fa'
          ? 'جستجو در عنوان، متن کامل، دسته‌بندی و کلیدواژه‌های مقالات.'
          : 'Search across article titles, full text, categories, and keywords.',
      lang,
      ogImage: siteImages.slots.seo_og_default?.url || '',
    });
  }, [settings, lang, siteImages.slots.seo_og_default?.url]);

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

  const term = (searchParams.get('q') || '').trim().toLowerCase();

  const results = useMemo(() => {
    if (!term) return articles;
    return articles.filter((a) => {
      const hay = [
        a.en.title,
        a.en.subtitle,
        a.en.summary,
        stripHtml(a.en.content || ''),
        a.fa.title,
        a.fa.subtitle,
        a.fa.summary,
        stripHtml(a.fa.content || ''),
        a.category,
        a.categoryFa || '',
        ...(a.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(term);
    });
  }, [articles, term]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (inputValue.trim()) next.set('q', inputValue.trim());
    setSearchParams(next);
  };

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-12">
        <div className="max-w-2xl mb-12">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold mb-4" style={{ color: 'var(--site-heading)' }}>
            {lang === 'fa' ? 'جستجو در آرشیو' : 'Search the Archive'}
          </h1>
          <form
            onSubmit={handleSubmit}
            className="flex items-center border rounded-sm overflow-hidden"
            style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
          >
            <Search className="w-5 h-5 ms-4 opacity-50 shrink-0" />
            <input
              type="search"
              autoFocus
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                lang === 'fa'
                  ? 'عنوان، محتوا، دسته‌بندی یا کلیدواژه...'
                  : 'Search title, full text, category, or keyword...'
              }
              className="w-full px-4 py-3.5 text-base bg-transparent focus:outline-none"
              style={{ color: 'var(--site-text)' }}
            />
            <button
              type="submit"
              className="px-6 py-3.5 text-sm font-medium shrink-0"
              style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
            >
              {lang === 'fa' ? 'جستجو' : 'Search'}
            </button>
          </form>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 rounded-sm" style={{ backgroundColor: 'var(--site-surface-alt)' }} />
            ))}
          </div>
        ) : (
          <>
            <p className="text-sm mb-8" style={{ color: 'var(--site-muted)' }}>
              {term
                ? lang === 'fa'
                  ? `${results.length} نتیجه برای «${searchParams.get('q')}»`
                  : `${results.length} result${results.length === 1 ? '' : 's'} for “${searchParams.get('q')}”`
                : lang === 'fa'
                ? `نمایش همه ${results.length} مقاله منتشرشده`
                : `Showing all ${results.length} published articles`}
            </p>
            {results.length === 0 ? (
              <div className="py-16 border-t" style={{ borderColor: 'var(--site-border)' }}>
                <p className="text-base" style={{ color: 'var(--site-muted)' }}>
                  {lang === 'fa'
                    ? 'هیچ مقاله‌ای یافت نشد. واژه دیگری را امتحان کنید.'
                    : 'No matching publications were found. Try another keyword or browse all articles.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {results.map((article) => (
                  <ArticleCard key={article.id} article={article} lang={lang} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
};
