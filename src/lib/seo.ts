export function updateDocumentMeta(meta: {
  title: string;
  description: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  robots?: 'index, follow' | 'noindex, nofollow';
  lang?: 'en' | 'fa';
  jsonLd?: Record<string, unknown>;
}) {
  document.title = meta.title;

  const setMeta = (selector: string, attr: string, value: string) => {
    let el = document.querySelector(selector);
    if (!el) {
      el = document.createElement('meta');
      const key = selector.includes('property=') ? 'property' : 'name';
      const match = selector.match(/="([^"]+)"/);
      if (match) el.setAttribute(key, match[1]);
      document.head.appendChild(el);
    }
    el.setAttribute(attr, value);
  };

  const canonicalUrl = window.location.origin + window.location.pathname;
  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = canonicalUrl;

  setMeta('meta[name="description"]', 'content', meta.description);
  setMeta('meta[name="robots"]', 'content', meta.robots || 'index, follow');
  setMeta('meta[property="og:type"]', 'content', meta.ogType || 'website');
  setMeta('meta[property="og:url"]', 'content', canonicalUrl);
  setMeta('meta[property="og:title"]', 'content', meta.title);
  setMeta('meta[property="og:description"]', 'content', meta.description);
  setMeta('meta[name="twitter:title"]', 'content', meta.title);
  setMeta('meta[name="twitter:description"]', 'content', meta.description);
  if (meta.ogImage) {
    const absoluteImg = meta.ogImage.startsWith('/')
      ? `${window.location.origin}${meta.ogImage}`
      : meta.ogImage;
    setMeta('meta[property="og:image"]', 'content', absoluteImg);
    setMeta('meta[name="twitter:image"]', 'content', absoluteImg);
  }
  if (meta.lang) {
    setMeta('meta[property="og:locale"]', 'content', meta.lang === 'fa' ? 'fa_IR' : 'en_US');
  }

  if (meta.jsonLd) {
    let ld = document.querySelector<HTMLScriptElement>('script[data-dynamic-ld="true"]');
    if (!ld) {
      ld = document.createElement('script');
      ld.type = 'application/ld+json';
      ld.setAttribute('data-dynamic-ld', 'true');
      document.head.appendChild(ld);
    }
    ld.textContent = JSON.stringify(meta.jsonLd);
  }
}

export function generateSitemapXml(
  baseUrl: string,
  slugs: Array<{ slug: string; publishDate: string }>
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const staticPaths = ['/', '/articles', '/about', '/contact', '/search'];
  const urls = [
    ...staticPaths.map(
      (p) => `  <url><loc>${escapeXml(cleanBase + p)}</loc><changefreq>weekly</changefreq></url>`
    ),
    ...slugs.map(
      (a) =>
        `  <url><loc>${escapeXml(`${cleanBase}/articles/${a.slug}`)}</loc><lastmod>${escapeXml(
          a.publishDate || new Date().toISOString().slice(0, 10)
        )}</lastmod><changefreq>monthly</changefreq></url>`
    ),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
    '\n'
  )}\n</urlset>`;
}

export function generateRobotsTxt(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    cleanBase ? `Sitemap: ${cleanBase}/sitemap.xml` : 'Sitemap: /sitemap.xml',
    '',
  ].join('\n');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
