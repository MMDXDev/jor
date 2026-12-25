export type LanguageCode = 'en' | 'fa';
export type AppearanceMode = 'light' | 'dark';
export type ArticleStatus = 'draft' | 'published' | 'scheduled';
export type DateStamp = string | number | null;

export interface ArticleThemeConfig {
  appearance: AppearanceMode;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  cardColor: string;
  borderColor: string;
  buttonColor: string;
  headingColor: string;
  linkColor: string;
  gradient?: string;
}

export interface LocalizedArticleContent {
  title: string;
  subtitle: string;
  summary: string;
  content: string;
  seoTitle?: string;
  seoDescription?: string;
  ogImage?: string;
}

export interface ArticleRecord {
  id: string;
  slug: string;
  status: ArticleStatus;
  featured: boolean;
  category: string;
  categoryFa?: string;
  tags: string[];
  coverImage: string;
  additionalImages?: string[];
  references?: string[];
  readingTime: number;
  viewCount: number;
  publishDate: string;
  scheduledFor?: string;
  authorId: string;
  authorName?: string;
  authorNameFa?: string;
  fa: LocalizedArticleContent;
  en: LocalizedArticleContent;
  theme: ArticleThemeConfig;
  createdAt?: DateStamp;
  updatedAt?: DateStamp;
}

export interface SocialLinkItem {
  platform: string;
  label: string;
  url: string;
}

export interface NavMenuItem {
  labelEn: string;
  labelFa: string;
  path: string;
}

export interface SiteSettingsRecord {
  id: string;
  siteNameEn: string;
  siteNameFa: string;
  taglineEn?: string;
  taglineFa?: string;
  logoUrl?: string;
  faviconUrl?: string;
  defaultLanguage: LanguageCode;
  defaultAppearance: AppearanceMode;
  defaultTheme: ArticleThemeConfig;
  heroTitleEn?: string;
  heroTitleFa?: string;
  heroSubtitleEn?: string;
  heroSubtitleFa?: string;
  heroImage?: string;
  authorNameEn?: string;
  authorNameFa?: string;
  authorRoleEn?: string;
  authorRoleFa?: string;
  aboutTitleEn?: string;
  aboutTitleFa?: string;
  aboutBioEn?: string;
  aboutBioFa?: string;
  aboutImage?: string;
  researchInterestsEn?: string;
  researchInterestsFa?: string;
  contactEmail?: string;
  contactLocationEn?: string;
  contactLocationFa?: string;
  socialLinks?: SocialLinkItem[];
  navItems?: NavMenuItem[];
  footerTextEn?: string;
  footerTextFa?: string;
  updatedAt?: DateStamp;
}

export interface MediaItemRecord {
  id: string;
  name: string;
  url: string;
  storagePath?: string;
  folder: string;
  alt?: string;
  contentType?: string;
  sizeBytes?: number;
  uploadedBy: string;
  createdAt?: DateStamp;
}

export interface ActivityLogRecord {
  id: string;
  action: string;
  targetTitle: string;
  targetType: 'article' | 'theme' | 'media' | 'settings';
  actorId: string;
  createdAt?: DateStamp;
}

export interface ContactMessageRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'unread' | 'read';
  createdAt?: DateStamp;
}

export type ImageSlotId =
  | 'home_hero'
  | 'home_intro'
  | 'about_profile'
  | 'articles_banner'
  | 'featured_fallback'
  | 'home_banner'
  | 'site_logo'
  | 'site_favicon'
  | 'seo_og_default';

export interface SiteImageSlot {
  id: ImageSlotId;
  labelEn: string;
  labelFa: string;
  descriptionEn?: string;
  descriptionFa?: string;
  section: string;
  url: string;
  fileName?: string;
  altEn?: string;
  altFa?: string;
}

export interface CategoryImageEntry {
  url: string;
  fileName?: string;
  altEn?: string;
  altFa?: string;
}

export interface SiteImagesConfig {
  version: number;
  updatedAt?: string;
  slots: Record<ImageSlotId, SiteImageSlot>;
  categories: Record<string, CategoryImageEntry>;
}
