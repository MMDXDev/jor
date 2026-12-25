import { Check, Copy, Mail, MapPin } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PublicLayout } from '../components/PublicLayout';
import { useApp } from '../context/AppContext';
import { submitContactMessage } from '../lib/db';
import { updateDocumentMeta } from '../lib/seo';
import { contactMessageSchema } from '../lib/validation';

export const ContactPage: React.FC = () => {
  const { settings, siteImages, lang, setActiveArticleTheme, notify } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    setActiveArticleTheme(null);
  }, [setActiveArticleTheme]);

  useEffect(() => {
    updateDocumentMeta({
      title:
        lang === 'fa'
          ? `تماس – ${settings.siteNameFa}`
          : `Contact – ${settings.siteNameEn}`,
      description:
        lang === 'fa'
          ? 'ارسال پیام، پیشنهاد پژوهشی یا درخواست همکاری.'
          : 'Send academic inquiries, correspondence, or collaboration requests.',
      lang,
      ogImage: siteImages.slots.seo_og_default?.url || '',
    });
  }, [settings, lang, siteImages.slots.seo_og_default?.url]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const parsed = contactMessageSchema.safeParse({ name, email, subject, message });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check your input.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContactMessage(parsed.data);
      setSubmitted(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      notify(
        lang === 'fa' ? 'پیام شما با موفقیت ثبت شد.' : 'Your correspondence has been received.',
        'success'
      );
    } catch {
      setErrorMsg(
        lang === 'fa'
          ? 'ارسال پیام ناموفق بود. لطفاً دوباره تلاش کنید.'
          : 'Could not send message right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const copyEmail = async () => {
    if (!settings.contactEmail) return;
    try {
      await navigator.clipboard.writeText(settings.contactEmail);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
          <div className="md:col-span-5">
            <h1 className="font-display text-4xl font-semibold mb-4" style={{ color: 'var(--site-heading)' }}>
              {lang === 'fa' ? 'تماس و مکاتبه' : 'Correspondence'}
            </h1>
            <p className="text-base leading-relaxed mb-8" style={{ color: 'var(--site-muted)' }}>
              {lang === 'fa'
                ? 'برای پرسش‌های علمی، ارجاع به منابع، دعوت به گفتگو یا همکاری‌های پژوهشی می‌توانید از طریق فرم زیر پیام ارسال کنید.'
                : 'For scholarly correspondence, citation inquiries, translation permissions, or research collaborations, write directly below.'}
            </p>

            <div className="space-y-4 text-sm border-t pt-6" style={{ borderColor: 'var(--site-border)' }}>
              {settings.contactEmail && (
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2" style={{ color: 'var(--site-text)' }}>
                    <Mail className="w-4 h-4 opacity-60" />
                    <a href={`mailto:${settings.contactEmail}`} className="hover:underline" style={{ color: 'var(--site-link)' }}>
                      {settings.contactEmail}
                    </a>
                  </span>
                  <button
                    type="button"
                    onClick={copyEmail}
                    aria-label="Copy email"
                    className="p-1.5 rounded hover:opacity-80"
                    style={{ color: 'var(--site-muted)' }}
                  >
                    {copiedEmail ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              )}
              {(settings.contactLocationEn || settings.contactLocationFa) && (
                <p className="inline-flex items-center gap-2" style={{ color: 'var(--site-muted)' }}>
                  <MapPin className="w-4 h-4 opacity-60" />
                  <span>{lang === 'fa' ? settings.contactLocationFa : settings.contactLocationEn}</span>
                </p>
              )}
            </div>

            {settings.socialLinks && settings.socialLinks.length > 0 && (
              <div className="mt-8 pt-6 border-t" style={{ borderColor: 'var(--site-border)' }}>
                <p className="text-xs font-semibold mb-3" style={{ color: 'var(--site-heading)' }}>
                  {lang === 'fa' ? 'پروفایل‌های علمی و شبکه‌ها' : 'Academic & Social Profiles'}
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  {settings.socialLinks.map((s, idx) => (
                    <a
                      key={`${s.platform}_${idx}`}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline underline-offset-4"
                      style={{ color: 'var(--site-link)' }}
                    >
                      {s.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="md:col-span-7">
            <div
              className="p-6 sm:p-8 border rounded-sm"
              style={{
                backgroundColor: 'var(--site-surface)',
                borderColor: 'var(--site-border)',
              }}
            >
              {submitted ? (
                <div className="py-12 text-center">
                  <h2 className="font-display text-2xl font-semibold mb-3" style={{ color: 'var(--site-heading)' }}>
                    {lang === 'fa' ? 'پیام شما ارسال شد' : 'Message received'}
                  </h2>
                  <p className="text-sm mb-6" style={{ color: 'var(--site-muted)' }}>
                    {lang === 'fa'
                      ? 'این نسخه بدون سرور کار می‌کند؛ پیام شما به‌صورت محلی در مرورگر ذخیره شد. برای ارسال مستقیم به نویسنده، لطفاً از نشانی ایمیل بالا استفاده کنید.'
                      : 'This static edition has no backend server; your note was saved locally in this browser. For guaranteed delivery, please also write directly to the email address listed.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="px-5 py-2 text-sm font-medium rounded-sm border"
                    style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                  >
                    {lang === 'fa' ? 'ارسال پیام جدید' : 'Send another note'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--site-text)' }}>
                        {lang === 'fa' ? 'نام و نام خانوادگی' : 'Full name'}
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border rounded-sm bg-transparent focus:outline-none"
                        style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--site-text)' }}>
                        {lang === 'fa' ? 'نشانی ایمیل' : 'Email address'}
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border rounded-sm bg-transparent focus:outline-none"
                        style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--site-text)' }}>
                      {lang === 'fa' ? 'موضوع' : 'Subject'}
                    </label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border rounded-sm bg-transparent focus:outline-none"
                      style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--site-text)' }}>
                      {lang === 'fa' ? 'متن پیام' : 'Message'}
                    </label>
                    <textarea
                      required
                      rows={6}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border rounded-sm bg-transparent focus:outline-none resize-y"
                      style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
                    />
                  </div>
                  {errorMsg && (
                    <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                      {errorMsg}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 text-sm font-medium rounded-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--site-btn-bg)',
                      color: 'var(--site-btn-text)',
                    }}
                  >
                    {submitting
                      ? lang === 'fa'
                        ? 'در حال ارسال...'
                        : 'Sending...'
                      : lang === 'fa'
                      ? 'ارسال پیام'
                      : 'Send Message'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
};
