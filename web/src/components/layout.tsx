import { ChevronRight, Folder, FolderPlus, MoreHorizontal, Upload } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DriveNode } from '../lib/api';
import { Menu, MenuItem } from './ui';

export function DirectoryStrip({ title, ancestors = [], inFiles = false }: { title: string; ancestors?: DriveNode[]; inFiles?: boolean }) {
  const navigate = useNavigate();
  const collapsed = ancestors.length > 1;
  return <nav className="directory-strip" aria-label="Current location">
    <Folder size={13} aria-hidden="true" />
    {title !== 'Files' && inFiles && <><Link to="/drive">Files</Link><ChevronRight aria-hidden="true" size={13} /></>}
    {collapsed ? <><Menu label="Ancestor folders" trigger={<button className="crumb-overflow" aria-label="Ancestor folders"><MoreHorizontal size={16} /></button>}>
      {ancestors.map(item => <MenuItem key={item.id} onSelect={() => navigate(`/drive/${item.id}`)}>{item.name}</MenuItem>)}</Menu>
      <ChevronRight aria-hidden="true" size={13} /></> : ancestors.map(item => <span className="crumb-group" key={item.id}>
      <Link to={`/drive/${item.id}`}>{item.name}</Link><ChevronRight aria-hidden="true" size={13} /></span>)}
    <span className="current" aria-current="location" title={title}>{title}</span>
  </nav>;
}

export function LocationHeading({ title, count, action, children }: {
  title: string; count?: string; action?: { folder: () => void; upload: () => void; disabled: boolean }; children?: ReactNode;
}) {
  return <div className="location-heading">
    <div className="heading-name"><h1 title={title}>{title}</h1>{count && <span className="mono heading-count">{count}</span>}</div>
    {action && <div className="location-actions">
      <button className="button create-folder" type="button" onClick={action.folder} disabled={action.disabled} aria-label="New folder" title="New folder">
        <FolderPlus size={18} /><span>New folder</span></button>
      <button className="button primary" type="button" onClick={action.upload} disabled={action.disabled}>
        <Upload size={18} /> Upload files</button>
    </div>}{children}
  </div>;
}
