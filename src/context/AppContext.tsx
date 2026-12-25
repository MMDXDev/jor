import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchSiteImagesConfig, fetchSiteSettings, getStaticSiteImagesConfig } from '../lib/db';
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME, DEFAULT_SITE_SETTINGS } from '../lib/defaults';
import { getContrastingTextColor, isSafeCssGradient, isSafeImageUrl } from '../lib/validation';
import type {
  AppearanceMode,
  ArticleThemeConfig,
  LanguageCode,
  SiteImagesConfig,
  SiteSettingsRecord,
} from '../types';

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface AppContextValue {
  settings: SiteSettingsRecord;
  settingsLoaded: boolean;
  refreshSettings: () => Promise<void>;
  setLocalSettings: (next: SiteSettingsRecord) => void;

  siteImages: SiteImagesConfig;
  refreshSiteImages: () => Promise<void>;
  setLocalSiteImages: (next: SiteImagesConfig) => void;

  lang: LanguageCode;
  setLang: (next: LanguageCode) => void;
  toggleLang: () => void;

  appearance: AppearanceMode;
  setAppearance: (next: AppearanceMode) => void;
  toggleAppearance: () => void;

  activeArticleTheme: ArticleThemeConfig | null;
  setActiveArticleTheme: (theme: ArticleThemeConfig | null) => void;

  notify: (message: string, tone?: ToastItem['tone']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeToDocument(
  theme: ArticleThemeConfig,
  isArticleOverride: boolean
) {
  const root = document.documentElement;
  if (theme.appearance === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const safe = (val: string | undefined, fallback: string) =>
    val && val.trim().length > 0 ? val.trim() : fallback;

  const bg = safe(theme.backgroundColor, theme.appearance === 'dark' ? '#0f1115' : '#faf9f6');
  const card = safe(theme.cardColor, theme.appearance === 'dark' ? '#161920' : '#ffffff');
  const text = safe(theme.textColor, theme.appearance === 'dark' ? '#f0eee9' : '#1c1b18');
  const border = safe(theme.borderColor, theme.appearance === 'dark' ? '#282d3a' : '#e4e1d9');
  const primary = safe(theme.primaryColor, theme.appearance === 'dark' ? '#8ab4f8' : '#1b3b6f');
  const secondary = safe(theme.secondaryColor, primary);
  const accent = safe(theme.accentColor, primary);
  const heading = safe(theme.headingColor, theme.appearance === 'dark' ? '#faf9f6' : '#121210');
  const link = safe(theme.linkColor, primary);
  const btnBg = safe(theme.buttonColor, primary);
  const btnText = getContrastingTextColor(btnBg);
  const muted = theme.appearance === 'dark' ? 'rgba(240, 238, 233, 0.66)' : 'rgba(28, 27, 24, 0.62)';
  const surfaceAlt =
    theme.appearance === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)';

  root.style.setProperty('--site-bg', bg);
  root.style.setProperty('--site-surface', card);
  root.style.setProperty('--site-surface-alt', surfaceAlt);
  root.style.setProperty('--site-text', text);
  root.style.setProperty('--site-muted', muted);
  root.style.setProperty('--site-border', border);
  root.style.setProperty('--site-primary', primary);
  root.style.setProperty('--site-secondary', secondary);
  root.style.setProperty('--site-accent', accent);
  root.style.setProperty('--site-heading', heading);
  root.style.setProperty('--site-link', link);
  root.style.setProperty('--site-btn-bg', btnBg);
  root.style.setProperty('--site-btn-text', btnText);
  root.style.setProperty(
    '--site-hero-gradient',
    isArticleOverride && theme.gradient && isSafeCssGradient(theme.gradient)
      ? theme.gradient
      : 'none'
  );
  root.dataset.articleTheme = isArticleOverride ? 'true' : 'false';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SiteSettingsRecord>(DEFAULT_SITE_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [siteImages, setSiteImages] = useState<SiteImagesConfig>(() => getStaticSiteImagesConfig());

  const [lang, setLangState] = useState<LanguageCode>(() => {
    const stored = localStorage.getItem('nashr_lang');
    return stored === 'fa' || stored === 'en' ? stored : 'en';
  });

  const [appearance, setAppearanceState] = useState<AppearanceMode>(() => {
    const stored = localStorage.getItem('nashr_appearance');
    return stored === 'dark' || stored === 'light' ? stored : 'light';
  });

  const [activeArticleTheme, setActiveArticleTheme] = useState<ArticleThemeConfig | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const applyFavicon = useCallback((faviconUrl?: string) => {
    const clean = faviconUrl?.trim() || '';
    const existing = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (clean && isSafeImageUrl(clean)) {
      const iconEl = existing || document.createElement('link');
      iconEl.rel = 'icon';
      iconEl.href = clean;
      if (!existing) document.head.appendChild(iconEl);
    } else if (existing) {
      existing.remove();
    }
  }, []);

  const refreshSiteImages = useCallback(async () => {
    const loadedImages = await fetchSiteImagesConfig();
    setSiteImages(loadedImages);
    applyFavicon(loadedImages.slots.site_favicon?.url);
  }, [applyFavicon]);

  const setLocalSiteImages = useCallback(
    (next: SiteImagesConfig) => {
      setSiteImages(next);
      applyFavicon(next.slots.site_favicon?.url);
    },
    [applyFavicon]
  );

  const refreshSettings = useCallback(async () => {
    const loaded = await fetchSiteSettings();
    setSettings(loaded);
    setSettingsLoaded(true);

    if (!localStorage.getItem('nashr_lang') && loaded.defaultLanguage) {
      setLangState(loaded.defaultLanguage);
    }
    if (!localStorage.getItem('nashr_appearance') && loaded.defaultAppearance) {
      setAppearanceState(loaded.defaultAppearance);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
    void refreshSiteImages();
  }, [refreshSettings, refreshSiteImages]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    if (activeArticleTheme) {
      applyThemeToDocument(activeArticleTheme, true);
    } else {
      const baseTheme =
        appearance === 'dark'
          ? settings.defaultTheme?.appearance === 'dark'
            ? settings.defaultTheme
            : DEFAULT_DARK_THEME
          : settings.defaultTheme?.appearance === 'light'
          ? settings.defaultTheme
          : DEFAULT_LIGHT_THEME;
      applyThemeToDocument({ ...baseTheme, appearance }, false);
    }
  }, [activeArticleTheme, appearance, settings.defaultTheme]);

  const setLang = useCallback((next: LanguageCode) => {
    setLangState(next);
    localStorage.setItem('nashr_lang', next);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'fa' : 'en');
  }, [lang, setLang]);

  const setAppearance = useCallback((next: AppearanceMode) => {
    setAppearanceState(next);
    localStorage.setItem('nashr_appearance', next);
  }, []);

  const toggleAppearance = useCallback(() => {
    setAppearance(appearance === 'light' ? 'dark' : 'light');
  }, [appearance, setAppearance]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      settingsLoaded,
      refreshSettings,
      setLocalSettings: setSettings,
      siteImages,
      refreshSiteImages,
      setLocalSiteImages,
      lang,
      setLang,
      toggleLang,
      appearance,
      setAppearance,
      toggleAppearance,
      activeArticleTheme,
      setActiveArticleTheme,
      notify,
    }),
    [
      settings,
      settingsLoaded,
      refreshSettings,
      siteImages,
      refreshSiteImages,
      setLocalSiteImages,
      lang,
      setLang,
      toggleLang,
      appearance,
      setAppearance,
      toggleAppearance,
      activeArticleTheme,
      notify,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-6 end-6 z-50 flex flex-col gap-2 max-w-sm"
          role="status"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="px-4 py-3 rounded-lg text-sm shadow-lg border themed-transition"
              style={{
                backgroundColor: 'var(--site-surface)',
                borderColor:
                  toast.tone === 'error'
                    ? '#dc2626'
                    : toast.tone === 'success'
                    ? '#16a34a'
                    : 'var(--site-border)',
                color: 'var(--site-text)',
              }}
            >
              {toast.message}
            </div>
          ))}
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
