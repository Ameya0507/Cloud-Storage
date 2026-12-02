import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownUp, Download, FolderInput, Grid2X2, List, MoreHorizontal, Search, Trash2, UploadCloud, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { type Notify } from '../app/feedback';
import { usePreferences } from '../app/preferences';
import { DirectoryStrip, LocationHeading } from '../components/layout';
import { LoadingRows, Menu, MenuItem, Paging, usePages } from '../components/ui';
import { ApiError, problem, type DriveNode, type Owner, type TrashNode } from '../lib/api';
import { api, canDownload, download } from '../lib/service';
import { OperationDialog, useAncestors, type Operation } from './drive-dialogs';
import { EmptyFiles, FilesView } from './files-view';
import { useTransfers } from './transfers';

export type WorkspaceProps = { owner: Owner; offline: boolean; notify: Notify };
const noItems: DriveNode[] = [];
const sorts = [
  ['name_asc', 'Name: A–Z'], ['name_desc', 'Name: Z–A'],
  ['modified_desc', 'Modified: newest'], ['modified_asc', 'Modified: oldest'],
  ['size_desc', 'Size: largest'], ['size_asc', 'Size: smallest'],
];

export async function settle<T>(items: T[], work: (item: T) => Promise<unknown>) {
  const succeeded: T[] = [];
  const failed: { item: T; error: unknown }[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(items.length, 2) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      try { await work(item); succeeded.push(item); } catch (error) { failed.push({ item, error }); }
    }
  }));
  return { succeeded, failed };
}

export function useRefresh() {
  const client = useQueryClient();
  return useCallback(() => {
    for (const key of ['nodes', 'node', 'ancestors', 'search', 'trash', 'quota']) void client.invalidateQueries({ queryKey: [key] });
  }, [client]);
}

export function Drive({ owner, offline, notify, parent, search = false, onSearch }: WorkspaceProps & { parent: string; search?: boolean; onSearch: () => void }) {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const type = params.get('type') ?? undefined;
  const sort = sorts.some(([key]) => key === params.get('sort')) ? params.get('sort') ?? undefined : undefined;
  const folder = useQuery({ queryKey: ['node', parent], enabled: !search && parent !== owner.rootId, queryFn: ({ signal }) => api.node(parent, signal) });
  const ancestors = useAncestors(folder.data, owner.rootId);
  const title = search ? 'Search' : folder.data?.name ?? 'Files';
  useEffect(() => { document.title = `${title} · Aether Drive`; }, [title]);
  return <div className="workspace-inner">
    <DirectoryStrip title={title} inFiles={!search && parent !== owner.rootId} ancestors={ancestors.data} />
    <DriveListing key={JSON.stringify([parent, search, q, type, sort])} owner={owner} offline={offline} notify={notify} parent={parent}
      title={title} search={search} onSearch={onSearch} q={q} type={type} sort={sort} setParam={(key, value) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value); else next.delete(key);
        setParams(next);
      }} />
  </div>;
}

function DriveListing({ owner, offline, notify, parent, title, search, onSearch, q, type, sort, setParam }: WorkspaceProps & {
  parent: string; title: string; search: boolean; onSearch: () => void; q: string; type: string | undefined; sort: string | undefined;
  setParam: (key: string, value: string | undefined) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [queuedRecovery, setQueuedRecovery] = useState<TrashNode[]>([]);
  const [working, setWorking] = useState(false);
  const selectionAnchor = useRef<string | null>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const { view, setView } = usePreferences();
  const transfer = useTransfers();
  const refresh = useRefresh();
  const navigate = useNavigate();
  const pages = usePages();
  const listing = useQuery({
    queryKey: search ? ['search', 'page', q, type, pages.cursor] : ['nodes', parent, pages.cursor, sort],
    enabled: !search || Boolean(q),
    queryFn: ({ signal }) => search ? api.search(q, type, pages.cursor, 100, signal) : api.nodes(parent, pages.cursor, sort, signal),
  });
  const items = listing.data?.items ?? noItems;
  const selection = items.filter(item => selected.has(item.id));
  const disabled = offline || working || (!search && listing.isError && !listing.data);
  useEffect(() => {
    if (!listing.data) return;
    const valid = new Set(listing.data.items.map(item => item.id));
    setSelected(current => {
      const kept = new Set([...current].filter(id => valid.has(id)));
      return kept.size === current.size ? current : kept;
    });
  }, [listing.data]);

  const clear = useCallback(() => { selectionAnchor.current = null; setSelected(new Set()); setSelectMode(false); }, []);
  function toggle(item: DriveNode) {
    selectionAnchor.current = item.id;
    setSelected(current => {
      const changed = new Set(current);
      if (changed.has(item.id)) changed.delete(item.id); else changed.add(item.id);
      return changed;
    });
  }
  function selectAll() {
    setSelected(selected.size === items.length ? new Set() : new Set(items.map(item => item.id)));
  }
  function select(event: MouseEvent, item: DriveNode) {
    const anchor = items.findIndex(candidate => candidate.id === selectionAnchor.current);
    if (event.shiftKey && anchor >= 0) {
      const end = items.indexOf(item);
      setSelected(new Set(items.slice(Math.min(anchor, end), Math.max(anchor, end) + 1).map(candidate => candidate.id)));
    } else if (event.ctrlKey || event.metaKey || selectMode) {
      toggle(item);
    } else {
      selectionAnchor.current = item.id;
      setSelected(new Set([item.id]));
    }
  }

  function open(item: DriveNode) {
    if (item.kind === 'FOLDER') navigate(`/drive/${item.id}`);
    else setOperation({ kind: 'details', item });
  }

  function getFile(item: DriveNode) {
    try { download(item); } catch (error) { notify({ text: problem(error), error: true }); }
  }

  const trash = useCallback(async (targets: DriveNode[]) => {
    if (disabled || !targets.length) return;
    setWorking(true);
    try {
      const { succeeded, failed } = await settle(targets, item => api.sendToTrash(item.id));
      if (succeeded.length) {
        setSelected(current => new Set([...current].filter(id => !succeeded.some(item => item.id === id))));
        notify({ text: succeeded.length === 1 ? `Moved ${succeeded[0].name} to Trash.` : `Moved ${succeeded.length} items to Trash.`, action: () => {
          void settle(succeeded, item => api.restore(item.id)).then(result => {
            refresh();
            if (result.succeeded.length) notify({ text: `${result.succeeded.length === 1 ? 'Item' : `${result.succeeded.length} items`} restored.` });
            if (result.failed.length) {
              const at = new Date().toISOString();
              const conflicts = result.failed.filter(({ error }) => error instanceof ApiError && [404, 409].includes(error.status));
              if (conflicts.length) setQueuedRecovery(conflicts.map(({ item }) => ({ ...item, originalParentId: item.parentId, trashedAt: at, purgeAt: '' })));
              else notify({ text: `Could not restore all items. Try again in Trash. ${problem(result.failed[0].error)}`, error: true });
            }
          });
        } });
      }
      if (failed.length) notify({ text: `${failed.length === 1 ? failed[0].item.name : `${failed.length} items`} could not be moved. ${problem(failed[0].error)}`, error: true });
    } finally { setWorking(false); refresh(); }
  }, [disabled, notify, refresh]);

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (operation || queuedRecovery.length || document.querySelector('[role="dialog"],[role="menu"]') ||
          (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable="true"]'))) return;
      if (event.target instanceof HTMLElement && event.target !== document.body && !event.target.closest('#workspace')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a' && items.length) {
        event.preventDefault(); setSelected(new Set(items.map(item => item.id)));
      } else if (event.key === 'Escape') clear();
      else if (event.key === 'Delete' && selection.length && !disabled) { event.preventDefault(); void trash(selection); }
      else if (event.key === 'F2' && selection.length === 1 && !disabled) { event.preventDefault(); setOperation({ kind: 'rename', item: selection[0] }); }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [clear, disabled, items, operation, queuedRecovery.length, selection, trash]);

  async function submit(values: { name: string; parentId: string }) {
    const active = operation ?? (queuedRecovery[0] ? { kind: 'restore' as const, item: queuedRecovery[0] } : null);
    if (!active) return;
    try {
      switch (active.kind) {
        case 'create':
          await api.folder(parent, values.name);
          notify({ text: 'Folder created.' });
          break;
        case 'rename':
          await api.patch(active.item, { name: values.name });
          notify({ text: 'Item renamed.' });
          break;
        case 'restore':
          await api.restore(active.item.id, values);
          notify({ text: 'Item restored.' });
          break;
        case 'move': {
          const { succeeded, failed } = await settle(active.items.filter(item => item.parentId !== values.parentId), item => api.patch(item, { parentId: values.parentId }));
          if (succeeded.length) notify({ text: `Moved ${succeeded.length} ${succeeded.length === 1 ? 'item' : 'items'}.` });
          if (failed.length) {
            const ids = new Set(failed.map(({ item }) => item.id));
            setSelected(ids);
            setOperation({ kind: 'move', items: failed.map(({ item }) => item) });
            return `${failed.length} could not be moved. ${problem(failed[0].error)}`;
          }
          clear();
          break;
        }
      }
      refresh();
    } catch (error) {
      if (active.kind === 'rename' && error instanceof ApiError && error.status === 412) {
        try { setOperation({ kind: 'rename', item: await api.node(active.item.id) }); } catch { /* Keep the attempted input visible. */ }
      }
      return problem(error);
    } finally { refresh(); }
  }

  const next = pages.advance(listing.data?.nextCursor);
  const count = listing.data?.total !== undefined ? `${listing.data.total} ${listing.data.total === 1 ? 'item' : 'items'}` :
    listing.data ? `${items.length} shown` : undefined;
  const activeDialog = operation ?? (queuedRecovery[0] ? { kind: 'restore' as const, item: queuedRecovery[0] } : null);
  const payload = (data: FileList | File[]) => {
    if (!disabled) transfer.queue(Array.from(data), parent, title);
  };

  return <div className="listing-region" onDragEnter={event => {
    if (search || disabled || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault(); dragDepth.current++; setDragging(true);
  }} onDragOver={event => {
    if (!search && event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    }
  }} onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
    onDrop={event => {
      if (search) return;
      event.preventDefault(); dragDepth.current = 0; setDragging(false);
      const entries = Array.from(event.dataTransfer.items).filter(item => item.kind === 'file');
      const files = entries.length ? entries.flatMap(item => {
        if (item.webkitGetAsEntry?.()?.isDirectory) return [];
        const file = item.getAsFile();
        return file ? [file] : [];
      }) : Array.from(event.dataTransfer.files);
      if (entries.length > files.length) notify({ text: 'Folder imports are unavailable. Choose individual files.', error: true });
      payload(files);
    }}>
    <LocationHeading title={title} count={search && !q ? undefined : count} action={search ? undefined : {
      disabled, folder: () => setOperation({ kind: 'create' }), upload: () => uploadInput.current?.click(),
    }}>
      {search && <button className="button search-again" onClick={onSearch}><Search size={18} /> {q ? 'Edit search' : 'Find a file'}</button>}
    </LocationHeading>
    <input ref={uploadInput} type="file" hidden multiple onChange={event => {
      if (event.currentTarget.files) payload(event.currentTarget.files);
      event.currentTarget.value = '';
    }} />
    {search && q && <p className="query-summary muted">Results for <strong>“{q}”</strong></p>}
    <div className="listing-toolbar" aria-label={selection.length ? 'Selection actions' : 'File controls'}>
      {selection.length ? <>
        <span className="mono selected-count" role="status">{selection.length} selected</span>
        <button className="quiet-button clear-selection" onClick={clear}><X size={16} /> Clear</button>
        <div className="toolbar-end">
          <button className="button selection-action" disabled={disabled} onClick={() => setOperation({ kind: 'move', items: selection })}><FolderInput size={18} /><span>Move</span></button>
          <button className="button selection-action danger" disabled={disabled} onClick={() => void trash(selection)}><Trash2 size={18} /><span>Move to Trash</span></button>
          <Menu label="Selection actions" trigger={<button className="icon-button" aria-label="More selection actions"><MoreHorizontal size={20} /></button>}>
            <MenuItem onSelect={selectAll}>{selection.length === items.length ? 'Deselect all shown' : 'Select all shown'}</MenuItem>
            {selection.length === 1 && <MenuItem onSelect={() => setOperation({ kind: 'details', item: selection[0] })}>Details</MenuItem>}
            {selection.length === 1 && !disabled && <MenuItem onSelect={() => setOperation({ kind: 'rename', item: selection[0] })}>Rename</MenuItem>}
            {selection.length === 1 && canDownload(selection[0]) && <MenuItem onSelect={() => getFile(selection[0])}><Download size={16} /> Download</MenuItem>}
          </Menu>
        </div>
      </> : <>
        <span className="toolbar-label">{search ? 'Results' : 'Contents'}{count && <span className="toolbar-count mono"> · {count}</span>}</span>
        <div className="toolbar-end">
          {search ? <Menu label="Filter by type" trigger={<button className="button sort-button">{type === 'FILE' ? 'Files' : type === 'FOLDER' ? 'Folders' : 'All types'}</button>}>
            {[[undefined, 'All types'], ['FILE', 'Files'], ['FOLDER', 'Folders']].map(([value, label]) =>
              <MenuItem key={label} onSelect={() => setParam('type', value)} selected={type === value}>{label}</MenuItem>)}
          </Menu> : <Menu label="Sort by" trigger={<button className="button sort-button" title={sorts.find(([key]) => key === sort)?.[1] ?? 'Name: A–Z'}>
            <ArrowDownUp size={17} /> Sort</button>}>
            {sorts.map(([key, label]) => <MenuItem key={key} onSelect={() => setParam('sort', key === 'name_asc' ? undefined : key)}
              selected={(sort ?? 'name_asc') === key}>{label}</MenuItem>)}
          </Menu>}
          <div className="segment view-control" aria-label="View">
            <button type="button" aria-pressed={view === 'list'} title="List view" aria-label="List view" onClick={() => setView('list')}><List size={18} /></button>
            <button type="button" aria-pressed={view === 'grid'} title="Grid view" aria-label="Grid view" onClick={() => setView('grid')}><Grid2X2 size={17} /></button>
          </div>
          <button className="button mobile-select" type="button" aria-pressed={selectMode} onClick={() => selectMode ? clear() : setSelectMode(true)}>{selectMode ? 'Done' : 'Select'}</button>
        </div>
      </>}
    </div>
    {listing.isError && <div className={`banner ${listing.data ? 'warning' : 'danger'}`} role="alert">
      {listing.data ? 'Could not refresh. Showing the last loaded items.' : problem(listing.error)}
      {!listing.data && listing.error instanceof ApiError && listing.error.status === 404 ? <Link className="text-button" to="/drive">Back to Files</Link> :
        <button className="text-button" onClick={() => void listing.refetch()}>Retry</button>}</div>}
    {search && !q ? <div className="empty-state"><Search size={32} /><h2>Search filenames and extensions</h2><p className="muted">Find items by name in your workspace.</p></div>
      : listing.isPending ? <LoadingRows /> : listing.data && (items.length ? <FilesView items={items} selected={new Set(selection.map(item => item.id))}
        view={view} selectMode={selectMode} offline={disabled} select={select} toggle={toggle} selectAll={selectAll} open={open}
        operation={setOperation} trash={item => void trash(selected.has(item.id) ? selection : [item])} download={getFile} /> : <EmptyFiles search={search} />)}
    <Paging index={pages.index} next={next && (() => { clear(); next(); })} previous={pages.previous && (() => { clear(); pages.previous?.(); })} />
    {dragging && <div className="drop-boundary"><UploadCloud size={30} /> Drop files into {title}</div>}
    {activeDialog && <OperationDialog key={operation?.kind ?? queuedRecovery[0]?.id} operation={activeDialog} offline={offline} root={owner.rootId}
      onClose={() => operation ? setOperation(null) : setQueuedRecovery(queue => queue.slice(1))} onSubmit={submit} onDownload={getFile} />}
  </div>;
}
