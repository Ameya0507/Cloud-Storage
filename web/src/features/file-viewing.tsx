import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Modal } from '../components/ui';
import { problem, type DriveNode } from '../lib/api';
import { api, canDownload, download, localFile } from '../lib/service';

const FilePreview = lazy(() => import('./preview/FilePreview').then(module => ({ default: module.FilePreview })));

export function useFileViewing() {
  const location = useLocation();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const origin = useRef<HTMLElement | null>(null);
  const params = new URLSearchParams(location.search);
  const id = params.get('preview');
  const prior = useRef(id);
  useEffect(() => {
    const closed = prior.current;
    prior.current = id;
    if (!closed || id) return;
    let timeout = 0;
    const frame = window.requestAnimationFrame(() => {
      // Let the viewer's dialog release its focus scope before restoring the launcher.
      timeout = window.setTimeout(() => {
        const row = [...document.querySelectorAll<HTMLElement>('[data-node-id]')].find(item => item.dataset.nodeId === closed);
        const target = origin.current?.isConnected ? origin.current
          : row?.querySelector<HTMLElement>('.name-button') ?? document.querySelector<HTMLElement>('#workspace');
        origin.current = null;
        target?.focus({ preventScroll: true });
      });
    });
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timeout); };
  }, [id]);

  function open(item: DriveNode, trigger?: HTMLElement | null) {
    if (item.kind !== 'FILE') return;
    const active = document.activeElement;
    origin.current = trigger ?? (active instanceof HTMLElement && active.closest('[data-node-id]')?.getAttribute('data-node-id') === item.id ? active : null);
    cache.setQueryData(['node', item.id], item);
    params.set('preview', item.id);
    navigate({ pathname: location.pathname, search: params.toString() }, {
      replace: Boolean(id),
      state: { aetherPreview: id ? location.state?.aetherPreview === true : true },
    });
  }

  function close() {
    if (location.state?.aetherPreview === true) {
      navigate(-1);
    } else {
      params.delete('preview');
      navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
    }
  }

  return { id, open, close };
}

export function FileViewer({ id, onClose, onError }: { id: string; onClose: () => void; onError: (message: string) => void }) {
  const item = useQuery({ queryKey: ['node', id], queryFn: ({ signal }) => api.node(id, signal) });
  if (item.isPending) return <Modal title="Opening preview" onClose={onClose}><p role="status">Loading file details…</p></Modal>;
  if (!item.data || item.data.kind !== 'FILE') return <Modal title="File unavailable" onClose={onClose}>
    <p role="alert">{item.isError ? problem(item.error) : 'Choose a file to open its preview.'}</p>
  </Modal>;

  const node = item.data;
  return <Suspense fallback={<div className="preview-pending" role="status">Opening preview…</div>}>
    <FilePreview name={node.name} sizeBytes={node.sizeBytes ?? undefined} file={localFile(node.id)} onClose={onClose}
      onDownload={canDownload(node) ? () => { try { download(node); } catch (error) { onError(problem(error)); } } : undefined} />
  </Suspense>;
}
