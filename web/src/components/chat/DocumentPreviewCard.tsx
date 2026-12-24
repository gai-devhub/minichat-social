import { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileCode,
  FileSpreadsheet,
  FileText,
  Presentation,
  X,
} from 'lucide-react';

export interface DocumentTypeMeta {
  kind: 'pdf' | 'word' | 'excel' | 'ppt' | 'csv' | 'text' | 'archive' | 'other';
  ext: string;
  label: string;
  color: string;
  bg: string;
}

export function getDocumentMeta(urlOrName?: string | null): DocumentTypeMeta {
  const clean = (urlOrName || '').split('?')[0].split('#')[0];
  const ext = (clean.split('.').pop() || '').toLowerCase();

  if (ext === 'pdf') {
    return { kind: 'pdf', ext: 'PDF', label: 'PDF Document', color: '#DC2626', bg: 'rgba(220,38,38,0.14)' };
  }
  if (ext === 'doc' || ext === 'docx' || ext === 'rtf' || ext === 'odt') {
    return { kind: 'word', ext: ext.toUpperCase(), label: 'Word Document', color: '#2563EB', bg: 'rgba(37,99,235,0.14)' };
  }
  if (ext === 'xls' || ext === 'xlsx' || ext === 'ods') {
    return { kind: 'excel', ext: ext.toUpperCase(), label: 'Excel Spreadsheet', color: '#16A34A', bg: 'rgba(22,163,74,0.14)' };
  }
  if (ext === 'csv') {
    return { kind: 'csv', ext: 'CSV', label: 'CSV Table', color: '#059669', bg: 'rgba(5,150,105,0.14)' };
  }
  if (ext === 'ppt' || ext === 'pptx' || ext === 'odp' || ext === 'key') {
    return { kind: 'ppt', ext: ext.toUpperCase(), label: 'PowerPoint Slides', color: '#EA580C', bg: 'rgba(234,88,12,0.14)' };
  }
  if (['txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log', 'js', 'ts', 'py', 'html', 'css'].includes(ext)) {
    return { kind: 'text', ext: ext.toUpperCase(), label: 'Text / Code File', color: '#475569', bg: 'rgba(71,85,105,0.14)' };
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return { kind: 'archive', ext: ext.toUpperCase(), label: 'Archive', color: '#7C3AED', bg: 'rgba(124,58,237,0.14)' };
  }
  return {
    kind: 'other',
    ext: ext ? ext.slice(0, 5).toUpperCase() : 'FILE',
    label: 'Document',
    color: '#64748B',
    bg: 'rgba(100,116,139,0.14)',
  };
}

function DocIcon({ kind, color }: { kind: DocumentTypeMeta['kind']; color: string }) {
  switch (kind) {
    case 'excel':
    case 'csv':
      return <FileSpreadsheet size={22} color={color} />;
    case 'ppt':
      return <Presentation size={22} color={color} />;
    case 'archive':
      return <FileArchive size={22} color={color} />;
    case 'text':
      return <FileCode size={22} color={color} />;
    default:
      return <FileText size={22} color={color} />;
  }
}

function isPublicHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url, window.location.origin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.')) {
      return false;
    }
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function DocumentPreviewCard({
  url,
  fileName,
  mine = false,
}: {
  url: string;
  fileName?: string | null;
  mine?: boolean;
}) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const displayName = (fileName && fileName.trim()) || decodeURIComponent(url.split('/').pop()?.split('?')[0] || 'Document');
  const meta = getDocumentMeta(displayName || url);

  return (
    <>
      <div className={`doc-preview-card${mine ? ' is-mine' : ''}`}>
        <div
          className="doc-preview-card__icon"
          style={{ background: meta.bg, color: meta.color }}
        >
          <DocIcon kind={meta.kind} color={meta.color} />
          <span className="doc-preview-card__ext" style={{ background: meta.color }}>
            {meta.ext}
          </span>
        </div>

        <div className="doc-preview-card__info">
          <div className="doc-preview-card__name" title={displayName}>
            {displayName}
          </div>
          <div className="doc-preview-card__meta">{meta.label}</div>
        </div>

        <div className="doc-preview-card__actions">
          <button
            type="button"
            className="doc-preview-card__btn"
            onClick={(e) => {
              e.stopPropagation();
              setViewerOpen(true);
            }}
            title="Preview document"
          >
            <Eye size={14} />
            <span>Preview</span>
          </button>
          <a
            href={url}
            download={displayName}
            target="_blank"
            rel="noopener noreferrer"
            className="doc-preview-card__btn doc-preview-card__btn--icon"
            onClick={(e) => e.stopPropagation()}
            title="Download document"
            aria-label="Download document"
          >
            <Download size={14} />
          </a>
        </div>
      </div>

      {viewerOpen && (
        <DocumentViewerModal
          url={url}
          fileName={displayName}
          meta={meta}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </>
  );
}

export function DocumentViewerModal({
  url,
  fileName,
  meta,
  onClose,
}: {
  url: string;
  fileName: string;
  meta: DocumentTypeMeta;
  onClose: () => void;
}) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (meta.kind !== 'text' && meta.kind !== 'csv') return;
    let active = true;
    setLoadingText(true);
    fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('Failed'))))
      .then((txt) => {
        if (active) setTextContent(txt.slice(0, 80_000));
      })
      .catch(() => {
        if (active) setTextContent(null);
      })
      .finally(() => {
        if (active) setLoadingText(false);
      });
    return () => {
      active = false;
    };
  }, [url, meta.kind]);

  const officeEmbedUrl =
    (meta.kind === 'word' || meta.kind === 'excel' || meta.kind === 'ppt') && isPublicHttpUrl(url)
      ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`
      : null;

  const csvRows =
    meta.kind === 'csv' && textContent
      ? textContent
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0)
          .slice(0, 120)
          .map((row) => row.split(','))
      : null;

  return (
    <div className="doc-modal-backdrop" role="dialog" aria-modal="true" aria-label={fileName} onClick={onClose}>
      <div className="doc-modal" onClick={(e) => e.stopPropagation()}>
        <header className="doc-modal__head">
          <div className="doc-modal__title-wrap">
            <span className="doc-modal__badge" style={{ background: meta.color }}>
              {meta.ext}
            </span>
            <div>
              <div className="doc-modal__title">{fileName}</div>
              <div className="doc-modal__sub">{meta.label}</div>
            </div>
          </div>
          <div className="doc-modal__head-actions">
            <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
              <ExternalLink size={14} /> Open
            </a>
            <a href={url} download={fileName} className="btn btn-primary btn-sm">
              <Download size={14} /> Download
            </a>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close preview">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="doc-modal__body">
          {meta.kind === 'pdf' && (
            <iframe
              src={url}
              title={fileName}
              className="doc-modal__iframe"
            />
          )}

          {officeEmbedUrl && (
            <iframe
              src={officeEmbedUrl}
              title={fileName}
              className="doc-modal__iframe"
            />
          )}

          {meta.kind === 'csv' && csvRows && (
            <div className="doc-modal__table-wrap">
              <table className="doc-modal__table">
                <tbody>
                  {csvRows.map((cols, rIdx) => (
                    <tr key={rIdx}>
                      {cols.map((cell, cIdx) =>
                        rIdx === 0 ? <th key={cIdx}>{cell}</th> : <td key={cIdx}>{cell}</td>,
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {meta.kind === 'text' && (
            <pre className="doc-modal__code">
              {loadingText ? 'Loading preview...' : textContent ?? 'Unable to load inline preview.'}
            </pre>
          )}

          {!officeEmbedUrl &&
            meta.kind !== 'pdf' &&
            meta.kind !== 'text' &&
            meta.kind !== 'csv' && (
              <div className="doc-modal__fallback">
                <div className="doc-modal__fallback-icon" style={{ background: meta.bg, color: meta.color }}>
                  <DocIcon kind={meta.kind} color={meta.color} />
                </div>
                <h3>{fileName}</h3>
                <p>
                  {meta.label} preview opens natively on your device. Click <strong>Open</strong> or{' '}
                  <strong>Download</strong> above to view it immediately.
                </p>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
