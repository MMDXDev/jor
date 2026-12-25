import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Table2,
  Underline,
  Undo2,
  Upload,
  Video,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { uploadImageToStorage } from '../../lib/storage';
import { isSafeUrl, sanitizeArticleHtml } from '../../lib/validation';
import { MediaPickerModal } from './MediaPickerModal';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  dir: 'ltr' | 'rtl';
  placeholder?: string;
  actorId: string;
  onUploadComplete?: (url: string) => void;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  dir,
  placeholder = 'Write your essay here...',
  actorId,
  onUploadComplete,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceMode, setSourceMode] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [linkPanel, setLinkPanel] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const [tablePanel, setTablePanel] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  const [embedPanel, setEmbedPanel] = useState(false);
  const [embedUrl, setEmbedUrl] = useState('');

  const [imagePanel, setImagePanel] = useState(false);
  const [imgUrl, setImgUrl] = useState('');
  const [imgCaption, setImgCaption] = useState('');
  const [imgAlign, setImgAlign] = useState<'center' | 'left' | 'right'>('center');
  const [imgWidth, setImgWidth] = useState<'50%' | '75%' | '100%'>('100%');
  const [pickerOpen, setPickerOpen] = useState(false);

  const savedRangeRef = useRef<Range | null>(null);

  useEffect(() => {
    if (sourceMode) return;
    const el = editorRef.current;
    if (el && el.innerHTML !== value) {
      el.innerHTML = value || '';
    }
  }, [value, sourceMode, dir]);

  const captureSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const emitChange = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const exec = (cmd: string, arg?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    emitChange();
  };

  const insertHtmlAtCursor = (html: string) => {
    editorRef.current?.focus();
    restoreSelection();
    document.execCommand('insertHTML', false, html);
    emitChange();
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeUrl(linkUrl.trim())) {
      setErrorMsg('Please enter a valid http(s) or mailto URL.');
      return;
    }
    setErrorMsg('');
    restoreSelection();
    exec('createLink', linkUrl.trim());
    setLinkUrl('');
    setLinkPanel(false);
  };

  const handleInsertTable = (e: React.FormEvent) => {
    e.preventDefault();
    const r = Math.min(12, Math.max(1, tableRows));
    const c = Math.min(8, Math.max(1, tableCols));
    const head = `<tr>${Array.from({ length: c }, (_, i) => `<th>Header ${i + 1}</th>`).join('')}</tr>`;
    const body = Array.from(
      { length: Math.max(1, r - 1) },
      () => `<tr>${Array.from({ length: c }, () => `<td>Cell</td>`).join('')}</tr>`
    ).join('');
    insertHtmlAtCursor(`<table><thead>${head}</thead><tbody>${body}</tbody></table><p><br></p>`);
    setTablePanel(false);
  };

  const handleInsertCode = () => {
    insertHtmlAtCursor(`<pre><code>// Enter code snippet here</code></pre><p><br></p>`);
  };

  const handleInsertImage = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = imgUrl.trim();
    if (!cleanUrl || !isSafeUrl(cleanUrl)) {
      setErrorMsg('Enter a valid image URL.');
      return;
    }
    setErrorMsg('');
    const safeCaption = imgCaption.replace(/[<>&"]/g, '');
    const figureHtml = `<figure class="align-${imgAlign}" style="width: ${imgWidth};"><img src="${encodeURI(
      cleanUrl
    )}" alt="${safeCaption || 'Article illustration'}" referrerpolicy="no-referrer" />${
      safeCaption ? `<figcaption>${safeCaption}</figcaption>` : ''
    }</figure><p><br></p>`;
    insertHtmlAtCursor(figureHtml);
    setImgUrl('');
    setImgCaption('');
    setImagePanel(false);
  };

  const handleInsertEmbed = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = embedUrl.trim();
    let finalSrc = '';
    try {
      const parsed = new URL(raw);
      if (parsed.hostname.includes('youtube.com') && parsed.searchParams.get('v')) {
        finalSrc = `https://www.youtube-nocookie.com/embed/${parsed.searchParams.get('v')}`;
      } else if (parsed.hostname === 'youtu.be') {
        finalSrc = `https://www.youtube-nocookie.com/embed${parsed.pathname}`;
      } else if (parsed.hostname.includes('vimeo.com')) {
        const id = parsed.pathname.split('/').filter(Boolean).pop();
        if (id) finalSrc = `https://player.vimeo.com/video/${id}`;
      } else if (
        ['www.youtube-nocookie.com', 'player.vimeo.com', 'www.aparat.com'].includes(parsed.hostname)
      ) {
        finalSrc = raw;
      }
    } catch {
      finalSrc = '';
    }
    if (!finalSrc) {
      setErrorMsg('Supported embeds: YouTube, Vimeo, or Aparat URLs.');
      return;
    }
    setErrorMsg('');
    insertHtmlAtCursor(
      `<div class="embed-wrapper"><iframe src="${encodeURI(
        finalSrc
      )}" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe></div><p><br></p>`
    );
    setEmbedUrl('');
    setEmbedPanel(false);
  };

  const handleFileUpload = async (file: File) => {
    setErrorMsg('');
    setUploading(0);
    try {
      const result = await uploadImageToStorage(file, 'figures', setUploading);
      setImgUrl(result.url);
      setImagePanel(true);
      onUploadComplete?.(result.url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(null);
    }
  };

  const toolbarBtn =
    'p-1.5 rounded-sm hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0';

  return (
    <div
      className="border rounded-sm overflow-hidden"
      style={{
        borderColor: dragActive ? 'var(--site-accent)' : 'var(--site-border)',
        backgroundColor: 'var(--site-surface)',
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('image/')) {
          captureSelection();
          void handleFileUpload(file);
        }
      }}
    >
      {/* Toolbar */}
      <div
        className="flex flex-wrap items-center gap-0.5 px-2.5 py-2 border-b text-xs"
        style={{
          borderColor: 'var(--site-border)',
          backgroundColor: 'var(--site-surface-alt)',
          color: 'var(--site-text)',
        }}
      >
        <button type="button" title="Undo" onClick={() => exec('undo')} className={toolbarBtn}>
          <Undo2 className="w-4 h-4" />
        </button>
        <button type="button" title="Redo" onClick={() => exec('redo')} className={toolbarBtn}>
          <Redo2 className="w-4 h-4" />
        </button>
        <span className="w-px h-4 mx-1 opacity-20 bg-current" />

        <button type="button" title="Heading 1" onClick={() => exec('formatBlock', '<h1>')} className={toolbarBtn}>
          <Heading1 className="w-4 h-4" />
        </button>
        <button type="button" title="Heading 2" onClick={() => exec('formatBlock', '<h2>')} className={toolbarBtn}>
          <Heading2 className="w-4 h-4" />
        </button>
        <button type="button" title="Heading 3" onClick={() => exec('formatBlock', '<h3>')} className={toolbarBtn}>
          <Heading3 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Paragraph"
          onClick={() => exec('formatBlock', '<p>')}
          className={`${toolbarBtn} px-2 font-medium`}
        >
          P
        </button>
        <span className="w-px h-4 mx-1 opacity-20 bg-current" />

        <button type="button" title="Bold" onClick={() => exec('bold')} className={toolbarBtn}>
          <Bold className="w-4 h-4" />
        </button>
        <button type="button" title="Italic" onClick={() => exec('italic')} className={toolbarBtn}>
          <Italic className="w-4 h-4" />
        </button>
        <button type="button" title="Underline" onClick={() => exec('underline')} className={toolbarBtn}>
          <Underline className="w-4 h-4" />
        </button>
        <span className="w-px h-4 mx-1 opacity-20 bg-current" />

        <button type="button" title="Bullet list" onClick={() => exec('insertUnorderedList')} className={toolbarBtn}>
          <List className="w-4 h-4" />
        </button>
        <button type="button" title="Numbered list" onClick={() => exec('insertOrderedList')} className={toolbarBtn}>
          <ListOrdered className="w-4 h-4" />
        </button>
        <button type="button" title="Blockquote" onClick={() => exec('formatBlock', '<blockquote>')} className={toolbarBtn}>
          <Quote className="w-4 h-4" />
        </button>
        <button type="button" title="Code block" onClick={handleInsertCode} className={toolbarBtn}>
          <Code className="w-4 h-4" />
        </button>
        <button type="button" title="Separator" onClick={() => exec('insertHorizontalRule')} className={toolbarBtn}>
          <Minus className="w-4 h-4" />
        </button>
        <span className="w-px h-4 mx-1 opacity-20 bg-current" />

        <button type="button" title="Align left" onClick={() => exec('justifyLeft')} className={toolbarBtn}>
          <AlignLeft className="w-4 h-4" />
        </button>
        <button type="button" title="Align center" onClick={() => exec('justifyCenter')} className={toolbarBtn}>
          <AlignCenter className="w-4 h-4" />
        </button>
        <button type="button" title="Align right" onClick={() => exec('justifyRight')} className={toolbarBtn}>
          <AlignRight className="w-4 h-4" />
        </button>
        <button type="button" title="Justify" onClick={() => exec('justifyFull')} className={toolbarBtn}>
          <AlignJustify className="w-4 h-4" />
        </button>
        <span className="w-px h-4 mx-1 opacity-20 bg-current" />

        <button
          type="button"
          title="Insert link"
          onClick={() => {
            captureSelection();
            setLinkPanel((v) => !v);
            setImagePanel(false);
            setTablePanel(false);
            setEmbedPanel(false);
          }}
          className={toolbarBtn}
        >
          <Link2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Insert table"
          onClick={() => {
            captureSelection();
            setTablePanel((v) => !v);
            setLinkPanel(false);
            setImagePanel(false);
            setEmbedPanel(false);
          }}
          className={toolbarBtn}
        >
          <Table2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Insert image"
          onClick={() => {
            captureSelection();
            setImagePanel((v) => !v);
            setLinkPanel(false);
            setTablePanel(false);
            setEmbedPanel(false);
          }}
          className={toolbarBtn}
        >
          <ImageIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Embed video/media"
          onClick={() => {
            captureSelection();
            setEmbedPanel((v) => !v);
            setLinkPanel(false);
            setTablePanel(false);
            setImagePanel(false);
          }}
          className={toolbarBtn}
        >
          <Video className="w-4 h-4" />
        </button>

        <div className="ms-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (sourceMode) {
                onChange(sanitizeArticleHtml(value));
              }
              setSourceMode((s) => !s);
            }}
            className="px-2.5 py-1 text-xs font-medium rounded-sm border"
            style={{
              borderColor: 'var(--site-border)',
              backgroundColor: sourceMode ? 'var(--site-btn-bg)' : 'transparent',
              color: sourceMode ? 'var(--site-btn-text)' : 'var(--site-text)',
            }}
          >
            {sourceMode ? 'Visual' : 'HTML'}
          </button>
        </div>
      </div>

      {/* Inline contextual sub-panels */}
      {linkPanel && (
        <form onSubmit={handleInsertLink} className="p-3 border-b flex flex-wrap items-center gap-2 text-xs" style={{ borderColor: 'var(--site-border)' }}>
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.org/paper"
            required
            className="flex-1 min-w-[200px] px-2.5 py-1.5 border rounded-sm bg-transparent"
            style={{ borderColor: 'var(--site-border)' }}
          />
          <button type="submit" className="px-3 py-1.5 rounded-sm font-medium" style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}>
            Apply Link
          </button>
          <button type="button" onClick={() => setLinkPanel(false)} className="px-2 py-1.5 opacity-70">
            Cancel
          </button>
        </form>
      )}

      {tablePanel && (
        <form onSubmit={handleInsertTable} className="p-3 border-b flex flex-wrap items-center gap-3 text-xs" style={{ borderColor: 'var(--site-border)' }}>
          <label className="flex items-center gap-1.5">
            Rows
            <input type="number" min={2} max={12} value={tableRows} onChange={(e) => setTableRows(Number(e.target.value))} className="w-16 px-2 py-1 border rounded-sm bg-transparent" style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <label className="flex items-center gap-1.5">
            Columns
            <input type="number" min={1} max={8} value={tableCols} onChange={(e) => setTableCols(Number(e.target.value))} className="w-16 px-2 py-1 border rounded-sm bg-transparent" style={{ borderColor: 'var(--site-border)' }} />
          </label>
          <button type="submit" className="px-3 py-1.5 rounded-sm font-medium" style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}>
            Insert Table
          </button>
          <button type="button" onClick={() => setTablePanel(false)} className="px-2 py-1.5 opacity-70">
            Cancel
          </button>
        </form>
      )}

      {embedPanel && (
        <form onSubmit={handleInsertEmbed} className="p-3 border-b flex flex-wrap items-center gap-2 text-xs" style={{ borderColor: 'var(--site-border)' }}>
          <input
            type="url"
            value={embedUrl}
            onChange={(e) => setEmbedUrl(e.target.value)}
            placeholder="YouTube, Vimeo, or Aparat URL"
            required
            className="flex-1 min-w-[220px] px-2.5 py-1.5 border rounded-sm bg-transparent"
            style={{ borderColor: 'var(--site-border)' }}
          />
          <button type="submit" className="px-3 py-1.5 rounded-sm font-medium" style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}>
            Embed Media
          </button>
          <button type="button" onClick={() => setEmbedPanel(false)} className="px-2 py-1.5 opacity-70">
            Cancel
          </button>
        </form>
      )}

      {imagePanel && (
        <form onSubmit={handleInsertImage} className="p-3 border-b space-y-2.5 text-xs" style={{ borderColor: 'var(--site-border)' }}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={imgUrl}
              onChange={(e) => setImgUrl(e.target.value)}
              placeholder="Image URL or upload / select from library"
              required
              className="flex-1 min-w-[220px] px-2.5 py-1.5 border rounded-sm bg-transparent"
              style={{ borderColor: 'var(--site-border)' }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-sm"
              style={{ borderColor: 'var(--site-border)' }}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload
            </button>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="px-2.5 py-1.5 border rounded-sm"
              style={{ borderColor: 'var(--site-border)' }}
            >
              Library
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={imgCaption}
              onChange={(e) => setImgCaption(e.target.value)}
              placeholder="Caption (e.g. Fig. 1 — Vault cross-section)"
              className="flex-1 min-w-[180px] px-2.5 py-1.5 border rounded-sm bg-transparent"
              style={{ borderColor: 'var(--site-border)' }}
            />
            <select
              value={imgAlign}
              onChange={(e) => setImgAlign(e.target.value as 'center' | 'left' | 'right')}
              className="px-2 py-1.5 border rounded-sm bg-transparent"
              style={{ borderColor: 'var(--site-border)' }}
            >
              <option value="center">Center</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
            <select
              value={imgWidth}
              onChange={(e) => setImgWidth(e.target.value as '50%' | '75%' | '100%')}
              className="px-2 py-1.5 border rounded-sm bg-transparent"
              style={{ borderColor: 'var(--site-border)' }}
            >
              <option value="100%">100% width</option>
              <option value="75%">75% width</option>
              <option value="50%">50% width</option>
            </select>
            <button type="submit" className="px-3 py-1.5 rounded-sm font-medium" style={{ backgroundColor: 'var(--site-btn-bg)', color: 'var(--site-btn-text)' }}>
              Insert Image
            </button>
            <button type="button" onClick={() => setImagePanel(false)} className="px-2 py-1.5 opacity-70">
              Cancel
            </button>
          </div>
        </form>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileUpload(f);
          e.target.value = '';
        }}
      />

      {uploading !== null && (
        <div className="px-4 py-2 text-xs border-b" style={{ borderColor: 'var(--site-border)', color: 'var(--site-accent)' }}>
          Processing local image… {uploading}%
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-2 text-xs text-red-600 dark:text-red-400 border-b" style={{ borderColor: 'var(--site-border)' }}>
          {errorMsg}
        </div>
      )}

      {sourceMode ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          dir="ltr"
          className="w-full min-h-[380px] p-5 font-mono text-xs leading-relaxed bg-transparent focus:outline-none resize-y"
          style={{ color: 'var(--site-text)' }}
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          dir={dir}
          data-placeholder={placeholder}
          onInput={emitChange}
          className="rich-editor-canvas editorial-prose min-h-[380px] max-w-none p-6 focus:outline-none"
          style={{ color: 'var(--site-text)' }}
        />
      )}

      <div
        className="px-4 py-2 border-t flex items-center justify-between text-[11px]"
        style={{ borderColor: 'var(--site-border)', color: 'var(--site-muted)' }}
      >
        <span>Drag &amp; drop any image directly onto the editor to upload.</span>
        <span>{dir === 'rtl' ? 'Persian RTL' : 'English LTR'}</span>
      </div>

      {pickerOpen && (
        <MediaPickerModal
          actorId={actorId}
          onClose={() => setPickerOpen(false)}
          onSelect={(url) => {
            setImgUrl(url);
            setPickerOpen(false);
          }}
        />
      )}
    </div>
  );
};
