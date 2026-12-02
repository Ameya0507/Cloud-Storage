import { useQuery } from '@tanstack/react-query';
import { MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DirectoryStrip, LocationHeading } from '../components/layout';
import { LoadingRows, Menu, MenuItem, NodeIcon, Paging, usePages } from '../components/ui';
import { ApiError, problem, type TrashNode } from '../lib/api';
import { shortDate } from '../lib/format';
import { api, demoMode } from '../lib/service';
import { type WorkspaceProps, useRefresh } from './drive';
import { OperationDialog, type Operation } from './drive-dialogs';

function OriginalLocation({ parent, root }: { parent: string | null; root: string }) {
  const folder = useQuery({ queryKey: ['node', parent], enabled: Boolean(parent && parent !== root), queryFn: ({ signal }) => api.node(parent!, signal) });
  return <>{parent === root ? 'Files' : folder.data?.name ?? (folder.isFetching ? 'Loading…' : 'Unavailable')}</>;
}

export function Trash({ owner, offline, notify }: WorkspaceProps) {
  const pages = usePages();
  const listing = useQuery({ queryKey: ['trash', pages.cursor], queryFn: ({ signal }) => api.trash(signal, pages.cursor) });
  const [operation, setOperation] = useState<Operation | null>(null);
  const [working, setWorking] = useState(false);
  const refresh = useRefresh();
  useEffect(() => { document.title = 'Trash · Aether Drive'; }, []);
  const items = listing.data?.items ?? [];

  async function restore(item: TrashNode) {
    setWorking(true);
    try {
      await api.restore(item.id);
      notify({ text: 'Item restored.' });
    } catch (error) {
      if (error instanceof ApiError && [404, 409].includes(error.status)) setOperation({ kind: 'restore', item });
      else notify({ text: problem(error), error: true });
    } finally { setWorking(false); refresh(); }
  }

  return <div className="workspace-inner"><DirectoryStrip title="Trash" />
    <LocationHeading title="Trash" count={listing.data?.total !== undefined ? `${listing.data.total} ${listing.data.total === 1 ? 'item' : 'items'}` :
      listing.data ? `${items.length} shown` : undefined} />
    <div className="listing-toolbar"><span className="toolbar-label">Deleted items</span><span className="muted">
      {demoMode ? 'No automatic deletion in demo' : 'Restore items before their deletion date'}</span></div>
    {listing.isError && <div className="banner danger" role="alert">{problem(listing.error)} <button className="text-button" onClick={() => void listing.refetch()}>Retry</button></div>}
    {listing.isPending ? <LoadingRows /> : listing.data && (items.length ? <table className="trash-table" aria-label="Trash">
      <thead><tr><th scope="col">Name</th><th className="trash-location" scope="col">Original location</th>
        <th className="trash-date" scope="col">Deleted</th><th className="trash-date" scope="col">Delete after</th>
        <th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{items.map(item => {
        const purging = /^(purging|pending_purge)$/i.test(item.state ?? '');
        return <tr key={item.id}>
          <td><div className="file-name"><NodeIcon item={item} /><div className="file-name-text"><strong title={item.name}>{item.name}</strong>
            <div className="trash-compact"><OriginalLocation parent={item.originalParentId} root={owner.rootId} /> · {shortDate(item.trashedAt)}
              {!demoMode && item.purgeAt && ` · Delete after ${shortDate(item.purgeAt)}`}</div></div></div></td>
          <td className="trash-location"><OriginalLocation parent={item.originalParentId} root={owner.rootId} /></td>
          <td className="trash-date">{shortDate(item.trashedAt)}</td><td className="trash-date">{!demoMode && item.purgeAt ? shortDate(item.purgeAt) : '—'}</td>
          <td className="actions-cell">{purging ? <span className="muted">Deleting…</span> : <>
            <button className="icon-button restore-button" aria-label={`Restore ${item.name}`} title="Restore" disabled={offline || working}
              onClick={() => void restore(item)}><RotateCcw size={18} /></button>
            <Menu trigger={<button className="icon-button" aria-label={`Actions for ${item.name}`} disabled={offline || working}><MoreHorizontal size={20} /></button>}>
              <MenuItem onSelect={() => void restore(item)}>Restore</MenuItem>
              <MenuItem onSelect={() => setOperation({ kind: 'restore', item })}>Restore to folder</MenuItem>
              <MenuItem danger onSelect={() => setOperation({ kind: 'purge', item })}>Delete forever</MenuItem>
            </Menu></>}</td>
        </tr>;
      })}</tbody>
    </table> : <div className="empty-state"><Trash2 size={32} /><h2>Trash is empty</h2><p className="muted">Items moved to Trash appear here.</p></div>)}
    <Paging index={pages.index} previous={pages.previous} next={pages.advance(listing.data?.nextCursor)} />
    {operation && <OperationDialog operation={operation} root={owner.rootId} offline={offline} onClose={() => setOperation(null)}
      onDownload={() => {}} onSubmit={async values => {
        try {
          if (operation.kind === 'restore') {
            await api.restore(operation.item.id, values);
            notify({ text: 'Item restored.' });
          }
          if (operation.kind === 'purge') {
            await api.purge(operation.item.id);
            notify({ text: demoMode ? 'Item deleted from this demo.' : 'Permanent deletion requested.' });
          }
        } catch (error) { return problem(error); }
        finally { refresh(); }
      }} />}
  </div>;
}
