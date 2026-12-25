import React from 'react';
import { Link } from 'react-router-dom';
import type { ArticleRecord, LanguageCode } from '../types';
import { SafeImage } from './SafeImage';

interface ArticleCardProps {
  article: ArticleRecord;
  lang: LanguageCode;
  variant?: 'default' | 'featured';
  fallbackCoverUrl?: string;
}

export function formatEditorialDate(dateStr: string, lang: LanguageCode): string {
  if (!dateStr) return '';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  try {
    return new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(parsed);
  } catch {
    return dateStr;
  }
}

export const ArticleCard: React.FC<ArticleCardProps> = ({
  article,
  lang,
  variant = 'default',
  fallbackCoverUrl,
}) => {
  const localized = lang === 'fa' ? article.fa : article.en;
  const fallbackLoc = lang === 'fa' ? article.en : article.fa;
  const title = localized.title || fallbackLoc.title;
  const summary = localized.summary || fallbackLoc.summary;
  const category = lang === 'fa' ? article.categoryFa || article.category : article.category;
  const accent = article.theme?.accentColor || article.theme?.primaryColor || 'var(--site-accent)';
  const formattedDate = formatEditorialDate(article.publishDate, lang);
  const readingLabel =
    lang === 'fa' ? `${article.readingTime} دقیقه مطالعه` : `${article.readingTime} min read`;

  if (variant === 'featured') {
    return (
      <Link
        to={`/articles/${article.slug}`}
        className="group grid grid-cols-1 lg:grid-cols-12 items-stretch border-b pb-10 themed-transition"
        style={{ borderColor: 'var(--site-border)' }}
      >
        <div className="lg:col-span-7 overflow-hidden rounded-sm bg-[var(--site-surface-alt)]">
          <SafeImage
            src={article.coverImage || fallbackCoverUrl}
            alt={title}
            accentColor={accent}
            fallbackTitle={title}
            className="w-full h-72 sm:h-96 lg:h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
          />
        </div>
        <div className="lg:col-span-5 flex flex-col justify-between pt-6 lg:pt-0 lg:ps-10">
          <div>
            <div
              className="flex flex-wrap items-center gap-2 text-xs mb-4"
              style={{ color: 'var(--site-muted)' }}
            >
              <span
                className="font-medium"
                style={{ color: accent }}
              >
                {category}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formattedDate}</span>
              <span aria-hidden="true">·</span>
              <span>{readingLabel}</span>
            </div>
            <h2
              className="font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-semibold leading-tight mb-4 text-balance group-hover:underline underline-offset-4 decoration-1"
              style={{ color: 'var(--site-heading)' }}
            >
              {title}
            </h2>
            <p
              className="text-base leading-relaxed line-clamp-4"
              style={{ color: 'var(--site-muted)' }}
            >
              {summary}
            </p>
          </div>

          <div className="mt-8 pt-5 border-t flex items-center justify-between text-sm" style={{ borderColor: 'var(--site-border)' }}>
            <span className="font-medium" style={{ color: accent }}>
              {lang === 'fa' ? 'مطالعه مقاله' : 'Read essay'}
            </span>
            <span
              className="inline-block w-12 h-0.5 transition-all duration-300 group-hover:w-16"
              style={{ backgroundColor: accent }}
              aria-hidden="true"
            />
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={`/articles/${article.slug}`}
      className="group flex flex-col h-full border rounded-sm overflow-hidden themed-transition hover:-translate-y-0.5"
      style={{
        backgroundColor: 'var(--site-surface)',
        borderColor: 'var(--site-border)',
      }}
    >
      <div className="aspect-[4/3] overflow-hidden relative" style={{ backgroundColor: 'var(--site-surface-alt)' }}>
        <SafeImage
          src={article.coverImage || fallbackCoverUrl}
          alt={title}
          accentColor={accent}
          fallbackTitle={title}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        <div
          className="absolute bottom-0 inset-x-0 h-[3px]"
          style={{ backgroundColor: accent }}
          aria-hidden="true"
        />
      </div>

      <div className="flex flex-col flex-1 p-6">
        <div
          className="flex flex-wrap items-center gap-2 text-xs mb-3"
          style={{ color: 'var(--site-muted)' }}
        >
          <span className="font-medium" style={{ color: accent }}>
            {category}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formattedDate}</span>
          <span aria-hidden="true">·</span>
          <span>{readingLabel}</span>
        </div>

        <h3
          className="font-display text-xl font-semibold leading-snug mb-2.5 text-balance group-hover:underline underline-offset-4 decoration-1"
          style={{ color: 'var(--site-heading)' }}
        >
          {title}
        </h3>

        <p
          className="text-sm leading-relaxed line-clamp-3 mb-5 flex-1"
          style={{ color: 'var(--site-muted)' }}
        >
          {summary}
        </p>

        <div
          className="pt-4 border-t flex items-center justify-between text-xs font-medium"
          style={{ borderColor: 'var(--site-border)', color: accent }}
        >
          <span>{lang === 'fa' ? 'مشاهده کامل' : 'Read publication'}</span>
          <span aria-hidden="true" className="text-sm leading-none">
            {lang === 'fa' ? '←' : '→'}
          </span>
        </div>
      </div>
    </Link>
  );
};
