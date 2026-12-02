import * as Dialog from '@radix-ui/react-dialog';
import { Download, File, FileAudio, FileImage, FileText, FileVideo, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { bytes } from '../../lib/format';
import './file-preview.css';

export type FilePreviewProps = {
  name: string;
  sizeBytes?: number;
  file?: File;
  onClose: () => void;
  onDownload?: () => void;
};

const TEXT_LIMIT = 1_000_000;
const MEDIA_LIMIT = 20_000_000;
const PIXEL_LIMIT = 24_000_000;
const PdfSheet = lazy(() => import('./PdfSheet').catch(() => ({
  default: ({ downloadAvailable }: { downloadAvailable: boolean }) => <Notice title="PDF preview unavailable"
    message={downloadAvailable ? 'The PDF viewer could not load. You can download the original.' : 'The PDF viewer could not load.'} failed />,
})));
const textExtensions = new Set(['txt', 'md', 'markdown', 'csv', 'tsv', 'log', 'json']);
const imageFormats: Readonly<Record<string, string | undefined>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};
const additionalFormats: Readonly<Record<string, string | undefined>> = {
  pdf: 'application/pdf',
  wav: 'audio/wav',
  webm: 'video/webm',
};

type Result =
  | { kind: 'text'; text: string; truncated: boolean }
  | { kind: 'image'; bitmap: ImageBitmap }
  | { kind: 'pdf' }
  | { kind: 'media'; media: 'audio' | 'video'; url: string }
  | { kind: 'unavailable'; title: string; message: string; retry?: boolean };

function fileExtension(name: string) {
  return /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
}

function fileType(extension: string) {
  if (textExtensions.has(extension)) return 'Text';
  if (Object.hasOwn(imageFormats, extension)) return 'Image';
  if (extension === 'pdf') return 'PDF';
  if (extension === 'wav') return 'Audio';
  if (extension === 'webm') return 'Video';
  return 'File';
}

function matchesHeader(data: Uint8Array, type: string) {
  const startsWith = (...signature: number[]) => signature.every((byte, index) => data[index] === byte);
  const ascii = String.fromCharCode(...data);
  switch (type) {
    case 'application/pdf': return /^%PDF-\d\.\d(?:\r|\n)/.test(ascii);
    case 'image/png': return startsWith(137, 80, 78, 71, 13, 10, 26, 10);
    case 'image/jpeg': return startsWith(255, 216, 255);
    case 'image/gif': return ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a');
    case 'image/webp': return ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP';
    case 'audio/wav': return ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WAVE';
    case 'video/webm': return startsWith(26, 69, 223, 163) && ascii.includes('\x42\x82\x84webm');
    default: return false;
  }
}

async function readPreview(file: File, extension: string): Promise<Result> {
  const unavailable = (title: string, message: string): Result => ({ kind: 'unavailable', title, message });

  if (textExtensions.has(extension)) {
    const truncated = file.size > TEXT_LIMIT;
    const data = await file.slice(0, TEXT_LIMIT).arrayBuffer();
    let text: string;
    try {
      // Streaming mode drops an incomplete final character at the preview boundary.
      text = new TextDecoder('utf-8', { fatal: true }).decode(data, { stream: truncated });
    } catch {
      return unavailable('Text preview unavailable', 'This file is not valid UTF‑8 text.');
    }
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u.test(text)) {
      return unavailable('Text preview unavailable', 'This file contains non-text data.');
    }
    return { kind: 'text', text, truncated };
  }

  const mediaType = Object.hasOwn(additionalFormats, extension) ? additionalFormats[extension] :
    Object.hasOwn(imageFormats, extension) ? imageFormats[extension] : undefined;
  if (!mediaType) {
    return unavailable('No inline preview', 'This file type is outside the preview formats.');
  }
  if (file.size > MEDIA_LIMIT) {
    return unavailable('File too large to preview', 'Image, PDF, audio and video previews are limited to 20 MB.');
  }
  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (!matchesHeader(header, mediaType)) {
    return unavailable('File format does not match', 'The contents do not match the filename extension.');
  }
  if (mediaType === 'application/pdf') return { kind: 'pdf' };
  const media = file.slice(0, file.size, mediaType);
  if (mediaType === 'audio/wav' || mediaType === 'video/webm') {
    const kind = mediaType === 'audio/wav' ? 'audio' : 'video';
    if (!document.createElement(kind).canPlayType(mediaType)) {
      return unavailable('Media preview unavailable', 'This browser cannot play this format.');
    }
    return { kind: 'media', media: kind, url: URL.createObjectURL(media) };
  }
  // A bitmap displays a still frame even when the source contains animation.
  const bitmap = await createImageBitmap(media);
  if (bitmap.width * bitmap.height > PIXEL_LIMIT) {
    bitmap.close();
    return unavailable('Image too large to preview', 'Image previews are limited to 24 megapixels.');
  }
  return { kind: 'image', bitmap };
}

function release(result: Result) {
  if (result.kind === 'image') result.bitmap.close();
  if (result.kind === 'media') URL.revokeObjectURL(result.url);
}

function localDownload(file: File, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function ImageSheet({ name, bitmap }: { name: string; bitmap: ImageBitmap }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState('fit');
  useEffect(() => {
    canvas.current?.getContext('2d')?.drawImage(bitmap, 0, 0);
  }, [bitmap]);
  const zoomWidth = zoom === 'fit' ? undefined : bitmap.width * Number(zoom) / 100;

  return <div className="index-preview__image-sheet">
    <div className="index-preview__sheet-bar">
      <span>{bitmap.width} × {bitmap.height} px</span>
      <label>Zoom <select value={zoom} onChange={event => setZoom(event.target.value)}>
        <option value="fit">Fit width</option>
        {[50, 100, 150, 200].map(value => <option key={value} value={value}>{value}%</option>)}
      </select></label>
    </div>
    <div className="index-preview__image-scroll" role="region" aria-label="Image preview" tabIndex={0}>
      <canvas ref={canvas} width={bitmap.width} height={bitmap.height}
        style={zoomWidth === undefined ? undefined : { width: zoomWidth, maxWidth: 'none', maxHeight: 'none' }}
        role="img" aria-label={name} />
    </div>
  </div>;
}

function Notice({ title, message, failed = false, children }: {
  title: string;
  message: string;
  failed?: boolean;
  children?: ReactNode;
}) {
  return <div className="index-preview__notice">
    <FileText size={34} aria-hidden="true" />
    <div>
      <div role={failed ? 'alert' : 'status'}><h2>{title}</h2><p>{message}</p></div>
      {children}
    </div>
  </div>;
}

function MediaSheet({ kind, url, name, downloadAvailable }: {
  kind: 'audio' | 'video'; url: string; name: string; downloadAvailable: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const Player = kind;
  if (failed) return <Notice title="Could not play this file" message={downloadAvailable
    ? 'The browser could not decode this media. You can download the original.'
    : 'The browser could not decode this media.'} failed />;
  return <div className="index-preview__image-sheet">
    <div className="index-preview__sheet-bar">{kind === 'audio' ? 'Audio' : 'Video'}</div>
    <div className="index-preview__media">
      <Player src={url} controls controlsList="nodownload noremoteplayback" disableRemotePlayback preload="metadata" playsInline
        aria-label={name} onError={() => setFailed(true)} />
    </div>
  </div>;
}

function PreviewBody({ name, file, extension, downloadAvailable }: {
  name: string;
  file: File;
  extension: string;
  downloadAvailable: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ file: File; extension: string; attempt: number; result: Result }>();
  const result = loaded?.file === file && loaded.extension === extension && loaded.attempt === attempt ? loaded.result : undefined;
  useEffect(() => {
    let active = true;
    let resource: Result | undefined;
    function publish(next: Result) {
      if (!active) {
        release(next);
        return;
      }
      resource = next;
      setLoaded({ file, extension, attempt, result: next });
    }
    void readPreview(file, extension).then(publish, () => publish({
      kind: 'unavailable', title: 'Could not open preview', message: 'The browser could not read or decode this file.', retry: true,
    }));
    return () => {
      active = false;
      if (resource) release(resource);
    };
  }, [file, extension, attempt]);

  if (!result) return <Notice title="Opening preview" message="Reading the local file." />;
  switch (result.kind) {
    case 'text':
      return result.text || result.truncated ? <div className="index-preview__text-sheet">
        <div className="index-preview__sheet-bar"><span>Plain text</span><span>UTF‑8</span></div>
        {result.truncated && <p className="index-preview__truncation">Showing the first 1 MB of text.</p>}
        <pre tabIndex={0} aria-label="File contents" role="region"><bdi>{result.text}</bdi></pre>
      </div> : <Notice title="Empty text file" message="There is no text to display." />;
    case 'image': return <ImageSheet name={name} bitmap={result.bitmap} />;
    case 'pdf': return <Suspense fallback={<Notice title="Opening PDF" message="Loading the local viewer." />}>
      <PdfSheet file={file} downloadAvailable={downloadAvailable} />
    </Suspense>;
    case 'media': return <MediaSheet key={result.url} kind={result.media} url={result.url} name={name} downloadAvailable={downloadAvailable} />;
    case 'unavailable':
      return <Notice title={result.title} message={`${result.message}${downloadAvailable ? ' You can download the original.' : ''}`} failed={result.retry}>
        {result.retry && <button className="index-preview__action" type="button" onClick={() => setAttempt(current => current + 1)}>Retry preview</button>}
      </Notice>;
  }
}

export function FilePreview({ name, sizeBytes, file, onClose, onDownload }: FilePreviewProps) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const extension = fileExtension(file?.name || name);
  const type = fileType(extension);
  const size = file?.size ?? sizeBytes;
  const Icon = { Text: FileText, Image: FileImage, PDF: FileText, Audio: FileAudio, Video: FileVideo, File: File }[type];
  const download = onDownload ?? (file ? () => localDownload(file, name) : undefined);

  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="index-preview__backdrop" />
      <Dialog.Content className="index-preview"
        onOpenAutoFocus={event => {
          const active = document.activeElement;
          origin.current = active instanceof HTMLElement && active !== document.body ? active : null;
          event.preventDefault();
          closeButton.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (origin.current?.isConnected) {
            origin.current.focus({ preventScroll: true });
            if (document.activeElement === origin.current) return;
          }
          if (document.activeElement === document.body) {
            document.querySelector<HTMLElement>('#workspace')?.focus({ preventScroll: true });
          }
        }}>
        <header className="index-preview__toolbar">
          <Dialog.Close ref={closeButton} className="index-preview__action index-preview__close" aria-label="Close preview">
            <X size={20} aria-hidden="true" /><span>Close</span>
          </Dialog.Close>
          <Dialog.Title className="index-preview__title" title={name} dir="auto">{name}</Dialog.Title>
          {download && <button className="index-preview__action index-preview__download" type="button" aria-label="Download" onClick={download}>
            <Download size={18} aria-hidden="true" /><span>Download</span>
          </button>}
        </header>
        <div className="index-preview__stage">
          <div className="index-preview__folio">
            <Dialog.Description className="index-preview__strip">
              <span><Icon size={16} aria-hidden="true" />File preview</span>
              <span>{[type, size !== undefined && bytes(size)].filter(Boolean).join(' / ')}</span>
            </Dialog.Description>
            {file
              ? <PreviewBody name={name} file={file} extension={extension} downloadAvailable={Boolean(download)} />
              : <Notice title="Preview unavailable" message={download
                ? 'File contents are unavailable here. You can download the original.'
                : 'File contents are unavailable here.'} />}
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
