const MAX_LOCAL_FILE_BYTES = 2 * 1024 * 1024; // 2MB browser storage limit

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|gif|avif|svg|ico)$/i;

export interface UploadResult {
  url: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  fileName: string;
}

function isSafeSvgContent(svgText: string): boolean {
  const dangerous = /<\s*(script|iframe|object|embed|foreignObject|link|meta|base)\b|on[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i;
  return !dangerous.test(svgText);
}

export function extractFileNameFromUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('data:')) return 'local-uploaded-image';
  try {
    const clean = url.split('?')[0].split('#')[0];
    return clean.split('/').pop() || clean;
  } catch {
    return '';
  }
}

export function validateImageFile(file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const hasAllowedExt = ALLOWED_EXTENSIONS.test(file.name);
    const hasAllowedMime = !file.type || ALLOWED_MIME_TYPES.has(file.type.toLowerCase());
    if (!hasAllowedMime || (!file.type.startsWith('image/') && !hasAllowedExt)) {
      reject(
        new Error('Only JPG, JPEG, PNG, WebP, GIF, AVIF, ICO, or safe SVG image files are allowed.')
      );
      return;
    }
    if (file.size === 0) {
      reject(new Error('Selected image file is empty.'));
      return;
    }
    if (file.size > MAX_LOCAL_FILE_BYTES) {
      reject(
        new Error(
          'In static local mode, uploaded images must be under 2 MB. For larger assets, place the file in src/assets/images/ and enter /src/assets/images/<filename>.'
        )
      );
      return;
    }

    const isSvg = file.type.toLowerCase() === 'image/svg+xml' || /\.svg$/i.test(file.name);
    if (!isSvg) {
      resolve();
      return;
    }

    file
      .text()
      .then((text) => {
        if (!/<svg[\s>]/i.test(text)) {
          reject(new Error('Invalid SVG file: missing <svg> root element.'));
          return;
        }
        if (!isSafeSvgContent(text)) {
          reject(
            new Error('Unsafe SVG rejected: scripts, event handlers, embeds, or javascript: URLs are not allowed.')
          );
          return;
        }
        resolve();
      })
      .catch(() => reject(new Error('Could not verify SVG safety.')));
  });
}

export function uploadImageToStorage(
  file: File,
  folder = 'general',
  onProgress?: (pct: number) => void
): Promise<UploadResult> {
  return validateImageFile(file).then(
    () =>
      new Promise((resolve, reject) => {
        const safeFolder = folder.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'general';
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
        const storagePath = `local/${safeFolder}/${Date.now()}_${safeName}`;

        const reader = new FileReader();
        reader.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            onProgress?.(Math.round((evt.loaded / evt.total) * 100));
          }
        };
        reader.onerror = () => {
          reject(new Error('Could not read the selected image file.'));
        };
        reader.onload = () => {
          onProgress?.(100);
          resolve({
            url: String(reader.result || ''),
            storagePath,
            contentType: file.type || 'image/png',
            sizeBytes: file.size,
            fileName: safeName,
          });
        };
        reader.readAsDataURL(file);
      })
  );
}

export function downloadDataUrlAsFile(dataUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName || 'image.png';
  a.click();
}

export async function deleteImageFromStorage(_storagePath?: string): Promise<void> {
  // Local static mode has no remote storage bucket to delete from.
}
