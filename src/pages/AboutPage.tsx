import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../context/AppContext';
import { updateDocumentMeta } from '../lib/seo';

export const AboutPage: React.FC = () => {
  const { settings, siteImages, lang, setActiveArticleTheme } = useApp();
  const aboutSlot = siteImages.slots.about_profile;
  const ogDefaultSlot = siteImages.slots.seo_og_default;

  useEffect(() => {
    setActiveArticleTheme(null);
  }, [setActiveArticleTheme]);

  useEffect(() => {
    updateDocumentMeta({
      title:
        lang === 'fa'
          ? `درباره – ${settings.siteNameFa}`
          : `About – ${settings.siteNameEn}`,
      description:
        lang === 'fa'
          ? settings.aboutBioFa?.slice(0, 155) || ''
          : settings.aboutBioEn?.slice(0, 155) || '',
      lang,
      ogImage: aboutSlot?.url || ogDefaultSlot?.url || '',
    });
  }, [settings, lang, aboutSlot?.url, ogDefaultSlot?.url]);

  const title = lang === 'fa' ? settings.aboutTitleFa : settings.aboutTitleEn;
  const bio = (lang === 'fa' ? settings.aboutBioFa : settings.aboutBioEn) || '';
  const interests =
    (lang === 'fa' ? settings.researchInterestsFa : settings.researchInterestsEn) || '';

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className={`${aboutSlot?.url ? 'md:col-span-5' : 'md:col-span-4'}`}>
            {aboutSlot?.url && (
              <div className="aspect-[4/5] overflow-hidden rounded-sm mb-5" style={{ backgroundColor: 'var(--site-surface-alt)' }}>
                <SafeImage
                  src={aboutSlot.url}
                  alt={
                    lang === 'fa'
                      ? aboutSlot.altFa || settings.authorNameFa || ''
                      : aboutSlot.altEn || settings.authorNameEn || ''
                  }
                  className="w-full h-full object-cover"
                  hideWhenEmpty
                />
              </div>
            )}
            <p className="font-display text-xl font-semibold" style={{ color: 'var(--site-heading)' }}>
              {lang === 'fa' ? settings.authorNameFa : settings.authorNameEn}
            </p>
            <p className="text-sm mt-1" style={{ color: 'var(--site-muted)' }}>
              {lang === 'fa' ? settings.authorRoleFa : settings.authorRoleEn}
            </p>
          </div>

          <div className={`${aboutSlot?.url ? 'md:col-span-7' : 'md:col-span-8'}`}>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold mb-6 leading-tight" style={{ color: 'var(--site-heading)' }}>
              {title}
            </h1>

            <div className="space-y-5 text-base sm:text-lg leading-relaxed" style={{ color: 'var(--site-text)' }}>
              {bio.split(/\n+/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>

            {interests && (
              <div className="mt-10 pt-8 border-t" style={{ borderColor: 'var(--site-border)' }}>
                <h2 className="font-display text-lg font-semibold mb-3" style={{ color: 'var(--site-heading)' }}>
                  {lang === 'fa' ? 'حوزه‌های پژوهشی' : 'Areas of Inquiry'}
                </h2>
                <p className="text-sm leading-loose" style={{ color: 'var(--site-muted)' }}>
                  {interests}
                </p>
              </div>
            )}

            <div className="mt-10 pt-8 border-t flex flex-wrap gap-4" style={{ borderColor: 'var(--site-border)' }}>
              <Link
                to="/articles"
                className="px-5 py-2.5 text-sm font-medium rounded-sm transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
              >
                {lang === 'fa' ? 'مطالعه مقالات' : 'Explore Articles'}
              </Link>
              <Link
                to="/contact"
                className="px-5 py-2.5 text-sm font-medium rounded-sm border transition-opacity hover:opacity-80"
                style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
              >
                {lang === 'fa' ? 'تماس و همکاری' : 'Get in Touch'}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
};
