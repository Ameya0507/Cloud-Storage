import * as Dialog from '@radix-ui/react-dialog';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Check, ChevronLeft, ChevronRight, File, FileAudio, FileImage, FileSpreadsheet, FileText, Folder, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { DriveNode } from '../lib/api';

export function Brand({ markOnly = false }: { markOnly?: boolean }) {
  return <span className={`brand${markOnly ? ' mark-only' : ''}`} aria-label="Aether Drive" role="img"><span className="brand-mark" aria-hidden="true" /><span aria-hidden="true">aether</span></span>;
}

export function NodeIcon({ item, size = 24 }: { item: DriveNode; size?: number }) {
  const extension = item.name.split('.').pop()?.toLowerCase() ?? '';
  if (item.kind === 'FOLDER') return <Folder size={size} className="folder-icon" aria-hidden="true" />;
  const Icon = /^(csv|xlsx|ods)$/.test(extension) ? FileSpreadsheet : /^(txt|md|pdf|docx)$/.test(extension)
    ? FileText : /^(jpg|jpeg|png|webp|gif)$/.test(extension) ? FileImage : /^(mp3|wav|flac)$/.test(extension) ? FileAudio : File;
  return <Icon size={size} aria-hidden="true" />;
}

export function Modal({ title, description, children, className = '', onClose }: {
  title: string; description?: string; children: ReactNode; className?: string; onClose: () => void;
}) {
  const [origin] = useState(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return null;
    const triggerId = active.closest('[role="menu"]')?.getAttribute('aria-labelledby');
    return (triggerId && document.getElementById(triggerId)) || active;
  });
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-scrim" />
      <Dialog.Content className={`dialog ${className}`} {...(!description && { 'aria-describedby': undefined })}
        onCloseAutoFocus={event => {
          event.preventDefault();
          window.requestAnimationFrame(() => {
            const active = document.activeElement;
            if (active instanceof HTMLElement && active.closest('[role="dialog"]')) return;
            const target = origin?.isConnected && origin !== document.body ? origin : document.querySelector<HTMLElement>('#workspace');
            target?.focus({ preventScroll: true });
          });
        }}>
        <div className="dialog-head">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close className="icon-button" title="Close" aria-label="Close"><X size={20} /></Dialog.Close>
        </div>
        {description && <Dialog.Description className="muted">{description}</Dialog.Description>}
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function Menu({ trigger, children, label }: { trigger: ReactNode; children: ReactNode; label?: string }) {
  return <Dropdown.Root>
    <Dropdown.Trigger asChild>{trigger}</Dropdown.Trigger>
    <Dropdown.Portal><Dropdown.Content className="menu" sideOffset={6} align="end" aria-label={label}>{children}</Dropdown.Content></Dropdown.Portal>
  </Dropdown.Root>;
}

export function MenuItem({ children, onSelect, selected = false, danger = false }: {
  children: ReactNode; onSelect: () => void; selected?: boolean; danger?: boolean;
}) {
  return <Dropdown.Item className={`menu-item${danger ? ' danger' : ''}`} onSelect={onSelect}>
    <span>{children}</span>{selected && <Check size={16} aria-label="Current" />}
  </Dropdown.Item>;
}

export function Paging({ index, next, previous }: { index: number; next?: () => void; previous?: () => void }) {
  if (!next && !previous) return null;
  return <nav className="paging" aria-label="Results pages">
    <button className="button" type="button" disabled={!previous} onClick={previous}><ChevronLeft size={16} /> Previous</button>
    <span className="mono">Page {index + 1}</span>
    <button className="button" type="button" disabled={!next} onClick={next}>Next <ChevronRight size={16} /></button>
  </nav>;
}

export function usePages() {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [index, setIndex] = useState(0);
  return {
    cursor: cursors[index],
    index,
    previous: index > 0 ? () => setIndex(index - 1) : undefined,
    advance(cursor?: string | null) {
      return cursor ? () => {
        setCursors([...cursors.slice(0, index + 1), cursor]);
        setIndex(index + 1);
      } : undefined;
    },
  };
}

export function LoadingRows() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(timer);
  }, []);
  return <div role="status" className="loading-rows">
    <span className="sr-only">Loading files</span>
    {visible && Array.from({ length: 8 }, (_, index) => <div key={index} aria-hidden="true"><span /></div>)}
  </div>;
}
