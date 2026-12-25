import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArticleCard } from '../components/ArticleCard';
import { PublicLayout } from '../components/PublicLayout';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { fetchPublishedArticles } from '../lib/db';
import { updateDocumentMeta } from '../lib/seo';
import type { ArticleRecord } from '../types';

export const HomePage: React.FC = () => {
  const { settings, siteImages, lang, setActiveArticleTheme } = useApp();
  const navigate = useNavigate();
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const heroSlot = siteImages.slots.home_hero;
  const introSlot = siteImages.slots.home_intro;
  const homeBannerSlot = siteImages.slots.home_banner;
  const featuredFallbackSlot = siteImages.slots.featured_fallback;
  const ogDefaultSlot = siteImages.slots.seo_og_default;

  useEffect(() => {
    setActiveArticleTheme(null);
  }, [setActiveArticleTheme]);

  useEffect(() => {
    const title =
      lang === 'fa'
        ? `${settings.siteNameFa} – ${settings.taglineFa || 'نشریه پژوهشی دوزبانه'}`
        : `${settings.siteNameEn} – ${settings.taglineEn || 'Bilingual Academic Journal'}`;
    const desc = (lang === 'fa' ? settings.heroSubtitleFa : settings.heroSubtitleEn) || '';
    updateDocumentMeta({
      title,
      description: desc,
      lang,
      ogImage: ogDefaultSlot?.url || heroSlot?.url || '',
    });
  }, [settings, lang, ogDefaultSlot?.url, heroSlot?.url]);

  useEffect(() => {
    let active = true;
    fetchPublishedArticles(30)
      .then((rows) => {
        if (active) setArticles(rows);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const featuredArticle = useMemo(
    () => articles.find((a) => a.featured) || articles[0] || null,
    [articles]
  );

  const secondaryFeatured = useMemo(
    () => articles.filter((a) => a.id !== featuredArticle?.id && a.featured),
    [articles, featuredArticle]
  );

  const latestArticles = useMemo(
    () => articles.filter((a) => a.id !== featuredArticle?.id).slice(0, 6),
    [articles, featuredArticle]
  );

  const categories = useMemo(() => {
    const map = new Map<string, { name: string; nameFa: string; count: number }>();
    articles.forEach((a) => {
      const existing = map.get(a.category);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(a.category, {
          name: a.category,
          nameFa: a.categoryFa || a.category,
          count: 1,
        });
      }
    });
    return Array.from(map.values());
  }, [articles]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const ArrowIcon = lang === 'fa' ? ArrowLeft : ArrowRight;

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-14 sm:pb-20 border-b" style={{ borderColor: 'var(--site-border)' }}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className={`${heroSlot?.url ? 'lg:col-span-6' : 'lg:col-span-9'} flex flex-col justify-center`}>
            <p className="text-xs font-medium tracking-wider uppercase mb-5" style={{ color: 'var(--site-accent)' }}>
              {lang === 'fa' ? settings.taglineFa : settings.taglineEn}
            </p>
            <h1
              className="font-display text-4xl sm:text-5xl font-semibold leading-[1.12] mb-6 text-balance"
              style={{ color: 'var(--site-heading)' }}
            >
              {lang === 'fa' ? settings.heroTitleFa : settings.heroTitleEn}
            </h1>
            <p
              className="text-base sm:text-lg leading-relaxed max-w-xl mb-8"
              style={{ color: 'var(--site-muted)' }}
            >
              {lang === 'fa' ? settings.heroSubtitleFa : settings.heroSubtitleEn}
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 max-w-lg">
              <Link
                to="/articles"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium rounded-sm transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--site-btn-bg)',
                  color: 'var(--site-btn-text)',
                }}
              >
                <span>{lang === 'fa' ? 'مرور همه مقالات' : 'Explore Publications'}</span>
                <ArrowIcon className="w-4 h-4" />
              </Link>
              <form onSubmit={handleHeroSearch} className="flex-1 flex items-center border rounded-sm overflow-hidden" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
                <Search className="w-4 h-4 ms-3 shrink-0 opacity-50" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={lang === 'fa' ? 'جستجو در آرشیو...' : 'Search archive...'}
                  className="w-full px-3 py-2.5 text-sm bg-transparent focus:outline-none"
                  style={{ color: 'var(--site-text)' }}
                />
              </form>
            </div>
          </div>

          {heroSlot?.url && (
            <div className="lg:col-span-6 overflow-hidden rounded-sm min-h-[260px] lg:min-h-[420px]" style={{ backgroundColor: 'var(--site-surface-alt)' }}>
              <SafeImage
                src={heroSlot.url}
                alt={
                  lang === 'fa'
                    ? heroSlot.altFa || settings.siteNameFa
                    : heroSlot.altEn || settings.siteNameEn
                }
                className="w-full h-full object-cover"
                hideWhenEmpty
              />
            </div>
          )}
        </div>
      </section>

      {/* Optional Homepage Banner */}
      {homeBannerSlot?.url && (
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10">
          <div className="overflow-hidden rounded-sm border max-h-[340px]" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface-alt)' }}>
            <SafeImage
              src={homeBannerSlot.url}
              alt={
                lang === 'fa'
                  ? homeBannerSlot.altFa || settings.siteNameFa
                  : homeBannerSlot.altEn || settings.siteNameEn
              }
              className="w-full h-full max-h-[340px] object-cover"
              hideWhenEmpty
            />
          </div>
        </section>
      )}

      {/* Featured & Latest Content */}
      {loading ? (
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16">
          <div className="animate-pulse space-y-8">
            <div className="h-72 rounded-sm" style={{ backgroundColor: 'var(--site-surface-alt)' }} />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-80 rounded-sm" style={{ backgroundColor: 'var(--site-surface-alt)' }} />
              ))}
            </div>
          </div>
        </section>
      ) : articles.length === 0 ? (
        <section className="max-w-3xl mx-auto px-5 sm:px-8 py-24 text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold mb-3" style={{ color: 'var(--site-heading)' }}>
            {lang === 'fa' ? 'هنوز مقاله‌ای منتشر نشده است' : 'No published articles yet'}
          </h2>
          <p className="text-base leading-relaxed mb-8" style={{ color: 'var(--site-muted)' }}>
            {lang === 'fa'
              ? 'وارد پنل مدیریت محلی شوید تا اولین پژوهش دوزبانه خود را بنویسید یا فایل JSON مقاله را در مسیر src/content/articles/ قرار دهید.'
              : 'Open Editorial Studio to compose your first bilingual research paper locally, or place a JSON file inside src/content/articles/.'}
          </p>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium rounded-sm transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--site-btn-bg)',
              color: 'var(--site-btn-text)',
            }}
          >
            {lang === 'fa' ? 'ورود به پنل مدیریت' : 'Open Editorial Studio'}
          </Link>
        </section>
      ) : (
        <>
          {/* Featured Article */}
          {featuredArticle && (
            <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16">
              <div className="flex items-baseline justify-between mb-8">
                <h2 className="font-display text-xl sm:text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                  {lang === 'fa' ? 'مقاله برگزیده' : 'Featured Monograph'}
                </h2>
                <Link
                  to="/articles"
                  className="text-sm hover:underline underline-offset-4 whitespace-nowrap"
                  style={{ color: 'var(--site-link)' }}
                >
                  {lang === 'fa' ? 'مشاهده همه' : 'View all'}
                </Link>
              </div>
              <ArticleCard
                article={featuredArticle}
                lang={lang}
                variant="featured"
                fallbackCoverUrl={featuredFallbackSlot?.url || ''}
              />

              {secondaryFeatured.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-10">
                  {secondaryFeatured.slice(0, 2).map((item) => (
                    <ArticleCard key={item.id} article={item} lang={lang} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Latest Publications */}
          {latestArticles.length > 0 && (
            <section className="max-w-6xl mx-auto px-5 sm:px-8 py-10">
              <div className="flex items-baseline justify-between mb-8 pb-4 border-b" style={{ borderColor: 'var(--site-border)' }}>
                <h2 className="font-display text-xl sm:text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
                  {lang === 'fa' ? 'آخرین انتشارات' : 'Latest Publications'}
                </h2>
                <span className="text-xs font-mono-data" style={{ color: 'var(--site-muted)' }}>
                  {articles.length} {lang === 'fa' ? 'مقاله' : 'published'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {latestArticles.map((article) => (
                  <ArticleCard key={article.id} article={article} lang={lang} />
                ))}
              </div>
            </section>
          )}

          {/* Categories Strip */}
          {categories.length > 0 && (
            <section className="max-w-6xl mx-auto px-5 sm:px-8 py-14">
              <div className="border-t border-b py-10" style={{ borderColor: 'var(--site-border)' }}>
                <h2 className="font-display text-lg font-semibold mb-6" style={{ color: 'var(--site-heading)' }}>
                  {lang === 'fa' ? 'دسته‌بندی‌های پژوهشی' : 'Research Disciplines'}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6">
                  {categories.map((cat) => {
                    const catImg = siteImages.categories?.[cat.name];
                    return (
                      <Link
                        key={cat.name}
                        to={`/articles?category=${encodeURIComponent(cat.name)}`}
                        className="group flex items-center justify-between gap-3 border-b pb-3 transition-colors"
                        style={{ borderColor: 'var(--site-border)' }}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {catImg?.url && (
                            <SafeImage
                              src={catImg.url}
                              alt={
                                lang === 'fa'
                                  ? catImg.altFa || cat.nameFa
                                  : catImg.altEn || cat.name
                              }
                              className="w-7 h-7 rounded-sm object-cover shrink-0"
                              hideWhenEmpty
                            />
                          )}
                          <span
                            className="text-base font-medium group-hover:underline underline-offset-4 truncate"
                            style={{ color: 'var(--site-text)' }}
                          >
                            {lang === 'fa' ? cat.nameFa : cat.name}
                          </span>
                        </span>
                        <span className="text-xs font-mono-data shrink-0" style={{ color: 'var(--site-muted)' }}>
                          {cat.count}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* Short Author Introduction */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-center">
          {introSlot?.url && (
            <div className="md:col-span-3">
              <div className="aspect-square max-w-[220px] overflow-hidden rounded-sm" style={{ backgroundColor: 'var(--site-surface-alt)' }}>
                <SafeImage
                  src={introSlot.url}
                  alt={
                    lang === 'fa'
                      ? introSlot.altFa || settings.authorNameFa || ''
                      : introSlot.altEn || settings.authorNameEn || ''
                  }
                  className="w-full h-full object-cover"
                  hideWhenEmpty
                />
              </div>
            </div>
          )}
          <div className={`${introSlot?.url ? 'md:col-span-9' : 'md:col-span-12'} max-w-2xl`}>
            <p className="text-xs font-medium mb-2" style={{ color: 'var(--site-accent)' }}>
              {lang === 'fa' ? settings.authorRoleFa : settings.authorRoleEn}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold mb-4" style={{ color: 'var(--site-heading)' }}>
              {lang === 'fa' ? settings.authorNameFa : settings.authorNameEn}
            </h2>
            <p className="text-base leading-relaxed mb-6 line-clamp-3" style={{ color: 'var(--site-muted)' }}>
              {((lang === 'fa' ? settings.aboutBioFa : settings.aboutBioEn) || '').split('\n')[0]}
            </p>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 text-sm font-medium hover:underline underline-offset-4"
              style={{ color: 'var(--site-link)' }}
            >
              <span>{lang === 'fa' ? 'بیوگرافی و حوزه‌های پژوهش' : 'Read full biography'}</span>
              <ArrowIcon className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
