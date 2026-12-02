import { ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { AnnotationMode, getDocument, PDFWorker, type PDFDocumentLoadingTask, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';

const MAX_CANVAS_PIXELS = 12_000_000;
const MAX_CANVAS_SIDE = 8192;
const MAX_PAGE_TEXT = 16_000;
const TIMEOUT_MS = 15_000;

type PdfState = { document: PDFDocumentProxy } | { error: string };

function usePdf(file: File) {
  const [state, setState] = useState<{ file: File; value: PdfState }>();

  useEffect(() => {
    let active = true;
    let port: Worker | undefined;
    let worker: PDFWorker | undefined;
    let task: PDFDocumentLoadingTask | undefined;
    function dispose() {
      window.clearTimeout(timeout);
      const activePort = port;
      const activeWorker = worker;
      const activeTask = task;
      port = worker = task = undefined;
      if (!activePort) return;
      activePort.removeEventListener('error', workerError);
      // Allow PDF.js to clean up its main-thread transport, even if the worker stopped responding.
      const forcedStop = window.setTimeout(() => {
        activePort.terminate();
        activeWorker?.destroy();
      }, 1000);
      void (activeTask?.destroy() ?? Promise.resolve()).catch(() => {}).finally(() => {
        window.clearTimeout(forcedStop);
        if (!activeWorker?.destroyed) activeWorker?.destroy();
        activePort.terminate();
      });
    }
    function fail(error: string) {
      if (!active) return;
      active = false;
      dispose();
      setState({ file, value: { error } });
    }
    function workerError() {
      fail('The PDF worker stopped responding.');
    }
    const timeout = window.setTimeout(() => fail('The PDF took too long to open.'), TIMEOUT_MS);

    async function open() {
      try {
        const data = new Uint8Array(await file.arrayBuffer());
        if (!active) return;
        port = new Worker(workerUrl, { type: 'module', name: 'aether-pdf' });
        port.addEventListener('error', workerError);
        worker = PDFWorker.create({ port });
        const options = {
          data,
          worker,
          // PDF.js 6 removed its eval implementation and ignores this older option.
          isEvalSupported: false,
          enableXfa: false,
          useWasm: false,
          useWorkerFetch: false,
          useSystemFonts: true,
          disableWorkerRendering: true,
          stopAtErrors: true,
          maxImageSize: MAX_CANVAS_PIXELS,
          canvasMaxAreaInBytes: MAX_CANVAS_PIXELS * 4,
        };
        task = getDocument(options);
        task.onPassword = () => fail('Password-protected PDFs cannot be opened here.');
        const document = await task.promise;
        if (!active) return;
        if (!document.numPages) throw new Error('PDF has no pages');
        window.clearTimeout(timeout);
        setState({ file, value: { document } });
      } catch {
        fail('The browser could not read this PDF.');
      }
    }

    void open();
    return () => {
      active = false;
      dispose();
    };
  }, [file]);

  return state?.file === file ? state.value : undefined;
}

function PdfPageText({ document, pageNumber }: { document: PDFDocumentProxy; pageNumber: number }) {
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<{ page: number; text?: string; truncated?: boolean }>();
  const current = result?.page === pageNumber ? result : undefined;

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    let reader: ReadableStreamDefaultReader | undefined;

    async function read() {
      try {
        const page = await document.getPage(pageNumber);
        if (!active) return;
        reader = page.streamTextContent().getReader();
        let text = '';
        let truncated = false;
        for (;;) {
          const { done, value } = await reader.read();
          if (!active) return;
          if (done) break;
          for (const item of value.items) {
            if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ');
            if (text.length > MAX_PAGE_TEXT) {
              truncated = true;
              break;
            }
          }
          if (truncated) {
            void reader.cancel().catch(() => {});
            break;
          }
        }
        setResult({ page: pageNumber, text: text.slice(0, MAX_PAGE_TEXT).trim(), truncated });
      } catch {
        if (active) setResult({ page: pageNumber });
      }
    }
    void read();
    return () => {
      active = false;
      void reader?.cancel().catch(() => {});
    };
  }, [document, expanded, pageNumber]);

  return <details className="index-preview__pdf-text" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>Page text</summary>
    {expanded && (current?.text
      ? <><pre tabIndex={0} role="region" aria-label="PDF page text"><bdi>{current.text}</bdi></pre>
        {current.truncated && <p>Showing the first 16,000 characters on this page.</p>}</>
      : <p role="status">{!current ? 'Reading page text…' :
        current.text === '' ? 'This page has no selectable text.' : 'Could not read text on this page.'}</p>)}
  </details>;
}

function PdfPages({ document, downloadAvailable }: { document: PDFDocumentProxy; downloadAvailable: boolean }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState('fit');
  const [availableWidth, setAvailableWidth] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState<{ key: string; failed: boolean }>();
  const fitWidth = zoom === 'fit' ? availableWidth : 0;
  const renderKey = `${pageNumber}/${zoom}/${fitWidth}`;
  const result = rendered?.key === renderKey ? rendered : undefined;

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const target = canvas.current;
    if (!target || (zoom === 'fit' && !fitWidth)) return;
    setRendered(undefined);
    let active = true;
    let render: RenderTask | undefined;
    const timeout = window.setTimeout(() => {
      active = false;
      render?.cancel();
      setRendered({ key: renderKey, failed: true });
    }, TIMEOUT_MS);
    async function draw(target: HTMLCanvasElement) {
      try {
        const page = await document.getPage(pageNumber);
        if (!active) return;
        const base = page.getViewport({ scale: 1 });
        if (!Number.isFinite(base.width * base.height) || base.width <= 0 || base.height <= 0) {
          throw new Error('Invalid PDF page dimensions');
        }
        const scale = zoom === 'fit' ? fitWidth / base.width : Number(zoom) / 75;
        const viewport = page.getViewport({ scale: Math.min(scale, MAX_CANVAS_SIDE / Math.max(base.width, base.height)) });
        const density = Math.min(window.devicePixelRatio || 1, 2,
          Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)),
          MAX_CANVAS_SIDE / Math.max(viewport.width, viewport.height));
        target.width = Math.max(1, Math.floor(viewport.width * density));
        target.height = Math.max(1, Math.floor(viewport.height * density));
        target.style.width = `${Math.max(1, Math.floor(viewport.width))}px`;
        target.style.height = `${Math.max(1, Math.floor(viewport.height))}px`;
        render = page.render({ canvas: target, viewport, annotationMode: AnnotationMode.DISABLE,
          transform: [density, 0, 0, density, 0, 0] });
        await render.promise;
        if (active) setRendered({ key: renderKey, failed: false });
        page.cleanup();
      } catch {
        if (active) setRendered({ key: renderKey, failed: true });
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void draw(target);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      render?.cancel();
      target.width = target.height = 0;
    };
  }, [document, fitWidth, pageNumber, renderKey, zoom]);

  function goTo(page: number) {
    setPageNumber(page);
    scroller.current?.scrollTo(0, 0);
  }
  const label = `Page ${pageNumber} of ${document.numPages}`;
  return <div className="index-preview__image-sheet">
    <div className="index-preview__sheet-bar">
      <div className="index-preview__pdf-pages" role="group" aria-label="PDF pages">
        <button type="button" className="index-preview__action" aria-label="Previous page" aria-disabled={pageNumber === 1}
          onClick={() => { if (pageNumber > 1) goTo(pageNumber - 1); }}><ChevronLeft size={18} aria-hidden="true" /></button>
        <span role="status">{label}</span>
        <button type="button" className="index-preview__action" aria-label="Next page" aria-disabled={pageNumber === document.numPages}
          onClick={() => { if (pageNumber < document.numPages) goTo(pageNumber + 1); }}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <label>Zoom <select value={zoom} onChange={event => setZoom(event.target.value)}>
        <option value="fit">Fit width</option>
        {[50, 75, 100, 125, 150, 200].map(value => <option key={value} value={value}>{value}%</option>)}
      </select></label>
    </div>
    <div className="index-preview__image-scroll index-preview__pdf-scroll" role="region" aria-label="PDF page preview" tabIndex={0} ref={scroller}>
      {!result && <p role="status">Rendering page…</p>}
      {result?.failed && <p role="alert">Could not display this page.{downloadAvailable && ' You can download the original.'}</p>}
      <canvas ref={canvas} hidden={!result || result.failed} role="img" aria-label={label} />
    </div>
    <PdfPageText document={document} pageNumber={pageNumber} />
  </div>;
}

export default function PdfSheet({ file, downloadAvailable }: { file: File; downloadAvailable: boolean }) {
  const state = usePdf(file);
  if (state && 'document' in state) return <PdfPages document={state.document} downloadAvailable={downloadAvailable} />;
  return <div className="index-preview__notice">
    <FileText size={34} aria-hidden="true" />
    <div role={state ? 'alert' : 'status'}>
      <h2>{state ? 'PDF preview unavailable' : 'Opening PDF'}</h2>
      <p>{state ? `${state.error}${downloadAvailable ? ' You can download the original.' : ''}` : 'Reading the local document.'}</p>
    </div>
  </div>;
}
