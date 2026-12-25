import { RotateCcw } from 'lucide-react';
import React from 'react';
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME, THEME_PRESETS } from '../../lib/defaults';
import { getContrastingTextColor, isSafeCssGradient } from '../../lib/validation';
import type { ArticleThemeConfig } from '../../types';

interface ThemeCustomizerProps {
  value: ArticleThemeConfig;
  onChange: (next: ArticleThemeConfig) => void;
  sampleTitle?: string;
  sampleSummary?: string;
}

const COLOR_FIELDS: Array<{ key: keyof ArticleThemeConfig; label: string }> = [
  { key: 'primaryColor', label: 'Primary color' },
  { key: 'secondaryColor', label: 'Secondary color' },
  { key: 'accentColor', label: 'Accent color' },
  { key: 'backgroundColor', label: 'Background color' },
  { key: 'textColor', label: 'Text color' },
  { key: 'cardColor', label: 'Card color' },
  { key: 'borderColor', label: 'Border color' },
  { key: 'buttonColor', label: 'Button color' },
  { key: 'headingColor', label: 'Heading color' },
  { key: 'linkColor', label: 'Link color' },
];

export const ThemeCustomizer: React.FC<ThemeCustomizerProps> = ({
  value,
  onChange,
  sampleTitle = 'The Geometry of Quiet: Acoustic Behavior in Vaults',
  sampleSummary = 'When a reader opens this essay, the entire header, navigation, reading bar, typography, cards, and footer seamlessly adopt these colors.',
}) => {
  const updateField = (key: keyof ArticleThemeConfig, val: string) => {
    onChange({ ...value, [key]: val });
  };

  const btnText = getContrastingTextColor(value.buttonColor || value.primaryColor || '#1b3b6f');
  const safeGrad = isSafeCssGradient(value.gradient) && value.gradient ? value.gradient : 'none';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Controls */}
      <div className="xl:col-span-7 space-y-6">
        {/* Presets */}
        <div>
          <p className="text-xs font-semibold mb-2.5" style={{ color: 'var(--site-heading)' }}>
            Editorial Presets
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => onChange({ ...preset.theme })}
                className="p-2.5 border rounded-sm text-start transition-colors hover:opacity-90"
                style={{
                  borderColor: 'var(--site-border)',
                  backgroundColor: preset.theme.backgroundColor,
                  color: preset.theme.headingColor,
                }}
              >
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: preset.theme.primaryColor }} />
                  <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: preset.theme.accentColor }} />
                  <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: preset.theme.cardColor }} />
                </div>
                <span className="block text-xs font-medium truncate">{preset.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Light / Dark Appearance + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t" style={{ borderColor: 'var(--site-border)' }}>
          <div className="inline-flex items-center p-1 border rounded-sm" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
            <button
              type="button"
              onClick={() => onChange({ ...value, appearance: 'light' })}
              className="px-3.5 py-1.5 text-xs font-medium rounded-sm"
              style={
                value.appearance === 'light'
                  ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                  : { color: 'var(--site-muted)' }
              }
            >
              Light appearance
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, appearance: 'dark' })}
              className="px-3.5 py-1.5 text-xs font-medium rounded-sm"
              style={
                value.appearance === 'dark'
                  ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                  : { color: 'var(--site-muted)' }
              }
            >
              Dark appearance
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onChange(value.appearance === 'dark' ? { ...DEFAULT_DARK_THEME } : { ...DEFAULT_LIGHT_THEME })
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 border rounded-sm hover:opacity-80"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to default
          </button>
        </div>

        {/* 10 Color Pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {COLOR_FIELDS.map(({ key, label }) => {
            const val = (value[key] as string) || '#000000';
            return (
              <label key={key} className="block">
                <span className="block text-xs mb-1.5" style={{ color: 'var(--site-muted)' }}>
                  {label}
                </span>
                <div
                  className="flex items-center gap-2 border rounded-sm px-2 py-1.5"
                  style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
                >
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(val) ? val : '#1b3b6f'}
                    onChange={(e) => updateField(key, e.target.value)}
                    className="w-7 h-7 rounded-sm border-0 p-0 cursor-pointer bg-transparent shrink-0"
                  />
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => updateField(key, e.target.value)}
                    className="w-full text-xs font-mono-data bg-transparent focus:outline-none"
                    style={{ color: 'var(--site-text)' }}
                  />
                </div>
              </label>
            );
          })}
        </div>

        {/* Optional Gradient */}
        <label className="block">
          <span className="block text-xs mb-1.5" style={{ color: 'var(--site-muted)' }}>
            Optional header gradient (CSS linear-gradient or radial-gradient)
          </span>
          <input
            type="text"
            value={value.gradient || ''}
            onChange={(e) => updateField('gradient', e.target.value)}
            placeholder="linear-gradient(180deg, #efe8dc 0%, #f7f4ee 100%)"
            className="w-full px-3 py-2 text-xs font-mono-data border rounded-sm bg-transparent focus:outline-none"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          />
        </label>
      </div>

      {/* Live Preview Panel */}
      <div className="xl:col-span-5 xl:sticky xl:top-6">
        <p className="text-xs font-semibold mb-2.5" style={{ color: 'var(--site-heading)' }}>
          Live Article Theme Preview
        </p>
        <div
          className="border rounded-sm overflow-hidden shadow-sm"
          style={{
            backgroundColor: value.backgroundColor,
            color: value.textColor,
            borderColor: value.borderColor,
          }}
        >
          {/* Mini Header */}
          <div
            className="px-5 py-3 flex items-center justify-between border-b text-xs"
            style={{ borderColor: value.borderColor }}
          >
            <span className="font-display font-semibold text-sm" style={{ color: value.headingColor }}>
              Nashr Journal
            </span>
            <div className="flex items-center gap-3 opacity-80">
              <span>Articles</span>
              <span style={{ color: value.linkColor }}>About</span>
            </div>
          </div>
          {/* Reading progress bar */}
          <div className="h-[3px] w-full" style={{ backgroundColor: 'transparent' }}>
            <div className="h-full w-3/5" style={{ backgroundColor: value.accentColor }} />
          </div>

          {/* Mini Hero Gradient Header */}
          <div
            className="px-5 py-7 border-b"
            style={{
              borderColor: value.borderColor,
              backgroundImage: safeGrad,
            }}
          >
            <p className="text-[11px] font-medium mb-2" style={{ color: value.accentColor }}>
              Architecture · 9 min read
            </p>
            <h4
              className="font-display text-xl font-semibold leading-snug mb-2.5"
              style={{ color: value.headingColor }}
            >
              {sampleTitle}
            </h4>
            <p className="text-xs leading-relaxed opacity-85 mb-5">{sampleSummary}</p>
            <div className="flex items-center gap-3">
              <span
                className="inline-block px-3.5 py-1.5 text-xs font-medium rounded-sm"
                style={{ backgroundColor: value.buttonColor, color: btnText }}
              >
                Read Paper
              </span>
              <span className="text-xs underline underline-offset-4" style={{ color: value.linkColor }}>
                Share link
              </span>
            </div>
          </div>

          {/* Mini Surface Card */}
          <div className="p-5">
            <div
              className="p-4 border rounded-sm"
              style={{
                backgroundColor: value.cardColor,
                borderColor: value.borderColor,
              }}
            >
              <p className="text-xs font-semibold mb-1" style={{ color: value.headingColor }}>
                Section Preview
              </p>
              <p className="text-xs leading-relaxed opacity-80">
                Cards, dividers, headings, inline{' '}
                <span className="underline" style={{ color: value.linkColor }}>
                  hyperlinks
                </span>
                , and buttons reflect your article identity consistently across the full page.
              </p>
            </div>
          </div>

          {/* Mini Footer */}
          <div
            className="px-5 py-3 border-t text-[11px] flex justify-between"
            style={{
              backgroundColor: value.cardColor,
              borderColor: value.borderColor,
              color: value.secondaryColor,
            }}
          >
            <span>© 2026 Nashr Journal</span>
            <span style={{ color: value.accentColor }}>Bilingual Edition</span>
          </div>
        </div>
      </div>
    </div>
  );
};
