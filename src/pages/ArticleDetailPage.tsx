import { ArrowLeft, ArrowRight, Check, Link2, Share2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArticleCard, formatEditorialDate } from '../components/ArticleCard';
import { Lightbox } from '../components/Lightbox';
import { PublicLayout } from '../components/PublicLayout';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import {
  fetchAllArticlesAdmin,
  fetchPublishedArticleBySlug,
  fetchPublishedArticles,
  incrementArticleView,
} from '../lib/db';
import { updateDocumentMeta } from '../lib/seo';
import { sanitizeArticleHtml } from '../lib/validation';
import type { ArticleRecord } from '../types';

export const ArticleDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get('preview') === 'true';
  const {
    lang,
    setLang,
    settings,
    setActiveArticleTheme,
    notify,
  } = useApp();

  const [article, setArticle] = useState<ArticleRecord | null>(null);
  const [allPublished, setAllPublished] = useState<ArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    images: Array<{ src: string; caption?: string }>;
    index: number;
  } | null>(null);

  const proseRef = useRef<HTMLDivElement>(null);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  // Fetch article & neighboring published articles
  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);

    const load = async () => {
      try {
        const [publishedList, found] = await Promise.all([
          fetchPublishedArticles(50),
          isPreview
            ? fetchAllArticlesAdmin(100).then((rows) => rows.find((r) => r.slug === slug) || null)
            : fetchPublishedArticleBySlug(slug),
        ]);
        if (!active) return;
        setAllPublished(publishedList);
        setArticle(found);

        if (found && found.status === 'published' && !isPreview && !viewedIdsRef.current.has(found.id)) {
          const storageKey = `nashr_viewed_${found.id}`;
          if (!sessionStorage.getItem(storageKey)) {
            sessionStorage.setItem(storageKey, '1');
            viewedIdsRef.current.add(found.id);
            void incrementArticleView(found);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [slug, isPreview]);

  // CRITICAL: Apply this article's visual theme to the ENTIRE site shell
  useEffect(() => {
    if (article?.theme) {
      setActiveArticleTheme(article.theme);
    }
    return () => {
      setActiveArticleTheme(null);
    };
  }, [article, setActiveArticleTheme]);

  const localized = article ? (lang === 'fa' ? article.fa : article.en) : null;
  const fallbackLoc = article ? (lang === 'fa' ? article.en : article.fa) : null;
  const title = localized?.title || fallbackLoc?.title || '';
  const subtitle = localized?.subtitle || fallbackLoc?.subtitle || '';
  const summary = localized?.summary || fallbackLoc?.summary || '';
  const sanitizedHtml = useMemo(
    () => sanitizeArticleHtml(localized?.content || fallbackLoc?.content || ''),
    [localized?.content, fallbackLoc?.content]
  );

  // Dynamic SEO metadata + Schema.org ScholarlyArticle JSON-LD
  useEffect(() => {
    if (!article) return;
    const seoTitle =
      localized?.seoTitle || `${title} – ${lang === 'fa' ? settings.siteNameFa : settings.siteNameEn}`;
    const seoDesc = localized?.seoDescription || summary;
    const ogImage = localized?.ogImage || article.coverImage;

    const absoluteOgImage = ogImage?.startsWith('/')
      ? `${window.location.origin}${ogImage}`
      : ogImage;
    const isIndexable = !isPreview && article.status === 'published';

    updateDocumentMeta({
      title: seoTitle,
      description: seoDesc,
      ogImage,
      ogType: 'article',
      robots: isIndexable ? 'index, follow' : 'noindex, nofollow',
      lang,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ScholarlyArticle',
        headline: title,
        description: seoDesc,
        inLanguage: lang,
        datePublished: article.publishDate,
        dateModified:
          typeof article.updatedAt === 'string' && article.updatedAt
            ? article.updatedAt.slice(0, 10)
            : article.publishDate,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': `${window.location.origin}/articles/${article.slug}`,
        },
        author: {
          '@type': 'Person',
          name: lang === 'fa' ? article.authorNameFa || settings.authorNameFa : article.authorName || settings.authorNameEn,
        },
        publisher: {
          '@type': 'Organization',
          name: lang === 'fa' ? settings.siteNameFa : settings.siteNameEn,
        },
        keywords: (article.tags || []).join(', '),
        image: absoluteOgImage,
      },
    });
  }, [article, localized, title, summary, lang, settings, isPreview]);

  // Wire click-to-zoom lightbox on every image rendered inside rich HTML prose
  useEffect(() => {
    const container = proseRef.current;
    if (!container) return;

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName !== 'IMG') return;
      const imgs = Array.from(container.querySelectorAll('img'));
      const gallery = imgs.map((img) => {
        const fig = img.closest('figure');
        const cap = fig?.querySelector('figcaption')?.textContent || img.alt || '';
        return { src: img.src, caption: cap };
      });
      const idx = imgs.indexOf(target as HTMLImageElement);
      if (idx >= 0) {
        setLightboxState({ images: gallery, index: idx });
      }
    };

    container.addEventListener('click', handleClick);
    return () => container.removeEventListener('click', handleClick);
  }, [sanitizedHtml]);

  const { prevArticle, nextArticle, relatedArticles } = useMemo(() => {
    if (!article) return { prevArticle: null, nextArticle: null, relatedArticles: [] };
    const idx = allPublished.findIndex((a) => a.id === article.id);
    const prev = idx >= 0 && idx + 1 < allPublished.length ? allPublished[idx + 1] : null;
    const next = idx > 0 ? allPublished[idx - 1] : null;
    const related = allPublished
      .filter((a) => a.id !== article.id)
      .sort((a, b) => {
        const aMatch = a.category === article.category ? 1 : 0;
        const bMatch = b.category === article.category ? 1 : 0;
        return bMatch - aMatch;
      })
      .slice(0, 3);
    return { prevArticle: prev, nextArticle: next, relatedArticles: related };
  }, [article, allPublished]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      notify(lang === 'fa' ? 'پیوند مقاله کپی شد.' : 'Article link copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify(lang === 'fa' ? 'کپی لینک امکان‌پذیر نشد.' : 'Could not copy link automatically.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: summary, url: window.location.href });
      } catch {
        // User dismissed share sheet
      }
    } else {
      void handleCopyLink();
    }
  };

  if (loading) {
    return (
      <PublicLayout showReadingProgress>
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-20 animate-pulse space-y-6">
          <div className="h-4 w-40 rounded" style={{ backgroundColor: 'var(--site-surface-alt)' }} />
          <div className="h-12 w-full rounded" style={{ backgroundColor: 'var(--site-surface-alt)' }} />
          <div className="h-80 w-full rounded" style={{ backgroundColor: 'var(--site-surface-alt)' }} />
        </div>
      </PublicLayout>
    );
  }

  if (!article) {
    return (
      <PublicLayout>
        <div className="max-w-2xl mx-auto px-5 sm:px-8 py-28 text-center">
          <h1 className="font-display text-3xl font-semibold mb-4" style={{ color: 'var(--site-heading)' }}>
            {lang === 'fa' ? 'مقاله یافت نشد' : 'Article not found'}
          </h1>
          <p className="text-base mb-8" style={{ color: 'var(--site-muted)' }}>
            {lang === 'fa'
              ? 'این مقاله ممکن است هنوز منتشر نشده باشد یا نشانی آن تغییر کرده باشد.'
              : 'This publication may still be a draft or its address may have changed.'}
          </p>
          <Link
            to="/articles"
            className="inline-flex items-center px-5 py-2.5 text-sm font-medium rounded-sm"
            style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
          >
            {lang === 'fa' ? 'بازگشت به مقالات' : 'Browse all articles'}
          </Link>
        </div>
      </PublicLayout>
    );
  }

  const category = lang === 'fa' ? article.categoryFa || article.category : article.category;
  const authorDisplay =
    lang === 'fa'
      ? article.authorNameFa || settings.authorNameFa || article.authorName
      : article.authorName || settings.authorNameEn;
  const BackIcon = lang === 'fa' ? ArrowRight : ArrowLeft;
  const ForwardIcon = lang === 'fa' ? ArrowLeft : ArrowRight;

  return (
    <PublicLayout showReadingProgress>
      <article>
        {/* Optional themed article gradient header */}
        <header
          className="border-b themed-transition"
          style={{
            borderColor: 'var(--site-border)',
            backgroundImage: 'var(--site-hero-gradient)',
          }}
        >
          <div className="max-w-4xl mx-auto px-5 sm:px-8 pt-10 pb-12">
            {/* Top Utility Row: Back link + Prominent Bilingual Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
              <Link
                to="/articles"
                className="inline-flex items-center gap-2 text-sm hover:underline underline-offset-4"
                style={{ color: 'var(--site-muted)' }}
              >
                <BackIcon className="w-4 h-4" />
                <span>{lang === 'fa' ? 'بازگشت به مقالات' : 'All publications'}</span>
              </Link>

              <div
                className="inline-flex items-center p-1 rounded-md border"
                style={{
                  borderColor: 'var(--site-border)',
                  backgroundColor: 'var(--site-surface)',
                }}
                role="group"
                aria-label="Article language switcher"
              >
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap"
                  style={
                    lang === 'en'
                      ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                      : { color: 'var(--site-muted)' }
                  }
                >
                  English (LTR)
                </button>
                <button
                  type="button"
                  onClick={() => setLang('fa')}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap"
                  style={
                    lang === 'fa'
                      ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                      : { color: 'var(--site-muted)' }
                  }
                >
                  فارسی (RTL)
                </button>
              </div>
            </div>

            {isPreview && (
              <div
                className="mb-6 px-4 py-2.5 text-xs font-medium rounded-sm border"
                style={{
                  borderColor: 'var(--site-accent)',
                  backgroundColor: 'var(--site-surface)',
                  color: 'var(--site-heading)',
                }}
              >
                {lang === 'fa'
                  ? `حالت پیش‌نمایش محلی · وضعیت فعلی: ${article.status}`
                  : `Local Preview Mode · Status: ${article.status}`}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs mb-5" style={{ color: 'var(--site-muted)' }}>
              <Link
                to={`/articles?category=${encodeURIComponent(article.category)}`}
                className="font-medium hover:underline"
                style={{ color: 'var(--site-accent)' }}
              >
                {category}
              </Link>
              <span aria-hidden="true">·</span>
              <span>{formatEditorialDate(article.publishDate, lang)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {lang === 'fa' ? `${article.readingTime} دقیقه مطالعه` : `${article.readingTime} min read`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-data">
                {(article.viewCount || 0).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US')}{' '}
                {lang === 'fa' ? 'بازدید' : 'views'}
              </span>
            </div>

            <h1
              className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold leading-[1.16] mb-5 text-balance"
              style={{ color: 'var(--site-heading)' }}
            >
              {title}
            </h1>

            {subtitle && (
              <p
                className="text-lg sm:text-xl leading-relaxed max-w-3xl mb-8"
                style={{ color: 'var(--site-muted)' }}
              >
                {subtitle}
              </p>
            )}

            <div
              className="pt-6 border-t flex flex-wrap items-center justify-between gap-4 text-sm"
              style={{ borderColor: 'var(--site-border)' }}
            >
              <span className="font-medium" style={{ color: 'var(--site-heading)' }}>
                {authorDisplay}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm transition-opacity hover:opacity-80"
                  style={{
                    borderColor: 'var(--site-border)',
                    backgroundColor: 'var(--site-surface)',
                    color: 'var(--site-text)',
                  }}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copied ? (lang === 'fa' ? 'کپی شد' : 'Copied') : (lang === 'fa' ? 'کپی لینک' : 'Copy link')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm transition-opacity hover:opacity-80"
                  style={{
                    borderColor: 'var(--site-border)',
                    backgroundColor: 'var(--site-surface)',
                    color: 'var(--site-text)',
                  }}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{lang === 'fa' ? 'اشتراک‌گذاری' : 'Share'}</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Hero Cover */}
        {article.coverImage && (
          <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-10">
            <div className="aspect-[16/9] overflow-hidden rounded-sm cursor-zoom-in" style={{ backgroundColor: 'var(--site-surface-alt)' }}>
              <SafeImage
                src={article.coverImage}
                alt={title}
                fallbackTitle={title}
                accentColor={article.theme?.accentColor}
                onClick={() =>
                  setLightboxState({
                    images: [{ src: article.coverImage, caption: title }],
                    index: 0,
                  })
                }
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        )}

        {/* Body Prose */}
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-12 sm:py-16">
          <div
            ref={proseRef}
            className="editorial-prose mx-auto"
            dir={lang === 'fa' ? 'rtl' : 'ltr'}
            dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
          />

          {/* Tags */}
          {article.tags && article.tags.length > 0 && (
            <div
              className="mt-14 pt-6 border-t flex flex-wrap items-center gap-x-4 gap-y-2 text-xs"
              style={{ borderColor: 'var(--site-border)', color: 'var(--site-muted)' }}
            >
              <span className="font-semibold" style={{ color: 'var(--site-heading)' }}>
                {lang === 'fa' ? 'کلیدواژه‌ها:' : 'Keywords:'}
              </span>
              {article.tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/search?q=${encodeURIComponent(tag)}`}
                  className="hover:underline underline-offset-4"
                  style={{ color: 'var(--site-link)' }}
                >
                  {tag}
                </Link>
              ))}
            </div>
          )}

          {/* References */}
          {article.references && article.references.length > 0 && (
            <div
              className="mt-8 pt-6 border-t text-sm"
              style={{ borderColor: 'var(--site-border)', color: 'var(--site-muted)' }}
            >
              <h2 className="text-xs font-semibold mb-3" style={{ color: 'var(--site-heading)' }}>
                {lang === 'fa' ? 'منابع و مآخذ' : 'References'}
              </h2>
              <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                {article.references.map((refItem, idx) => (
                  <li key={`${idx}_${refItem.slice(0, 16)}`}>{refItem}</li>
                ))}
              </ol>
            </div>
          )}

          {/* Share Row */}
          <div
            className="mt-8 pt-6 border-t flex flex-wrap items-center justify-between gap-4 text-xs"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-muted)' }}
          >
            <span>{lang === 'fa' ? 'اشتراک‌گذاری این پژوهش:' : 'Share this publication:'}</span>
            <div className="flex items-center gap-4">
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(window.location.href)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline underline-offset-4"
                style={{ color: 'var(--site-link)' }}
              >
                X / Twitter
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline underline-offset-4"
                style={{ color: 'var(--site-link)' }}
              >
                LinkedIn
              </a>
              <a
                href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(window.location.href)}`}
                className="hover:underline underline-offset-4"
                style={{ color: 'var(--site-link)' }}
              >
                Email
              </a>
            </div>
          </div>
        </div>

        {/* Previous / Next Navigation */}
        {(prevArticle || nextArticle) && (
          <nav
            className="max-w-4xl mx-auto px-5 sm:px-8 py-10 border-t grid grid-cols-1 sm:grid-cols-2 gap-8"
            style={{ borderColor: 'var(--site-border)' }}
            aria-label="Article pagination"
          >
            <div>
              {prevArticle && (
                <Link to={`/articles/${prevArticle.slug}`} className="group block">
                  <span className="inline-flex items-center gap-1.5 text-xs mb-2" style={{ color: 'var(--site-muted)' }}>
                    <BackIcon className="w-3.5 h-3.5" />
                    {lang === 'fa' ? 'مقاله قبلی' : 'Previous'}
                  </span>
                  <p className="font-display text-lg font-medium group-hover:underline underline-offset-4" style={{ color: 'var(--site-heading)' }}>
                    {(lang === 'fa' ? prevArticle.fa.title : prevArticle.en.title) || prevArticle.en.title}
                  </p>
                </Link>
              )}
            </div>
            <div className="sm:text-end">
              {nextArticle && (
                <Link to={`/articles/${nextArticle.slug}`} className="group block">
                  <span className="inline-flex items-center gap-1.5 text-xs mb-2" style={{ color: 'var(--site-muted)' }}>
                    {lang === 'fa' ? 'مقاله بعدی' : 'Next'}
                    <ForwardIcon className="w-3.5 h-3.5" />
                  </span>
                  <p className="font-display text-lg font-medium group-hover:underline underline-offset-4" style={{ color: 'var(--site-heading)' }}>
                    {(lang === 'fa' ? nextArticle.fa.title : nextArticle.en.title) || nextArticle.en.title}
                  </p>
                </Link>
              )}
            </div>
          </nav>
        )}

        {/* Related Articles */}
        {relatedArticles.length > 0 && (
          <section className="max-w-6xl mx-auto px-5 sm:px-8 py-14 border-t" style={{ borderColor: 'var(--site-border)' }}>
            <h2 className="font-display text-2xl font-semibold mb-8" style={{ color: 'var(--site-heading)' }}>
              {lang === 'fa' ? 'مقالات مرتبط' : 'Further Reading'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {relatedArticles.map((rel) => (
                <ArticleCard key={rel.id} article={rel} lang={lang} />
              ))}
            </div>
          </section>
        )}
      </article>

      {lightboxState && (
        <Lightbox
          images={lightboxState.images}
          index={lightboxState.index}
          onClose={() => setLightboxState(null)}
          onChangeIndex={(next) =>
            setLightboxState((prev) => (prev ? { ...prev, index: next } : null))
          }
        />
      )}
    </PublicLayout>
  );
};
