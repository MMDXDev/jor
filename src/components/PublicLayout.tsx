import { Menu, Moon, Search, Sun, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { isSafeImageUrl } from '../lib/validation';

interface PublicLayoutProps {
  children: React.ReactNode;
  showReadingProgress?: boolean;
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  children,
  showReadingProgress = false,
}) => {
  const {
    settings,
    siteImages,
    lang,
    toggleLang,
    appearance,
    toggleAppearance,
    activeArticleTheme,
  } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [progress, setProgress] = useState(0);

  const siteName = lang === 'fa' ? settings.siteNameFa : settings.siteNameEn;
  const navItems = settings.navItems?.length
    ? settings.navItems
    : [
        { labelEn: 'Home', labelFa: 'صفحه اصلی', path: '/' },
        { labelEn: 'Articles', labelFa: 'مقالات', path: '/articles' },
        { labelEn: 'About', labelFa: 'درباره', path: '/about' },
        { labelEn: 'Contact', labelFa: 'تماس', path: '/contact' },
      ];

  const isDarkActive = activeArticleTheme
    ? activeArticleTheme.appearance === 'dark'
    : appearance === 'dark';

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!showReadingProgress) {
      setProgress(0);
      return;
    }
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [showReadingProgress, location.pathname]);

  const footerText = lang === 'fa' ? settings.footerTextFa : settings.footerTextEn;

  return (
    <div
      className="min-h-screen flex flex-col themed-transition"
      style={{
        backgroundColor: 'var(--site-bg)',
        color: 'var(--site-text)',
      }}
    >
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md themed-transition"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--site-bg) 88%, transparent)',
          borderColor: 'var(--site-border)',
        }}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <Link
            to="/"
            className="font-display text-lg sm:text-xl font-semibold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2.5"
            style={{ color: 'var(--site-heading)' }}
          >
            {siteImages.slots.site_logo?.url && isSafeImageUrl(siteImages.slots.site_logo.url) && (
              <img
                src={siteImages.slots.site_logo.url}
                alt={
                  lang === 'fa'
                    ? siteImages.slots.site_logo.altFa || siteName
                    : siteImages.slots.site_logo.altEn || siteName
                }
                referrerPolicy="no-referrer"
                className="w-6 h-6 object-contain rounded-sm"
              />
            )}
            <span>{siteName}</span>
          </Link>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active =
                item.path === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:underline underline-offset-8 decoration-1 ${
                    active ? 'font-semibold underline' : 'font-normal opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    color: active ? 'var(--site-link)' : 'var(--site-text)',
                  }}
                >
                  {lang === 'fa' ? item.labelFa : item.labelEn}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/search')}
              aria-label={lang === 'fa' ? 'جستجو' : 'Search articles'}
              className="p-2 rounded-md transition-opacity opacity-80 hover:opacity-100 whitespace-nowrap shrink-0"
              style={{ color: 'var(--site-text)' }}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Switch language"
              className="px-2.5 py-1.5 text-xs font-medium rounded-md transition-opacity opacity-85 hover:opacity-100 whitespace-nowrap shrink-0 border"
              style={{
                borderColor: 'var(--site-border)',
                color: 'var(--site-text)',
              }}
            >
              {lang === 'fa' ? 'EN' : 'فارسی'}
            </button>
            {!activeArticleTheme && (
              <button
                type="button"
                onClick={toggleAppearance}
                aria-label={isDarkActive ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-md transition-opacity opacity-80 hover:opacity-100 whitespace-nowrap shrink-0"
                style={{ color: 'var(--site-text)' }}
              >
                {isDarkActive ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle menu"
              className="md:hidden p-2 rounded-md whitespace-nowrap shrink-0"
              style={{ color: 'var(--site-text)' }}
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {showReadingProgress && (
          <div
            className="h-[2.5px] w-full origin-start"
            style={{ backgroundColor: 'transparent' }}
            aria-hidden="true"
          >
            <div
              className="h-full transition-[width] duration-150 ease-out"
              style={{
                width: `${progress}%`,
                backgroundColor: 'var(--site-accent)',
              }}
            />
          </div>
        )}

        {menuOpen && (
          <nav
            className="md:hidden border-t px-5 py-4 flex flex-col gap-3 themed-transition"
            style={{
              backgroundColor: 'var(--site-bg)',
              borderColor: 'var(--site-border)',
            }}
          >
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className="py-2 text-sm font-medium border-b last:border-b-0"
                style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
              >
                {lang === 'fa' ? item.labelFa : item.labelEn}
              </Link>
            ))}
            <Link
              to="/admin"
              className="py-2 text-sm font-medium"
              style={{ color: 'var(--site-link)' }}
            >
              {lang === 'fa' ? 'پنل مدیریت' : 'Admin Studio'}
            </Link>
          </nav>
        )}
      </header>

      <main className="flex-1 w-full">{children}</main>

      <footer
        className="border-t mt-20 themed-transition"
        style={{
          backgroundColor: 'var(--site-surface)',
          borderColor: 'var(--site-border)',
        }}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="max-w-md">
            <p className="font-display text-lg font-semibold mb-1.5" style={{ color: 'var(--site-heading)' }}>
              {siteName}
            </p>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>
              {footerText ||
                (lang === 'fa'
                  ? 'انتشار مستقل پژوهش‌ها و جستارهای علمی به دو زبان فارسی و انگلیسی.'
                  : 'Independent scholarly publishing in Persian and English.')}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-6 text-sm">
            {settings.socialLinks && settings.socialLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-5">
                {settings.socialLinks.map((social, idx) => (
                  <a
                    key={`${social.platform}_${idx}`}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline underline-offset-4 whitespace-nowrap"
                    style={{ color: 'var(--site-link)' }}
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            )}
            <Link
              to="/admin"
              className="text-xs hover:underline underline-offset-4 whitespace-nowrap"
              style={{ color: 'var(--site-muted)' }}
            >
              {lang === 'fa' ? 'مدیریت' : 'Editorial Studio'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
