import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { useApp } from '../context/AppContext';

export const NotFoundPage: React.FC = () => {
  const { lang, setActiveArticleTheme } = useApp();

  useEffect(() => {
    setActiveArticleTheme(null);
  }, [setActiveArticleTheme]);

  return (
    <PublicLayout>
      <div className="max-w-xl mx-auto px-5 sm:px-8 py-28 text-center">
        <p className="text-sm font-mono-data mb-3" style={{ color: 'var(--site-accent)' }}>
          404
        </p>
        <h1 className="font-display text-4xl font-semibold mb-4" style={{ color: 'var(--site-heading)' }}>
          {lang === 'fa' ? 'صفحه مورد نظر یافت نشد' : 'Page not found'}
        </h1>
        <p className="text-base mb-8 leading-relaxed" style={{ color: 'var(--site-muted)' }}>
          {lang === 'fa'
            ? 'نشانی واردشده وجود ندارد یا جابه‌جا شده است.'
            : 'The page you requested does not exist or may have been moved.'}
        </p>
        <div className="flex items-center justify-center gap-4">
          <Link
            to="/"
            className="px-5 py-2.5 text-sm font-medium rounded-sm"
            style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
          >
            {lang === 'fa' ? 'صفحه اصلی' : 'Return Home'}
          </Link>
          <Link
            to="/articles"
            className="px-5 py-2.5 text-sm font-medium rounded-sm border"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            {lang === 'fa' ? 'آرشیو مقالات' : 'All Articles'}
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
};
