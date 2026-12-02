import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

type Notice = { text: string; action?: () => void; label?: string; error?: boolean };
type Toast = Notice & { id: number };
export type Notify = (notice: Notice) => void;

function ToastView({ toast, dismiss }: { toast: Toast; dismiss: (id: number) => void }) {
  const remaining = useRef(toast.action ? 8000 : 5000);
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (hover || focused) return;
    const start = Date.now();
    const timer = window.setTimeout(() => dismiss(toast.id), remaining.current);
    return () => { window.clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (Date.now() - start)); };
  }, [dismiss, focused, hover, toast.id]);
  return <div className={`toast${toast.error ? ' danger' : ''}`} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <span role={toast.error ? 'alert' : 'status'}>{toast.text}</span>
    {toast.action && <button className="text-button" onClick={() => { dismiss(toast.id); toast.action?.(); }}>{toast.label ?? 'Undo'}</button>}
    <button className="icon-button" aria-label="Dismiss message" onClick={() => dismiss(toast.id)}><X size={16} /></button>
  </div>;
}

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const notify = useCallback<Notify>(notice => setToasts(toasts => [...toasts.slice(-2), { ...notice, id: next.current++ }]), []);
  const dismiss = useCallback((id: number) => setToasts(toasts => toasts.filter(toast => toast.id !== id)), []);
  return {
    notify,
    outlet: <div className="toasts">{toasts.map(toast => <ToastView key={toast.id} toast={toast} dismiss={dismiss} />)}</div>,
  };
}
