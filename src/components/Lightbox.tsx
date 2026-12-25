import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import React, { useEffect } from 'react';

interface LightboxProps {
  images: Array<{ src: string; caption?: string }>;
  index: number;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}

export const Lightbox: React.FC<LightboxProps> = ({
  images,
  index,
  onClose,
  onChangeIndex,
}) => {
  const current = images[index];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && images.length > 1) {
        onChangeIndex((index + 1) % images.length);
      }
      if (e.key === 'ArrowLeft' && images.length > 1) {
        onChangeIndex((index - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [index, images.length, onChangeIndex, onClose]);

  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 sm:p-8"
      style={{ backgroundColor: 'rgba(10, 12, 16, 0.94)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close image viewer"
        className="absolute top-5 end-5 p-2.5 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors"
      >
        <X className="w-5 h-5" />
      </button>

      {images.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((index - 1 + images.length) % images.length);
            }}
            aria-label="Previous image"
            className="absolute start-4 top-1/2 -translate-y-1/2 p-3 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((index + 1) % images.length);
            }}
            aria-label="Next image"
            className="absolute end-4 top-1/2 -translate-y-1/2 p-3 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </>
      )}

      <div
        className="max-w-5xl max-h-[82vh] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={current.src}
          alt={current.caption || 'Article figure'}
          referrerPolicy="no-referrer"
          className="max-h-[75vh] w-auto max-w-full object-contain rounded"
        />
        {current.caption && (
          <p className="mt-4 text-sm text-white/80 text-center max-w-2xl leading-relaxed">
            {current.caption}
          </p>
        )}
        {images.length > 1 && (
          <p className="mt-2 text-xs text-white/50 font-mono-data">
            {index + 1} / {images.length}
          </p>
        )}
      </div>
    </div>
  );
};
