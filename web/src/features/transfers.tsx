import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Upload, X } from 'lucide-react';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { ApiError, problem, type DriveNode } from '../lib/api';
import { bytes } from '../lib/format';
import { api, demoMode, demoUploadConflict } from '../lib/service';

type State = 'Waiting to upload' | 'Preparing' | 'Uploading' | 'Name conflict' | 'Waiting for connection' | 'Processing' | 'Complete' | 'Failed' | 'Cancelling' | 'Cancelled';
type Job = {
  key: string; file?: File; name: string; size: number; parent: string; destination: string; state: State;
  acknowledged: number; id?: string; chunkSize?: number; message?: string; cancel?: boolean;
  collision?: DriveNode; keepBoth?: boolean;
};
type Snapshot = { jobs: Job[]; expanded: boolean };
const terminal = (job: Job) => job.state === 'Complete' || job.state === 'Cancelled';
const completeState = (state: string) => /^(available|complete|completed)$/i.test(state);
const wait = (delay: number) => new Promise(resolve => window.setTimeout(resolve, delay));
const demoLabels: Partial<Record<State, string>> = { 'Waiting to upload': 'Waiting to import', Uploading: 'Importing in this tab', Complete: 'Imported' };

class Transfers {
  private snapshot: Snapshot = { jobs: [], expanded: false };
  private listeners = new Set<() => void>();
  private running = new Set<string>();
  private timer: number | undefined;
  private authenticated = false;
  private online = true;

  constructor(private refresh: () => void) {}

  get = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };

  private publish(jobs: Job[], expanded = this.snapshot.expanded) {
    this.snapshot = { jobs, expanded };
    for (const listener of this.listeners) listener();
    if (this.timer !== undefined) window.clearTimeout(this.timer);
    this.timer = expanded && jobs.length && jobs.every(terminal) ? window.setTimeout(() => this.toggle(false), 5000) : undefined;
  }

  private find(key: string) { return this.snapshot.jobs.find(job => job.key === key)!; }

  private update(key: string, changes: Partial<Job>) {
    this.publish(this.snapshot.jobs.map(job => job.key === key ? { ...job, ...changes } : job));
  }

  toggle = (expanded = !this.snapshot.expanded) => this.publish(this.snapshot.jobs, expanded);
  clear = () => this.publish(this.snapshot.jobs.filter(job => !terminal(job)));

  queue = (files: File[], parent: string, destination: string) => {
    if (!files.length) return;
    const jobs: Job[] = files.map(file => ({ file, name: file.name, size: file.size, parent, destination,
      key: crypto.randomUUID(), state: 'Waiting to upload', acknowledged: 0 }));
    this.publish([...this.snapshot.jobs, ...jobs], true);
    this.pump();
  };

  connection(authenticated: boolean, online: boolean) {
    this.authenticated = authenticated;
    this.online = online;
    if (authenticated && online) {
      for (const job of this.snapshot.jobs) {
        if (job.state === 'Waiting for connection' && !this.running.has(job.key)) this.update(job.key, { state: 'Waiting to upload' });
      }
      this.pump();
    }
  }

  retry = (key: string) => {
    this.update(key, { state: 'Waiting to upload', message: undefined });
    this.pump();
  };

  cancel = (key: string) => {
    this.update(key, { cancel: true, state: 'Cancelling', message: undefined });
    this.pump();
  };

  keepBoth = (key: string) => {
    this.update(key, { keepBoth: true, collision: undefined, state: 'Waiting to upload' });
    this.pump();
  };

  private pump() {
    if (!this.authenticated || !this.online) return;
    for (const job of this.snapshot.jobs) {
      if (this.running.size >= 2) return;
      if ((job.state === 'Waiting to upload' || job.state === 'Cancelling') && !this.running.has(job.key)) {
        this.running.add(job.key);
        void this.run(job.key).finally(() => { this.running.delete(job.key); this.pump(); });
      }
    }
  }

  private async run(key: string) {
    let lastProgress = 0;
    try {
      let job = this.find(key);
      if (!job.cancel && !job.id && job.file) {
        const collision = job.keepBoth ? undefined : demoUploadConflict(job.parent, job.name);
        if (collision) {
          this.update(key, { state: 'Name conflict', collision });
          return;
        }
        this.update(key, { state: 'Preparing' });
        const started = await api.startUpload(job.parent, job.file, key);
        this.update(key, started);
        this.refresh();
        job = this.find(key);
      }
      if (!job.cancel && job.id && job.chunkSize && job.file) {
        const { id, chunkSize, file } = job;
        const remote = await api.uploadState(id);
        if (completeState(remote.state)) {
          this.update(key, { state: 'Complete', acknowledged: file.size, file: undefined });
          return;
        }
        const chunks = new Set(remote.receivedChunks);
        let acknowledged = [...chunks].reduce((sum, index) => sum + Math.max(0, Math.min(chunkSize, file.size - index * chunkSize)), 0);
        this.update(key, { state: 'Uploading', acknowledged });
        for (let index = 0; index * chunkSize < file.size && !this.find(key).cancel; index++) {
          if (!this.online || !this.authenticated) throw new TypeError('Connection unavailable.');
          if (chunks.has(index)) continue;
          const data = await file.slice(index * chunkSize, (index + 1) * chunkSize).arrayBuffer();
          const hash = await crypto.subtle.digest('SHA-256', data);
          const digest = Array.from(new Uint8Array(hash), part => part.toString(16).padStart(2, '0')).join('');
          if (this.find(key).cancel) break;
          await api.uploadChunk(id, index, data, digest);
          acknowledged += data.byteLength;
          if (performance.now() - lastProgress >= 250) {
            this.update(key, { acknowledged });
            lastProgress = performance.now();
          }
        }
        if (!this.find(key).cancel) {
          this.update(key, { state: 'Processing', acknowledged: file.size });
          if (demoMode) await wait(380);
          if (!this.find(key).cancel) {
            const result = await api.completeUpload(id);
            if (result && 'state' in result && !completeState(result.state)) {
              for (let attempt = 0; attempt < 30 && !this.find(key).cancel; attempt++) {
                await wait(1000);
                if (!this.authenticated || !this.online) throw new TypeError('Connection unavailable.');
                const status = await api.uploadState(id);
                if (completeState(status.state)) break;
                if (attempt === 29 || /^(failed|cancelled)$/i.test(status.state)) throw new Error('Publication did not finish. Retry to check the transfer again.');
              }
            }
            if (!this.find(key).cancel || (result && 'kind' in result)) {
              this.update(key, { state: 'Complete', acknowledged: file.size, file: undefined });
              return;
            }
          }
        }
      }
      job = this.find(key);
      if (job.cancel) {
        if (job.id) await api.cancelUpload(job.id);
        this.update(key, { state: 'Cancelled', file: undefined, collision: undefined });
      }
    } catch (error) {
      const disconnected = !this.online || !this.authenticated || (error instanceof ApiError && error.status === 401);
      this.update(key, { state: disconnected ? 'Waiting for connection' : 'Failed', message: disconnected ? undefined : problem(error) });
    } finally {
      this.refresh();
    }
  }
}

const Context = createContext<Transfers | null>(null);

export function TransferProvider({ children, authenticated, online }: { children: ReactNode; authenticated: boolean; online: boolean }) {
  const queryClient = useQueryClient();
  const queue = useMemo(() => new Transfers(() => {
    for (const key of ['nodes', 'search', 'quota']) void queryClient.invalidateQueries({ queryKey: [key] });
  }), [queryClient]);
  useEffect(() => queue.connection(authenticated, online), [authenticated, online, queue]);
  return <Context.Provider value={queue}>{children}</Context.Provider>;
}

export function useTransfers() { return useContext(Context)!; }

export function TransferButton() {
  const queue = useTransfers();
  const { jobs, expanded } = useSyncExternalStore(queue.subscribe, queue.get);
  const active = jobs.filter(job => !terminal(job)).length;
  return <button type="button" className="transfer-button quiet-button" onClick={() => queue.toggle()}
    disabled={!jobs.length} aria-expanded={jobs.length ? expanded : undefined}>
    <Upload size={18} aria-hidden="true" /><span>Transfers</span>{' '}<span className="mono transfer-count">{active}</span>
  </button>;
}

export function TransferDrawer() {
  const queue = useTransfers();
  const { jobs, expanded } = useSyncExternalStore(queue.subscribe, queue.get);
  if (!jobs.length) return null;
  const finished = jobs.filter(terminal).length;
  const failed = jobs.filter(job => job.state === 'Failed').length;
  const conflicts = jobs.filter(job => job.state === 'Name conflict').length;
  const active = jobs.length - finished - failed - conflicts;
  const total = jobs.reduce((sum, job) => sum + job.size, 0);
  const copied = jobs.reduce((sum, job) => sum + job.acknowledged, 0);
  const progress = total ? Math.min(finished === jobs.length ? 100 : 99, copied / total * 100) : (finished === jobs.length ? 100 : 0);
  const status = active ? `${active} ${active === 1 ? 'transfer' : 'transfers'} in progress` :
    conflicts ? `${conflicts} ${conflicts === 1 ? 'file needs' : 'files need'} a decision` : failed ? `${failed} failed` : 'Transfers finished';
  return <section className={`transfer-drawer${expanded ? ' expanded' : ''}`} aria-label="Transfers">
    <button className="transfer-head" type="button" aria-expanded={expanded} aria-controls={expanded ? 'transfer-body' : undefined}
      aria-label={`${expanded ? 'Collapse' : 'Expand'} transfers: ${status}`} onClick={() => queue.toggle()}>
      <Upload size={18} /><strong>{status}</strong><progress aria-label="Overall transfer progress" max={100} value={progress} />
      <span className="mono">{bytes(copied)} / {bytes(total)}</span>{expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
    </button>
    <span className="sr-only" role="status">{status}</span>
    {expanded && <div className="transfer-body" id="transfer-body">
      <div className="transfer-note"><span>{demoMode ? 'Local import · Files stay in this tab.' : 'Keep this tab open until uploads finish.'}</span>
        {finished > 0 && <button className="text-button" onClick={queue.clear}>Clear completed</button>}</div>
      <ul>{jobs.map(job => <li key={job.key}>
        <div className="transfer-file"><strong title={job.name}>{job.name}</strong><span className="muted">{job.destination}</span></div>
        <div><div>{(demoMode ? demoLabels[job.state] : undefined) ?? job.state}</div>
          <small className="mono muted">{bytes(job.acknowledged)} / {bytes(job.size)}</small>
          {job.collision && <small className="muted">Existing: {job.collision.name} ({job.collision.kind === 'FOLDER' ? 'folder' :
            bytes(job.collision.sizeBytes ?? 0)}) · Incoming: {bytes(job.size)}</small>}
          {job.message && <small className="error-text">{job.message}</small>}</div>
        {job.state === 'Failed' && <button className="text-button" onClick={() => queue.retry(job.key)}>Retry</button>}
        {job.state === 'Name conflict' && <><button className="text-button" onClick={() => queue.keepBoth(job.key)}>Keep both</button>
          <button className="text-button" onClick={() => queue.cancel(job.key)}>Skip</button></>}
        {!terminal(job) && job.state !== 'Cancelling' && job.state !== 'Name conflict' && <button className="icon-button" aria-label={`Cancel ${job.name}`} title="Cancel transfer"
          onClick={() => queue.cancel(job.key)}><X size={18} /></button>}
      </li>)}</ul>
    </div>}
  </section>;
}
