import { Copy, Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import {
  createMediaItem,
  getDeletedBundledMediaCount,
  removeMediaItem,
  restoreDeletedBundledMedia,
} from '../../lib/db';
import {
  deleteImageFromStorage,
  downloadDataUrlAsFile,
  uploadImageToStorage,
} from '../../lib/storage';
import { generateId } from '../../lib/validation';
import type { MediaItemRecord } from '../../types';

interface AdminMediaPanelProps {
  items: MediaItemRecord[];
  actorId: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const AdminMediaPanel: React.FC<AdminMediaPanelProps> = ({
  items,
  actorId,
  onRefresh,
  onNotify,
}) => {
  const [folderFilter, setFolderFilter] = useState('All');
  const [uploadFolder, setUploadFolder] = useState('Covers');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<MediaItemRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const folders = ['All', 'Covers', 'Figures', 'General'];
  const visible =
    folderFilter === 'All' ? items : items.filter((i) => i.folder === folderFilter);
  const hiddenBundledCount = getDeletedBundledMediaCount();

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    for (const file of Array.from(files)) {
      try {
        setUploading(0);
        const uploaded = await uploadImageToStorage(file, uploadFolder, setUploading);
        await createMediaItem(
          {
            id: generateId('med'),
            name: file.name,
            url: uploaded.url,
            storagePath: uploaded.storagePath,
            folder: uploadFolder,
            alt: file.name.replace(/\.[^.]+$/, ''),
            contentType: uploaded.contentType,
            sizeBytes: uploaded.sizeBytes,
            uploadedBy: actorId,
          },
          actorId
        );
        onNotify(`Uploaded ${file.name}`, 'success');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
      } finally {
        setUploading(null);
      }
    }
    await onRefresh();
  };

  const handleDelete = async (item: MediaItemRecord) => {
    await deleteImageFromStorage(item.storagePath);
    await removeMediaItem(item.id, item.name, actorId);
    setConfirmDelete(null);
    onNotify('Media removed.', 'success');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold" style={{ color: 'var(--site-heading)' }}>
            Media Library
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--site-muted)' }}>
            Upload, organize, and reuse high-resolution images across articles and site settings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={uploadFolder}
            onChange={(e) => setUploadFolder(e.target.value)}
            aria-label="Target folder"
            className="px-3 py-2 text-xs border rounded-sm bg-transparent"
            style={{ borderColor: 'var(--site-border)', color: 'var(--site-text)' }}
          >
            <option value="Covers">Folder: Covers</option>
            <option value="Figures">Folder: Figures</option>
            <option value="General">Folder: General</option>
          </select>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-sm"
            style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Images
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.svg,.ico"
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Drag & drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className="border border-dashed rounded-sm p-8 text-center transition-colors"
        style={{
          borderColor: dragActive ? 'var(--site-accent)' : 'var(--site-border)',
          backgroundColor: 'var(--site-surface)',
        }}
      >
        <p className="text-sm font-medium mb-1" style={{ color: 'var(--site-heading)' }}>
          {uploading !== null
            ? `Processing local image… ${uploading}%`
            : 'Drag and drop images here, or use the Upload button'}
        </p>
        <p className="text-xs" style={{ color: 'var(--site-muted)' }}>
          JPG, JPEG, PNG, WebP, GIF, AVIF, ICO, or safe SVG up to 2 MB stored locally in browser. For permanent hosting, place files in src/assets/images/. Folder: {uploadFolder}.
        </p>
      </div>

      {hiddenBundledCount > 0 && (
        <div
          className="px-4 py-2.5 text-xs border rounded-sm flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)', color: 'var(--site-muted)' }}
        >
          <span>
            {hiddenBundledCount} static asset(s) hidden locally. Delete the file inside <code>src/assets/images/</code> to remove permanently.
          </span>
          <button
            type="button"
            onClick={async () => {
              restoreDeletedBundledMedia();
              onNotify('Restored hidden static assets in media library.', 'success');
              await onRefresh();
            }}
            className="inline-flex items-center gap-1 underline font-medium"
            style={{ color: 'var(--site-link)' }}
          >
            <RotateCcw className="w-3 h-3" />
            Restore hidden assets
          </button>
        </div>
      )}

      {errorMsg && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {errorMsg}
        </p>
      )}

      {/* Folder filter tabs */}
      <div className="flex items-center gap-1 p-1 border rounded-sm w-fit" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
        {folders.map((folder) => (
          <button
            key={folder}
            type="button"
            onClick={() => setFolderFilter(folder)}
            className="px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap"
            style={
              folderFilter === folder
                ? { backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }
                : { color: 'var(--site-muted)' }
            }
          >
            {folder}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-sm" style={{ color: 'var(--site-muted)' }}>
          No media files in this folder yet.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
          {visible.map((item) => (
            <div
              key={item.id}
              className="border rounded-sm overflow-hidden flex flex-col"
              style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}
            >
              <div className="aspect-[4/3] bg-[var(--site-surface-alt)] overflow-hidden">
                <img
                  src={item.url}
                  alt={item.alt || item.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-xs font-medium truncate" style={{ color: 'var(--site-heading)' }}>
                    {item.name}
                  </p>
                  <p className="text-[11px] font-mono-data mt-0.5" style={{ color: 'var(--site-muted)' }}>
                    {item.folder}
                    {item.sizeBytes ? ` · ${(item.sizeBytes / 1024).toFixed(0)} KB` : ''}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t gap-2" style={{ borderColor: 'var(--site-border)' }}>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(item.url);
                        onNotify('Image URL copied.', 'success');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] hover:underline"
                      style={{ color: 'var(--site-link)' }}
                    >
                      <Copy className="w-3 h-3" />
                      Copy URL
                    </button>
                    {item.url.startsWith('data:') && (
                      <button
                        type="button"
                        onClick={() => downloadDataUrlAsFile(item.url, item.name)}
                        aria-label={`Download ${item.name}`}
                        className="p-1 opacity-75 hover:opacity-100"
                        title="Download image file"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(item)}
                    aria-label={`Delete ${item.name}`}
                    className="p-1 text-red-600 dark:text-red-400 hover:opacity-75"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="max-w-sm w-full p-6 border rounded-sm" style={{ backgroundColor: 'var(--site-surface)', borderColor: 'var(--site-border)' }}>
            <h3 className="font-display text-lg font-semibold mb-2" style={{ color: 'var(--site-heading)' }}>
              Delete image?
            </h3>
            <p className="text-sm mb-5" style={{ color: 'var(--site-muted)' }}>
              {confirmDelete.id.startsWith('bundled_')
                ? `Hide “${confirmDelete.name}” locally in this browser. To delete it permanently, also remove it from src/assets/images/.`
                : `Remove “${confirmDelete.name}” from the local media library.`}
            </p>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setConfirmDelete(null)} className="px-4 py-2 text-xs font-medium border rounded-sm" style={{ borderColor: 'var(--site-border)' }}>
                Cancel
              </button>
              <button type="button" onClick={() => void handleDelete(confirmDelete)} className="px-4 py-2 text-xs font-medium rounded-sm bg-red-600 text-white">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
