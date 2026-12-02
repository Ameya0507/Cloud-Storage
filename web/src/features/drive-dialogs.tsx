import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Folder, FolderOpen } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Modal, Paging, usePages } from '../components/ui';
import { type DriveNode, type TrashNode } from '../lib/api';
import { bytes, fullDate, validateName } from '../lib/format';
import { api, canDownload } from '../lib/service';

export type Operation =
  | { kind: 'create' }
  | { kind: 'rename'; item: DriveNode }
  | { kind: 'move'; items: DriveNode[] }
  | { kind: 'details'; item: DriveNode }
  | { kind: 'restore'; item: TrashNode }
  | { kind: 'purge'; item: TrashNode };

export function useAncestors(folder: DriveNode | undefined, rootId: string) {
  const parent = folder?.parentId;
  return useQuery({
    queryKey: ['ancestors', folder?.id, parent],
    enabled: Boolean(parent && parent !== rootId),
    queryFn: async ({ signal }) => {
      const parents: DriveNode[] = [];
      let id = parent;
      while (id && id !== rootId && parents.length < 32 && !parents.some(item => item.id === id)) {
        const node = await api.node(id, signal);
        parents.unshift(node);
        id = node.parentId;
      }
      return parents;
    },
  });
}

function FolderChoices({ parent, locked, onSelect }: { parent: string; locked: Set<string>; onSelect: (folder: DriveNode) => void }) {
  const pages = usePages();
  const listing = useQuery({
    queryKey: ['nodes', parent, pages.cursor, undefined],
    queryFn: ({ signal }) => api.nodes(parent, pages.cursor, undefined, signal),
  });
  const folders = listing.data?.items.filter(item => item.kind === 'FOLDER') ?? [];
  return <div className="folder-choices">
    {folders.map(folder => <button type="button" className="folder-choice" key={folder.id} disabled={locked.has(folder.id)}
      onClick={() => onSelect(folder)}><Folder size={20} /> <span>{folder.name}</span>
      {locked.has(folder.id) ? <small>Item being moved</small> : <ChevronRight size={16} />}</button>)}
    {!folders.length && <p className="muted" role={listing.isError ? 'alert' : 'status'}>
      {listing.isPending ? 'Loading folders…' : listing.isError ? 'Could not load folders.' : 'No subfolders on this page.'}</p>}
    <Paging index={pages.index} previous={pages.previous} next={pages.advance(listing.data?.nextCursor)} />
  </div>;
}

export function OperationDialog({ operation, root, offline, onClose, onSubmit, onDownload }: {
  operation: Operation; root: string; offline: boolean; onClose: () => void;
  onSubmit: (values: { name: string; parentId: string }) => Promise<string | undefined>;
  onDownload: (item: DriveNode) => void;
}) {
  const [path, setPath] = useState<{ id: string; name: string }[]>([{ id: root, name: 'Files' }]);
  const [name, setName] = useState(operation.kind === 'rename' || operation.kind === 'restore' ? operation.item.name : '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const item = 'item' in operation ? operation.item : null;
  const parent = path[path.length - 1];
  const needsName = operation.kind === 'create' || operation.kind === 'rename' || operation.kind === 'restore';
  const needsDestination = operation.kind === 'move' || operation.kind === 'restore';
  const sameDestination = operation.kind === 'move' && operation.items.every(item => item.parentId === parent.id);
  const changes = needsName && name !== (item?.name ?? '') || needsDestination && path.length > 1;
  const title = { create: 'New folder', rename: 'Rename', details: 'Details', move: 'Move to folder', restore: 'Restore to folder', purge: 'Delete forever?' }[operation.kind];
  const label = { create: 'Create folder', rename: 'Rename', details: 'Done', move: 'Move here', restore: 'Restore here', purge: 'Delete forever' }[operation.kind];
  const parentInfo = useQuery({
    queryKey: ['node', item?.parentId], enabled: operation.kind === 'details' && Boolean(item?.parentId && item.parentId !== root),
    queryFn: ({ signal }) => api.node(item!.parentId!, signal),
  });

  function close() {
    if (!pending && changes && !confirmDiscard) setConfirmDiscard(true);
    else onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || offline || sameDestination) return;
    const validation = needsName ? validateName(name.trim()) : '';
    if (validation) { setError(validation); return; }
    setError('');
    setPending(true);
    try {
      const message = await onSubmit({ name: name.trim(), parentId: parent.id });
      if (message) setError(message);
      else onClose();
    } finally {
      setPending(false);
    }
  }

  if (operation.kind === 'details') {
    const { item } = operation;
    return <Modal title={title} className="details-dialog" onClose={onClose}>
      <h3 className="detail-name">{item.name}</h3>
      <dl className="facts">
        <div><dt>Type</dt><dd>{item.kind === 'FILE' ? 'File' : 'Folder'}</dd></div>
        <div><dt>Size</dt><dd>{item.kind === 'FOLDER' ? 'Not calculated' : item.sizeBytes === null ? 'Unknown' :
          `${item.sizeBytes.toLocaleString()} bytes`}</dd></div>
        <div><dt>Created</dt><dd>{fullDate(item.createdAt)}</dd></div>
        <div><dt>Modified</dt><dd>{fullDate(item.updatedAt)}</dd></div>
        <div><dt>Location</dt><dd>{item.parentId === root ? 'Files' : parentInfo.data?.name ?? (parentInfo.isFetching ? 'Loading…' : 'Unavailable')}</dd></div>
      </dl>
      {canDownload(item) && <div className="dialog-actions"><button className="button" onClick={() => onDownload(item)}>Download</button></div>}
    </Modal>;
  }

  return <Modal title={confirmDiscard ? 'Discard changes?' : title} className={needsDestination ? 'folder-dialog' : ''} onClose={close}>
    {confirmDiscard ? <><p>Changes to this form will be lost.</p><div className="dialog-actions">
      <button className="button" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
      <button className="button primary" onClick={onClose}>Discard changes</button></div></> :
      <form onSubmit={submit}>
        {operation.kind === 'purge' && <p><strong>{operation.item.name}</strong> will be permanently deleted.
          {operation.item.kind === 'FOLDER' ? ' Includes folder contents.' :
            operation.item.sizeBytes !== null ? ` This file is ${bytes(operation.item.sizeBytes)}.` : ''}</p>}
        {needsName && <label>{operation.kind === 'create' ? 'Folder name' : 'Name'}
          <input value={name} autoFocus onChange={event => { setName(event.target.value); setError(''); }} onFocus={event => {
            if (operation.kind !== 'rename') return;
            const dot = name.lastIndexOf('.');
            event.currentTarget.setSelectionRange(0, operation.item.kind === 'FILE' && dot > 0 ? dot : name.length);
          }} /></label>}
        {needsDestination && <div className="destination">
          <div className="destination-title">
            <button type="button" className="icon-button" disabled={path.length === 1} aria-label="Parent folder"
              onClick={() => { setPath(path.slice(0, -1)); setError(''); }}><ChevronLeft size={18} /></button>
            <FolderOpen size={20} className="folder-icon" /><strong title={parent.name}>{parent.name}</strong>
          </div>
          <FolderChoices key={parent.id} parent={parent.id} locked={new Set(operation.kind === 'move' ? operation.items.map(item => item.id) : [])}
            onSelect={folder => { setPath([...path, folder]); setError(''); }} />
          {sameDestination && <small className="muted">The selected items are already in this folder.</small>}
        </div>}
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={close}>Cancel</button>
          <button type="submit" className={`button ${operation.kind === 'purge' ? 'danger-button' : 'primary'}`}
            disabled={pending || offline || sameDestination}>{pending ? 'Working…' : label}</button>
        </div>
      </form>}
  </Modal>;
}
