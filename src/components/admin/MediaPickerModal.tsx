import { Upload, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createMediaItem, fetchMediaItems } from '../../lib/db';
import { uploadImageToStorage } from '../../lib/storage';
import { generateId } from '../../lib/validation';
import type { MediaItemRecord } from '../../types';

interface MediaPickerModalProps {
  actorId: string;
  onSelect: (url: string, alt?: string) => void;
  onClose: () => void;
}

export const MediaPickerModal: React.FC<MediaPickerModalProps> = ({
  actorId,
  onSelect,
  onClose,
}) => {
  const [items, setItems] = useState<MediaItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchMediaItems(60);
      setItems(list);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleUpload = async (file: File) => {
    setErrorMsg('');
    setUploading(0);
    try {
      const uploaded = await uploadImageToStorage(file, 'general', setUploading);
      const record: Omit<MediaItemRecord, 'createdAt'> = {
        id: generateId('med'),
        name: file.name,
        url: uploaded.url,
        storagePath: uploaded.storagePath,
        folder: 'General',
        alt: file.name.replace(/\.[^.]+$/, ''),
        contentType: uploaded.contentType,
        sizeBytes: uploaded.sizeBytes,
        uploadedBy: actorId,
      };
      await createMediaItem(record, actorId);
      onSelect(uploaded.url, record.alt);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Select media"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col border rounded-sm overflow-hidden shadow-2xl"
        style={{ backgroundColor: 'var(--site-surface)', borderColor: 'var(--site-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--site-border)' }}>
          <h3 className="font-display text-lg font-semibold" style={{ color: 'var(--site-heading)' }}>
            Media Library
          </h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm"
              style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload new
            </button>
            <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,.svg,.ico"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUpload(f);
              e.target.value = '';
            }}
          />
        </div>

        {uploading !== null && (
          <div className="px-6 py-2.5 text-xs border-b" style={{ borderColor: 'var(--site-border)', color: 'var(--site-accent)' }}>
            Processing local image… {uploading}%
          </div>
        )}
        {errorMsg && (
          <div className="px-6 py-2.5 text-xs text-red-600 dark:text-red-400 border-b" style={{ borderColor: 'var(--site-border)' }}>
            {errorMsg}
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <p className="text-sm" style={{ color: 'var(--site-muted)' }}>
              Loading media…
            </p>
          ) : items.length === 0 ? (
            <div className="py-12 text-center border border-dashed rounded-sm" style={{ borderColor: 'var(--site-border)' }}>
              <p className="text-sm mb-3" style={{ color: 'var(--site-muted)' }}>
                No images in your library yet.
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="px-4 py-2 text-xs font-medium rounded-sm border"
                style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
              >
                Upload first image
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.url, item.alt)}
                  className="group text-start border rounded-sm overflow-hidden transition-opacity hover:opacity-90"
                  style={{ borderColor: 'var(--site-border)' }}
                >
                  <div className="aspect-square bg-[var(--site-surface-alt)] overflow-hidden">
                    <img
                      src={item.url}
                      alt={item.alt || item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="p-2 text-[11px] truncate" style={{ color: 'var(--site-text)' }}>
                    {item.name}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
