import { useQuery } from '@tanstack/react-query';
import { CircleAlert, Eye, EyeOff, HardDrive } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../app/preferences';
import { Brand, Modal } from '../components/ui';
import { ApiError, problem, type Owner } from '../lib/api';
import { bytes } from '../lib/format';
import { api, demoMode } from '../lib/service';

export function useQuota() {
  return useQuery({ queryKey: ['quota'], queryFn: ({ signal }) => api.quota(signal) });
}

export function Login({ onLogin, expired }: { onLogin: (owner: Owner) => void; expired: boolean }) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setError('');
    setPending(true);
    try {
      onLogin(await api.login(String(values.get('email')), String(values.get('password'))));
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 401 ? 'The email or password is incorrect.' : problem(failure));
    } finally {
      setPending(false);
    }
  }
  return <main className="sign-in"><div>
    <Brand /><h1>Sign in</h1><p className="muted">Access your Aether Drive.</p>
    {expired && <p role="status">Your session ended. Sign in to return to your workspace.</p>}
    <form onSubmit={submit}>
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<span className="password-input"><input name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required />
        <button type="button" className="icon-button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </div></main>;
}

const quotaBuckets = [
  ['activeBytes', 'Active files', 'active'],
  ['trashBytes', 'Trash', 'trash'],
  ['reservedBytes', 'Reserved for transfers', 'reserved'],
  ['pendingPurgeBytes', 'Pending deletion', 'purge'],
] as const;

export function SidebarStorage() {
  const quota = useQuota();
  if (!quota.data) return null;
  const data = quota.data;
  const used = quotaBuckets.reduce((sum, [key]) => sum + data[key], 0);
  return <Link to="/storage" className="sidebar-meter" aria-label={`${bytes(used)} of ${bytes(data.limitBytes)} used. View storage`}>
    <span className="meter-track"><span style={{ width: `${data.limitBytes ? Math.min(100, used / data.limitBytes * 100) : 0}%` }} /></span>
    <span className="mono">{bytes(used)} of {bytes(data.limitBytes)}</span>
  </Link>;
}

export function SettingsBody() {
  const preferences = usePreferences();
  const [help, setHelp] = useState(false);
  return <div className="settings-body">
    <section className="ruled-section"><h2>Appearance</h2>
      <Preference label="Theme" description="Choose how your workspace looks.">
        <div className="segment theme-choice" aria-label="Theme">{(['system', 'light', 'dark'] as const).map(theme => <button type="button" key={theme}
          aria-pressed={preferences.theme === theme} onClick={() => preferences.setTheme(theme)}>{theme}</button>)}</div>
      </Preference>
      <Preference label="Default view" description="Set the layout for files and folders.">
        <div className="segment" aria-label="Default view">{(['list', 'grid'] as const).map(view => <button key={view} type="button"
          aria-pressed={preferences.view === view} onClick={() => preferences.setView(view)}>{view}</button>)}</div>
      </Preference>
      <Preference label="Reduce transparency" description="Use opaque surfaces for floating controls.">
        <label className="checkbox-target"><input type="checkbox" aria-label="Reduce transparency" checked={preferences.opaque}
          onChange={event => preferences.setOpaque(event.target.checked)} /></label>
      </Preference>
    </section>
    <section className="ruled-section"><h2>About</h2>
      <Preference label="Aether Drive" description={demoMode ? 'Demo workspace · Changes reset when this page reloads.' : 'The Index'}><span className="mono">0.1.0</span></Preference>
      <Preference label="Keyboard shortcuts"><button className="button" onClick={() => setHelp(true)}>View shortcuts</button></Preference>
    </section>
    {help && <Modal title="Keyboard shortcuts" onClose={() => setHelp(false)}>
      <dl className="facts"><div><dt>Find a file</dt><dd>Ctrl / ⌘ K</dd></div><div><dt>Select shown items</dt><dd>Ctrl / ⌘ A</dd></div>
        <div><dt>Rename selected item</dt><dd>F2</dd></div><div><dt>Move selection to Trash</dt><dd>Delete</dd></div><div><dt>Clear selection or close dialog</dt><dd>Esc</dd></div></dl>
    </Modal>}
  </div>;
}

function Preference({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return <div className="preference"><div><strong>{label}</strong>{description && <p className="muted">{description}</p>}</div>{children}</div>;
}

export function StorageBody() {
  const quota = useQuota();
  const [help, setHelp] = useState(false);
  if (!quota.data) return <p role={quota.isError ? 'alert' : 'status'}>{quota.isError ? 'Storage information is unavailable.' : 'Loading storage…'}
    {quota.isError && <button className="text-button" onClick={() => void quota.refetch()}>Retry</button>}</p>;
  const data = quota.data;
  const used = quotaBuckets.reduce((sum, [key]) => sum + data[key], 0);
  const percent = data.limitBytes ? Math.round(used / data.limitBytes * 100) : 0;
  return <div className="settings-body storage-body">
    <div className="storage-total mono" aria-label={`${bytes(used)} of ${bytes(data.limitBytes)} used`}>{bytes(used)} <span>of {bytes(data.limitBytes)} used</span></div>
    {demoMode && <p className="muted">Sample usage includes metadata-only files. This tab can hold 300 MB of imported files.</p>}
    <div className="storage-bar" aria-hidden="true">{quotaBuckets.map(([key, , color]) => <span key={key} className={`quota-${color}`}
      style={{ flexBasis: `${data.limitBytes ? data[key] / data.limitBytes * 100 : 0}%` }} />)}</div>
    {percent >= 75 && <div className="banner warning"><CircleAlert size={18} />{percent >= 100 ? 'Storage is full.' : `${percent}% of storage is used.`}
      <Link className="text-button" to="/trash">Review Trash</Link></div>}
    <section className="ruled-section"><h2>Usage</h2>
      {quotaBuckets.map(([key, label, color]) => <Preference key={key} label={label}><span className={`quota-dot quota-${color}`} aria-hidden="true" /><span className="mono">{bytes(data[key])}</span></Preference>)}
    </section>
    <section className="ruled-section"><h2>Backups</h2>
      <Preference label={demoMode ? 'Demo data resets on reload.' : 'Backup instructions'}><button className="button" onClick={() => setHelp(true)}><HardDrive size={18} /> View instructions</button></Preference>
    </section>
    {help && <Modal title="Backup instructions" onClose={() => setHelp(false)}>
      {demoMode ? <p>Imported files stay in this tab’s memory. Keep the original copies. There is no remote storage or backup in the demo.</p> :
        <p>See the project’s deployment and backup documentation for the operator-managed backup process.</p>}
    </Modal>}
  </div>;
}
