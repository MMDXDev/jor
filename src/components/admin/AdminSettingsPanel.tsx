import { Download, Plus, Trash2, Upload } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  exportSettingsAsJson,
  getLocalSettingsDiffCount,
  saveSiteSettings,
} from '../../lib/db';
import { validateSiteSettings } from '../../lib/validation';
import type { NavMenuItem, SiteSettingsRecord, SocialLinkItem } from '../../types';

interface AdminSettingsPanelProps {
  initialSettings: SiteSettingsRecord;
  actorId: string;
  onSaved: (next: SiteSettingsRecord) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onOpenImagesTab?: () => void;
}

export const AdminSettingsPanel: React.FC<AdminSettingsPanelProps> = ({
  initialSettings,
  actorId,
  onSaved,
  onNotify,
  onOpenImagesTab,
}) => {
  const [form, setForm] = useState<SiteSettingsRecord>({ ...initialSettings });
  const [saving, setSaving] = useState(false);
  const [importError, setImportError] = useState('');
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm({ ...initialSettings });
  }, [initialSettings]);

  const pendingDiffs = getLocalSettingsDiffCount();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { updatedAt, ...payload } = form;
      await saveSiteSettings(payload, actorId);
      onSaved(form);
      onNotify('Website settings saved locally. Export site-settings.json to persist in the repository.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImportSettings = async (file: File) => {
    setImportError('');
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('Selected file is not valid JSON.');
      }

      const { settings: validSettings, errors } = validateSiteSettings(parsed, form);
      if (!validSettings || errors.length > 0) {
        const msg = errors.join(' | ') || 'Invalid site-settings.json file.';
        setImportError(msg);
        onNotify('Import rejected — previous settings were preserved.', 'error');
        return;
      }

      const { updatedAt: _u, ...payload } = validSettings;
      await saveSiteSettings(payload, actorId);
      setForm(validSettings);
      onSaved(validSettings);
      onNotify('Imported site-settings.json locally. Export and run npm run settings:import to publish.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import settings JSON.';
      setImportError(msg);
      onNotify('Import failed — previous settings were preserved.', 'error');
    }
  };

  const updateSocial = (idx: number, patch: Partial<SocialLinkItem>) => {
    const next = [...(form.socialLinks || [])];
    next[idx] = { ...next[idx], ...patch };
    setForm({ ...form, socialLinks: next });
  };

  const updateNav = (idx: number, patch: Partial<NavMenuItem>) => {
    const next = [...(form.navItems || [])];
    next[idx] = { ...next[idx], ...patch };
    setForm({ ...form, navItems: next });
  };

  const fieldCls =
    'w-full px-3 py-2 text-sm border rounded-sm bg-transparent focus:outline-none';

  return (
    <form onSubmit={handleSave} className="space-y-10 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--site-border)' }}>
        <div>
          <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
            Website Settings
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--site-muted)' }}>
            Configure site identity, homepage copy, author profile, navigation, and social links.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border rounded-sm hover:opacity-85 whitespace-nowrap"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={() => {
              exportSettingsAsJson(form);
              onNotify('Exported site-settings.json (compatible with src/content/site-settings.json).', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border rounded-sm hover:opacity-85 whitespace-nowrap"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-medium rounded-sm disabled:opacity-50"
            style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
          >
            {saving ? 'Saving…' : 'Save All Settings'}
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportSettings(f);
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

      {pendingDiffs > 0 && (
        <div
          className="px-4 py-3 text-xs border rounded-sm flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--site-accent)', backgroundColor: 'var(--site-surface)', color: 'var(--site-muted)' }}
        >
          <span>
            <strong style={{ color: 'var(--site-heading)' }}>{pendingDiffs} unsynced local setting field(s).</strong>{' '}
            Export <code>site-settings.json</code> and place it at <code>src/content/site-settings.json</code> (or run{' '}
            <code>npm run settings:import -- site-settings.json</code>) to publish permanently.
          </span>
        </div>
      )}

      {/* Identity & Defaults */}
      <section className="space-y-5">
        <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
          Identity &amp; Defaults
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Site Name (English)</span>
            <input type="text" value={form.siteNameEn} onChange={(e) => setForm({ ...form, siteNameEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Site Name (Persian)</span>
            <input type="text" dir="rtl" value={form.siteNameFa} onChange={(e) => setForm({ ...form, siteNameFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Tagline (English)</span>
            <input type="text" value={form.taglineEn || ''} onChange={(e) => setForm({ ...form, taglineEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Tagline (Persian)</span>
            <input type="text" dir="rtl" value={form.taglineFa || ''} onChange={(e) => setForm({ ...form, taglineFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Default Language</span>
            <select value={form.defaultLanguage} onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value as 'en' | 'fa' })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }}>
              <option value="en">English (LTR)</option>
              <option value="fa">Persian (RTL)</option>
            </select>
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Default Appearance</span>
            <select value={form.defaultAppearance} onChange={(e) => setForm({ ...form, defaultAppearance: e.target.value as 'light' | 'dark' })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }}>
              <option value="light">Light mode</option>
              <option value="dark">Dark mode</option>
            </select>
          </label>
        </div>
        <div
          className="px-4 py-3 text-xs border rounded-sm flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)', color: 'var(--site-muted)' }}
        >
          <span>
            Header logo, favicon, homepage hero, homepage intro portrait, About page portrait, banners, and category images are managed independently in <strong>Site Images</strong>.
          </span>
          {onOpenImagesTab && (
            <button
              type="button"
              onClick={onOpenImagesTab}
              className="underline font-medium shrink-0"
              style={{ color: 'var(--site-link)' }}
            >
              Open Site Images
            </button>
          )}
        </div>
      </section>

      {/* Homepage Hero */}
      <section className="space-y-5 pt-8 border-t" style={{ borderColor: 'var(--site-border)' }}>
        <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
          Homepage Hero Content
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Hero Headline (EN)</span>
            <input type="text" value={form.heroTitleEn || ''} onChange={(e) => setForm({ ...form, heroTitleEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Hero Headline (FA)</span>
            <input type="text" dir="rtl" value={form.heroTitleFa || ''} onChange={(e) => setForm({ ...form, heroTitleFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Hero Subtitle (EN)</span>
            <textarea rows={3} value={form.heroSubtitleEn || ''} onChange={(e) => setForm({ ...form, heroSubtitleEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Hero Subtitle (FA)</span>
            <textarea rows={3} dir="rtl" value={form.heroSubtitleFa || ''} onChange={(e) => setForm({ ...form, heroSubtitleFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
        </div>
      </section>

      {/* About & Author */}
      <section className="space-y-5 pt-8 border-t" style={{ borderColor: 'var(--site-border)' }}>
        <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
          About &amp; Author Profile
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Author Name (EN)</span>
            <input type="text" value={form.authorNameEn || ''} onChange={(e) => setForm({ ...form, authorNameEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Author Name (FA)</span>
            <input type="text" dir="rtl" value={form.authorNameFa || ''} onChange={(e) => setForm({ ...form, authorNameFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Author Role (EN)</span>
            <input type="text" value={form.authorRoleEn || ''} onChange={(e) => setForm({ ...form, authorRoleEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Author Role (FA)</span>
            <input type="text" dir="rtl" value={form.authorRoleFa || ''} onChange={(e) => setForm({ ...form, authorRoleFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Biography (EN)</span>
            <textarea rows={5} value={form.aboutBioEn || ''} onChange={(e) => setForm({ ...form, aboutBioEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Biography (FA)</span>
            <textarea rows={5} dir="rtl" value={form.aboutBioFa || ''} onChange={(e) => setForm({ ...form, aboutBioFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Research Interests (EN)</span>
            <input type="text" value={form.researchInterestsEn || ''} onChange={(e) => setForm({ ...form, researchInterestsEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Research Interests (FA)</span>
            <input type="text" dir="rtl" value={form.researchInterestsFa || ''} onChange={(e) => setForm({ ...form, researchInterestsFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
        </div>
      </section>

      {/* Contact & Footer */}
      <section className="space-y-5 pt-8 border-t" style={{ borderColor: 'var(--site-border)' }}>
        <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
          Contact &amp; Footer
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Public Contact Email</span>
            <input type="email" value={form.contactEmail || ''} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Location (EN)</span>
            <input type="text" value={form.contactLocationEn || ''} onChange={(e) => setForm({ ...form, contactLocationEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Location (FA)</span>
            <input type="text" dir="rtl" value={form.contactLocationFa || ''} onChange={(e) => setForm({ ...form, contactLocationFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Footer Copyright (EN)</span>
            <input type="text" value={form.footerTextEn || ''} onChange={(e) => setForm({ ...form, footerTextEn: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="block">
            <span className="block text-xs mb-1" style={{ color: 'var(--site-muted)' }}>Footer Copyright (FA)</span>
            <input type="text" dir="rtl" value={form.footerTextFa || ''} onChange={(e) => setForm({ ...form, footerTextFa: e.target.value })} className={fieldCls} style={{ borderColor: 'var(--site-border)' }} />
          </label>
        </div>
      </section>

      {/* Navigation Menu */}
      <section className="space-y-4 pt-8 border-t" style={{ borderColor: 'var(--site-border)' }}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
            Navigation Menu
          </h2>
          {(form.navItems || []).length < 8 && (
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  navItems: [...(form.navItems || []), { labelEn: 'Link', labelFa: 'پیوند', path: '/articles' }],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 border rounded-sm"
              style={{ borderColor: 'var(--site-border)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add item
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          {(form.navItems || []).map((item, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <input type="text" placeholder="Label EN" value={item.labelEn} onChange={(e) => updateNav(idx, { labelEn: e.target.value })} className={`sm:col-span-4 ${fieldCls}`} style={{ borderColor: 'var(--site-border)' }} />
              <input type="text" dir="rtl" placeholder="برچسب فارسی" value={item.labelFa} onChange={(e) => updateNav(idx, { labelFa: e.target.value })} className={`sm:col-span-4 ${fieldCls}`} style={{ borderColor: 'var(--site-border)' }} />
              <input type="text" placeholder="/path" value={item.path} onChange={(e) => updateNav(idx, { path: e.target.value })} className={`sm:col-span-3 font-mono-data ${fieldCls}`} style={{ borderColor: 'var(--site-border)' }} />
              <button
                type="button"
                aria-label="Remove nav item"
                onClick={() => setForm({ ...form, navItems: (form.navItems || []).filter((_, i) => i !== idx) })}
                className="sm:col-span-1 p-2 text-red-600 dark:text-red-400 justify-self-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Social Links */}
      <section className="space-y-4 pt-8 border-t" style={{ borderColor: 'var(--site-border)' }}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
            Social &amp; Academic Links
          </h2>
          {(form.socialLinks || []).length < 10 && (
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  socialLinks: [...(form.socialLinks || []), { platform: 'website', label: 'Website', url: 'https://' }],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 border rounded-sm"
              style={{ borderColor: 'var(--site-border)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add link
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          {(form.socialLinks || []).map((link, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <input type="text" placeholder="Platform" value={link.platform} onChange={(e) => updateSocial(idx, { platform: e.target.value })} className={`sm:col-span-3 ${fieldCls}`} style={{ borderColor: 'var(--site-border)' }} />
              <input type="text" placeholder="Display label" value={link.label} onChange={(e) => updateSocial(idx, { label: e.target.value })} className={`sm:col-span-3 ${fieldCls}`} style={{ borderColor: 'var(--site-border)' }} />
              <input type="url" placeholder="https://..." value={link.url} onChange={(e) => updateSocial(idx, { url: e.target.value })} className={`sm:col-span-5 ${fieldCls}`} style={{ borderColor: 'var(--site-border)' }} />
              <button
                type="button"
                aria-label="Remove social link"
                onClick={() => setForm({ ...form, socialLinks: (form.socialLinks || []).filter((_, i) => i !== idx) })}
                className="sm:col-span-1 p-2 text-red-600 dark:text-red-400 justify-self-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

    </form>
  );
};
