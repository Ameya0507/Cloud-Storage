import { CheckSquare, Folder, MoreHorizontal } from 'lucide-react';
import { useEffect, useRef, type MouseEvent } from 'react';
import { type View } from '../app/preferences';
import { Menu, MenuItem, NodeIcon } from '../components/ui';
import type { DriveNode } from '../lib/api';
import { bytes, shortDate } from '../lib/format';
import { canDownload } from '../lib/service';
import type { Operation } from './drive-dialogs';

const displaySize = (item: DriveNode) => item.sizeBytes === null || item.kind === 'FOLDER' ? '—' : bytes(item.sizeBytes);

export function CheckTarget({ checked, mixed = false, label, onChange }: { checked: boolean; mixed?: boolean; label: string; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (input.current) input.current.indeterminate = mixed; }, [mixed]);
  return <label className="checkbox-target">
    <input ref={input} type="checkbox" aria-label={label} checked={checked} onClick={event => event.stopPropagation()} onChange={onChange} />
  </label>;
}

export function FilesView({ items, selected, view, selectMode, offline, select, toggle, selectAll, open, operation, trash, download }: {
  items: DriveNode[]; selected: Set<string>; view: View; selectMode: boolean; offline: boolean;
  select: (event: MouseEvent, item: DriveNode) => void; toggle: (item: DriveNode) => void; selectAll: () => void;
  open: (item: DriveNode) => void; operation: (operation: Operation) => void; trash: (item: DriveNode) => void; download: (item: DriveNode) => void;
}) {
  const openItem = (event: MouseEvent, item: DriveNode) => {
    event.stopPropagation();
    if (selectMode || event.metaKey || event.ctrlKey || event.shiftKey) select(event, item);
    else open(item);
  };
  const blank = (event: MouseEvent, item: DriveNode) => {
    if ((event.target as HTMLElement).closest('button,input,label,[role="menuitem"]')) return;
    if (selectMode || window.matchMedia('(min-width: 768px)').matches) select(event, item);
    else open(item);
  };
  const context = (event: MouseEvent, item: DriveNode) => {
    event.preventDefault();
    if (!selected.has(item.id)) select(event, item);
    showActions(event.currentTarget);
  };
  function showActions(container: Element) {
    const trigger = container.querySelector<HTMLButtonElement>('.item-more');
    trigger?.focus({ preventScroll: true });
    trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }
  function actions(item: DriveNode) {
    return <Menu label={`Actions for ${item.name}`} trigger={<button type="button" className="icon-button item-more"
      aria-label={`Actions for ${item.name}`} title="Actions" onClick={event => event.stopPropagation()}><MoreHorizontal size={20} /></button>}>
      <MenuItem onSelect={() => operation({ kind: 'details', item })}>Details</MenuItem>
      {item.kind === 'FILE' && <MenuItem onSelect={() => open(item)}>Preview</MenuItem>}
      {canDownload(item) && <MenuItem onSelect={() => download(item)}>Download</MenuItem>}
      {!offline && <>
        <MenuItem onSelect={() => operation({ kind: 'rename', item })}>Rename</MenuItem>
        <MenuItem onSelect={() => operation({ kind: 'move', items: selected.has(item.id) ? items.filter(item => selected.has(item.id)) : [item] })}>Move to folder</MenuItem>
        <MenuItem danger onSelect={() => trash(item)}>Move to Trash</MenuItem>
      </>}
    </Menu>;
  }
  if (view === 'grid') return <ul className={`file-grid${selectMode ? ' select-mode' : ''}`} aria-label="Files">
    {items.map(item => <li key={item.id} data-node-id={item.id} className={`file-tile${selected.has(item.id) ? ' selected' : ''}`}
      onClick={event => blank(event, item)} onContextMenu={event => context(event, item)} onKeyDown={event => {
        if (event.key === 'F10' && event.shiftKey) { event.preventDefault(); showActions(event.currentTarget); }
      }}>
      <div className={`preview-sheet ${item.kind === 'FOLDER' ? 'preview-folder' : ''}`}>
        <button className="tile-open" type="button" aria-label={`Open ${item.name}`} onClick={event => openItem(event, item)}><NodeIcon item={item} size={item.kind === 'FOLDER' ? 36 : 32} /></button>
        <div className="tile-check"><CheckTarget checked={selected.has(item.id)} label={`Select ${item.name}`} onChange={() => toggle(item)} /></div>
        {actions(item)}
      </div>
      <button className="name-button" type="button" title={item.name} onClick={event => openItem(event, item)}>{item.name}</button>
      <div className="tile-meta"><span className="mono">{displaySize(item)}</span><span aria-hidden="true"> · </span>{shortDate(item.updatedAt)}</div>
    </li>)}
  </ul>;
  return <table className={`file-table${selectMode ? ' select-mode' : ''}`} aria-label="Files">
    <colgroup><col className="col-select" /><col /><col className="col-modified" /><col className="col-size" /><col className="col-actions" /></colgroup>
    <thead><tr>
      <th scope="col" className="select-cell"><CheckTarget checked={items.length > 0 && selected.size === items.length} mixed={selected.size > 0 && selected.size < items.length}
        label="Select all shown" onChange={selectAll} /></th>
      <th scope="col">Name</th><th scope="col" className="modified-cell">Modified</th><th scope="col" className="size-cell">Size</th>
      <th scope="col"><span className="sr-only">Actions</span></th>
    </tr></thead>
    <tbody>{items.map(item => <tr key={item.id} data-node-id={item.id} className={selected.has(item.id) ? 'selected' : ''}
      onClick={event => blank(event, item)} onDoubleClick={event => { if (!selectMode && !(event.target as HTMLElement).closest('button,input,label')) open(item); }}
      onContextMenu={event => context(event, item)} onKeyDown={event => {
        if (event.key === 'F10' && event.shiftKey) {
          event.preventDefault();
          showActions(event.currentTarget);
        }
      }}>
      <td className="select-cell"><CheckTarget checked={selected.has(item.id)} label={`Select ${item.name}`} onChange={() => toggle(item)} /></td>
      <td className="file-name-cell"><div className="file-name">
        <NodeIcon item={item} /><div className="file-name-text">
          <button type="button" className="name-button" onClick={event => openItem(event, item)} title={item.name}>{item.name}</button>
          <div className="compact-meta"><span className="mono">{displaySize(item)}</span> · {shortDate(item.updatedAt)}</div>
        </div></div></td>
      <td className="modified-cell" title={new Date(item.updatedAt).toLocaleString()}>{shortDate(item.updatedAt)}</td>
      <td className="size-cell mono">{displaySize(item)}</td>
      <td className="actions-cell">{actions(item)}</td>
    </tr>)}</tbody>
  </table>;
}

export function EmptyFiles({ search = false }: { search?: boolean }) {
  return <div className="empty-state">
    {search ? <CheckSquare size={32} /> : <Folder size={32} className="folder-icon" />}
    <h2>{search ? 'No matching items' : 'No files here yet'}</h2>
    <p className="muted">{search ? 'Try another filename or change the type filter.' : 'Upload a file or create a folder.'}</p>
  </div>;
}
