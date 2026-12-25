# راهنمای جامع انتشار دائمی تغییرات Nashr Journal در GitHub و استقرار مجدد

این راهنما توضیح می‌دهد چگونه تمام تغییراتی که در پنل مدیریت (`/admin`) ایجاد کرده‌اید (و فعلاً در `localStorage` مرورگر شما ذخیره شده‌اند) را به‌صورت دائمی در فایل‌های اصلی پروژه ذخیره کنید تا **برای تمام بازدیدکنندگان** نمایش داده شوند.

> **نکته امنیتی مهم:** در بخش Frontend این پروژه **هیچ توکن GitHub، کلید محرمانه یا وابستگی به Firebase/دیتابیس** وجود ندارد. تمام عملیات انتقال از طریق فایل‌های JSON محلی و ابزارهای استاندارد Git انجام می‌شود.

---

## ۱. ساختار فایل‌های اصلی محتوا در پروژه

فایل‌های خروجی پنل مدیریت دقیقاً با ساختار زیر در پروژه سازگار هستند:

- **`src/content/site-settings.json`** — تنظیمات اصلی سایت (نام برند، بیوگرافی فارسی و انگلیسی، اطلاعات نویسنده، ایمیل، منوها، شبکه‌های اجتماعی، پالت رنگ و فوتر).
- **`src/content/site-images.json`** — تصاویر مستقل تمام بخش‌های سایت (تصویر پروفایل/نویسنده، هیرو، برندینگ، دسته‌بندی‌ها و غیره).
- **`src/content/articles/*.json`** — فایل‌های مستقل هر مقاله (هر مقاله یک فایل JSON با نام `<slug>.json`).
- **`src/assets/images/`** — محل نگهداری فایل‌های تصویری محلی (در صورت استفاده از مسیر محلی به‌جای Data URL یا لینک خارجی).

> سیستم `localStorage` همچنان در مرورگر حفظ می‌شود؛ یعنی هیچ‌کدام از اطلاعات فعلی شما در پنل مدیریت حذف نمی‌شوند تا زمانی که خودتان بخواهید آن‌ها را بازنشانی کنید.

---

## ۲. روش پیشنهادی (یکپارچه): خروجی Full Backup و انتقال اتمیک

این روش ساده‌ترین و امن‌ترین راه برای انتقال هم‌زمان **تنظیمات + تصاویر بخش‌ها + تمام مقالات** است.

### گام ۲-۱: گرفتن خروجی کامل از پنل مدیریت
1. وارد پنل مدیریت (`/admin`) شوید.
2. در بخش **Local Mode** روی دکمه **Export Full Backup (JSON)** کلیک کنید.
3. فایل **`nashr-full-backup.json`** دانلود می‌شود. این فایل شامل `siteSettings`، `siteImages`، `articles` و رسانه‌های محلی (`media`) است.

### گام ۲-۲: تست امن (Dry Run) بدون تغییر فایل‌ها
فایل `nashr-full-backup.json` را در ریشه پروژه قرار دهید و دستور زیر را اجرا کنید:

```bash
npm run data:import -- nashr-full-backup.json --dry-run
```

اگر خطایی در ساختار JSON، ایمیل، رنگ‌ها، آدرس تصاویر یا فیلدهای مقاله وجود داشته باشد، اسکریپت با پیام خطای دقیق متوقف می‌شود و **هیچ فایلی در پروژه تغییر نمی‌کند**.

### گام ۲-۳: اعمال دائمی تغییرات به فایل‌های پروژه
پس از موفق بودن تست `--dry-run`، دستور زیر را اجرا کنید:

```bash
npm run data:import -- nashr-full-backup.json
```

این اسکریپت:
- تمام داده‌ها را ابتدا در یک پوشه موقت (`tmp`) اعتبارسنجی و آماده‌سازی می‌کند (عملیات اتمیک).
- `src/content/site-settings.json` را با ادغام امن به‌روزرسانی می‌کند.
- `src/content/site-images.json` را با حفظ اسلات‌های مستقل به‌روزرسانی می‌کند.
- مقالات جدید یا ویرایش‌شده را در `src/content/articles/<slug>.json` ذخیره می‌کند و **هیچ مقاله قبلی را حذف نمی‌کند**.
- فایل‌های `public/sitemap.xml` و `public/robots.txt` را به‌روزرسانی می‌کند.

---

## ۳. روش جزئی: خروجی و انتقال تک‌تک بخش‌ها

اگر فقط یک بخش را تغییر داده‌اید، می‌توانید همان بخش را جداگانه منتقل کنید:

### الف) فقط تنظیمات سایت (`site-settings.json`)
1. در `/admin` ← تب **Settings**، روی **Export JSON** کلیک کنید (یا در بخش Local Mode روی **Export site-settings.json** بزنید).
2. تست امن:
   ```bash
   npm run settings:import -- site-settings.json --dry-run
   ```
3. اعمال دائمی در `src/content/site-settings.json`:
   ```bash
   npm run settings:import -- site-settings.json
   ```

### ب) فقط تصاویر بخش‌های سایت (`site-images.json`)
1. در `/admin` ← تب **Images** (یا بخش Local Mode)، فایل **`site-images.json`** را خروجی بگیرید.
2. تست امن و اعمال:
   ```bash
   npm run images:import -- site-images.json --dry-run
   npm run images:import -- site-images.json
   ```
   *(جزئیات کامل‌تر در فایل `GUIDE_IMAGES_FA.md` موجود است.)*

### ج) فقط مقالات (`articles`)
1. در `/admin` ← بخش **Local Mode** روی **Export All Articles (JSON)** کلیک کنید تا `nashr-articles.json` دانلود شود.
2. تست امن و اعمال:
   ```bash
   npm run articles:import -- nashr-articles.json --dry-run
   npm run articles:import -- nashr-articles.json
   ```
   *(مقالات قبلی داخل `src/content/articles/` حفظ می‌شوند و حذف نمی‌گردند.)*

### د) انتقال بین دو مرورگر (Import در پنل مدیریت)
- در تب **Settings** از دکمه **Import JSON** برای بارگذاری `site-settings.json` در `localStorage` استفاده کنید.
- در بخش **Local Mode** از دکمه **Import Full Backup** برای بازیابی امن `nashr-full-backup.json` استفاده کنید.
- در صورت نامعتبر بودن فایل JSON، پیام خطا نمایش داده می‌شود و **اطلاعات فعلی دست‌نخورده باقی می‌مانند**.

---

## ۴. بررسی نهایی روی سیستم محلی (پیش از ارسال به GitHub)

قبل از Push کردن به GitHub، حتماً بیلد پروژه را تست کنید:

```bash
npm run lint
npm run build
```

اگر هر دو دستور بدون خطا تمام شوند، تمام داده‌های جدید آماده انتشار عمومی هستند.

---

## ۵. ارسال فایل‌ها به GitHub

### روش اول: از طریق Git CLI (پیشنهادی)

```bash
git status
git add src/content/site-settings.json src/content/site-images.json src/content/articles/ public/sitemap.xml public/robots.txt
# اگر تصاویر جدید در src/assets/images/ اضافه کرده‌اید:
git add src/assets/images/
git commit -m "chore(content): publish latest admin changes to static JSON"
git push origin main
```

### روش دوم: از طریق رابط وب GitHub (بدون نیاز به Git محلی)

1. به مخزن پروژه خود در GitHub بروید.
2. برای به‌روزرسانی تنظیمات:
   - به مسیر `src/content/site-settings.json` بروید.
   - روی دکمه **Edit** (آیکون مداد) بزنید یا با **Add file → Upload files** فایل `site-settings.json` خروجی را جایگزین کنید.
3. برای به‌روزرسانی تصاویر:
   - به مسیر `src/content/` بروید و فایل `site-images.json` را جایگزین کنید.
   - در صورت وجود فایل تصویر جدید، آن را در `src/assets/images/` آپلود کنید.
4. برای افزودن/ویرایش مقالات:
   - به مسیر `src/content/articles/` بروید.
   - از **Add file → Upload files** فایل‌های `<slug>.json` جدید یا ویرایش‌شده را آپلود کنید.
   - *(مراقب باشید فایل‌های مقالات قبلی را حذف نکنید.)*
5. پیام Commit (مثلاً `Publish updated Nashr Journal content`) بنویسید و روی **Commit changes** کلیک کنید.

---

## ۶. بازسازی (Rebuild) و انتشار مجدد سایت

پس از Push یا Commit در GitHub:

- **Vercel:** به‌صورت خودکار با دریافت Commit جدید، دستور `npm run build` را اجرا و نسخه جدید را منتشر می‌کند. (در داشبورد Vercel می‌توانید وضعیت Deployment را ببینید.)
- **Netlify:** به‌صورت خودکار بیلد مجدد (`npm run build` و انتشار پوشه `dist`) را انجام می‌دهد.
- **Cloudflare Pages:** با هر Push به شاخه `main`، بیلد و دیپلوی جدید آغاز می‌شود.
- **GitHub Pages (با GitHub Actions):** با Push روی شاخه `main`، Workflow بیلد اجرا شده و سایت استاتیک به‌روزرسانی می‌شود.

پس از پایان Deployment:
1. سایت را در حالت Incognito (یا مرورگر دیگر) باز کنید تا مطمئن شوید تغییرات بدون اتکا به `localStorage` برای **همه بازدیدکنندگان** نمایش داده می‌شوند.
2. در صورت تمایل، پس از اطمینان کامل از انتشار در سایت، می‌توانید از دکمه **Reset Local Overrides** در بخش Local Mode استفاده کنید تا نمایش پنل دقیقاً هم‌تراز با فایل‌های منتشرشده باشد.

---

## ۷. چک‌لیست عیب‌یابی سریع

| مشکل | راه‌حل |
|---|---|
| `Invalid JSON` هنگام Import | مطمئن شوید فایل بدون ویرایش دستی از پنل مدیریت دانلود شده و با پسوند `.json` است. |
| پیام خطا برای لینک تصویر یا SVG | از آدرس‌های امن (`https://`, `/...`, `src/assets/images/...` یا Data URL تصویری معتبر بدون اسکریپت) استفاده کنید. |
| تغییر در سیستم خودم دیده می‌شود ولی برای دیگران نه | تغییرات فقط در `localStorage` هستند؛ فایل خروجی را با دستورهای بخش ۲ یا ۳ وارد `src/content/` کرده، به GitHub Push کنید و منتظر Rebuild بمانید. |
| مقاله جدید در `sitemap.xml` نیست | دستور `npm run build` (یا `npm run data:import`) را اجرا کنید تا `sitemap.xml` بازتولید شود. |
