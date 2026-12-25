import { BookOpen } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { isSafeImageUrl } from '../lib/validation';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  accentColor?: string;
  fallbackTitle?: string;
  hideWhenEmpty?: boolean;
  onClick?: () => void;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  accentColor,
  fallbackTitle,
  hideWhenEmpty = false,
  onClick,
}) => {
  const [failed, setFailed] = useState(false);
  const validSrc = src && src.trim() && isSafeImageUrl(src.trim()) ? src.trim() : '';

  useEffect(() => {
    setFailed(false);
  }, [validSrc]);

  if (!validSrc || failed) {
    if (hideWhenEmpty) return null;
    return (
      <div
        role="img"
        aria-label={alt}
        onClick={onClick}
        className={`flex flex-col items-center justify-center p-6 text-center select-none ${className}`}
        style={{
          background: accentColor
            ? `linear-gradient(135deg, ${accentColor}16 0%, var(--site-surface-alt) 100%)`
            : 'var(--site-surface-alt)',
          color: 'var(--site-muted)',
        }}
      >
        {fallbackTitle ? (
          <>
            <BookOpen className="w-6 h-6 mb-2 opacity-50" strokeWidth={1.5} />
            <span className="text-xs font-medium line-clamp-2 max-w-[22ch] opacity-75">
              {fallbackTitle}
            </span>
          </>
        ) : (
          <span className="text-[11px] uppercase tracking-[0.14em] opacity-40">
            {failed ? 'Image unavailable' : ''}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      onClick={onClick}
      className={className}
    />
  );
};
