import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, Folder, HardDrive, Menu as MenuIcon, MoreHorizontal, Search, Settings, Trash2, UserRound } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DirectoryStrip, LocationHeading } from '../components/layout';
import { Brand, Menu, MenuItem, Modal } from '../components/ui';
import { api, demoMode } from '../lib/service';
import { ApiError, problem, setCsrf, type DriveNode, type Owner } from '../lib/api';
import { Login, SettingsBody, SidebarStorage, StorageBody } from '../features/account';
import { Drive, useRefresh, type DriveActions, type WorkspaceProps } from '../features/drive';
import { OperationDialog } from '../features/drive-dialogs';
import { FileViewer, useFileViewing } from '../features/file-viewing';
import { SearchDialog } from '../features/search';
import { TransferButton, TransferDrawer, TransferProvider } from '../features/transfers';
import { Trash } from '../features/trash';
import { useToasts } from './feedback';
import { PreferencesProvider } from './preferences';

const client = new QueryClient({
  defaultOptions: { queries: { networkMode: demoMode ? 'always' : 'online', staleTime: 15_000,
    retry: (count, error) => count < 1 && (!(error instanceof ApiError) || error.status >= 500) } },
});

const mainNav = [{ to: '/drive', label: 'Files', Icon: Folder }, { to: '/trash', label: 'Trash', Icon: Trash2 }];
const extraNav = [{ to: '/storage', label: 'Storage', Icon: HardDrive }, { to: '/settings', label: 'Settings', Icon: Settings }];

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    function update() { setOnline(navigator.onLine); }
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  return online;
}

function Session() {
  const [expired, setExpired] = useState(false);
  const online = useOnline();
  const query = useQueryClient();
  const session = useQuery({
    queryKey: ['session'], refetchOnWindowFocus: false, retry: false,
    queryFn: async ({ signal }) => {
      try {
        const owner = await api.me(signal);
        setCsrf(owner.csrfToken);
        return owner;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
  const navigate = useNavigate();
  useEffect(() => {
    function expire() {
      setExpired(true);
      void query.cancelQueries();
      query.setQueryData(['session'], null);
      query.removeQueries({ predicate: entry => entry.queryKey[0] !== 'session' });
    }
    window.addEventListener('aether-session-expired', expire);
    return () => window.removeEventListener('aether-session-expired', expire);
  }, [query]);
  const owner = session.data;
  return <TransferProvider authenticated={Boolean(owner)} online={demoMode || online}>
    {session.isPending ? <main className="session-message" role="status">Opening workspace…</main> :
      session.isError ? <main className="session-message" role="alert"><p>{problem(session.error)}</p><button className="button" onClick={() => void session.refetch()}>Retry</button></main> :
      !owner ? <Login expired={expired} onLogin={next => {
        setCsrf(next.csrfToken);
        setExpired(false);
        query.setQueryData(['session'], next);
        if (window.location.pathname === '/login') navigate('/drive', { replace: true });
      }} /> : <Workspace owner={owner} offline={!demoMode && !online} onLogout={async () => {
        await api.logout();
        setCsrf('');
        query.setQueryData(['session'], null);
        query.removeQueries({ predicate: entry => entry.queryKey[0] !== 'session' });
        navigate('/login', { replace: true });
      }} />}
  </TransferProvider>;
}

function NavItems({ items = mainNav, onClick }: { items?: typeof mainNav; onClick?: () => void }) {
  return <>{items.map(({ to, label, Icon }) => <NavLink key={to} to={to} className="nav-item" onClick={onClick}>
    <span className="nav-marker" aria-hidden="true" /><Icon size={20} aria-hidden="true" /><span>{label}</span>
  </NavLink>)}</>;
}

function MobileLink({ to, label, Icon }: { to: string; label: string; Icon: ComponentType<{ size: number }> }) {
  return <NavLink to={to} className="mobile-nav-item"><Icon size={20} /><span>{label}</span></NavLink>;
}

function Workspace({ owner, offline, onLogout }: { owner: Owner; offline: boolean; onLogout: () => Promise<void> }) {
  const [search, showSearch] = useState(false);
  const [more, showMore] = useState(false);
  const [about, showAbout] = useState(false);
  const [restoreQueue, setRestoreQueue] = useState<DriveNode[]>([]);
  const searchButton = useRef<HTMLButtonElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const location = useLocation();
  const previousPath = useRef(location.pathname);
  const { notify, outlet } = useToasts();
  const viewing = useFileViewing();
  const refresh = useRefresh();
  const props = { owner, offline, notify };
  const find = () => showSearch(true);
  const queueRestore = useCallback((items: DriveNode[]) => setRestoreQueue(current => [...current, ...items]), []);
  const recovering = restoreQueue[0];
  const driveActions = { onSearch: find, onPreview: viewing.open, onRestoreConflict: queueRestore };
  const apple = /Mac|iPhone|iPad/.test(navigator.platform);
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('[role="dialog"]')) {
        event.preventDefault();
        showSearch(true);
      }
    }
    function preventFileNavigation(event: DragEvent) {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    }
    window.addEventListener('keydown', keyboard);
    window.addEventListener('dragover', preventFileNavigation);
    window.addEventListener('drop', preventFileNavigation);
    return () => {
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('dragover', preventFileNavigation);
      window.removeEventListener('drop', preventFileNavigation);
    };
  }, []);
  useEffect(() => {
    if (previousPath.current !== location.pathname) {
      previousPath.current = location.pathname;
      workspace.current?.scrollTo(0, 0);
      workspace.current?.focus({ preventScroll: true });
    }
  }, [location.pathname]);

  return <div className="shell">
    <a className="skip-link" href="#workspace" onClick={event => { event.preventDefault(); workspace.current?.focus(); }}>Skip to workspace</a>
    <aside className="navigation">
      <Link to="/drive" className="sidebar-brand"><Brand /></Link>
      <button type="button" className="icon-button tablet-menu" aria-label="Open navigation" onClick={() => showMore(true)}><MenuIcon size={20} /></button>
      <nav aria-label="Workspace" className="sidebar-top"><NavItems /></nav>
      <div className="sidebar-bottom"><SidebarStorage /><nav aria-label="Workspace settings"><NavItems items={extraNav} /></nav></div>
    </aside>
    <main id="workspace" className="workspace" tabIndex={-1} ref={workspace}
      onScroll={event => event.currentTarget.toggleAttribute('data-scrolled', event.currentTarget.scrollTop > 112)}>
      <header className="utility-row">
        <Link to="/drive" className="mobile-brand"><Brand markOnly /></Link>
        <button ref={searchButton} type="button" className="search-launch" aria-label="Find a file" onClick={find}>
          <Search size={18} aria-hidden="true" /><span>Find a file</span><kbd aria-hidden="true" data-shortcut={apple ? '⌘ K' : 'Ctrl K'} />
        </button>
        <div className="utility-right">
          {demoMode && <button type="button" className="demo-label" onClick={() => showAbout(true)} title="About the demo workspace">Demo workspace</button>}
          <TransferButton />
          <Menu label="Account" trigger={<button className="icon-button account-button" aria-label="Account" title="Account"><UserRound size={19} /></button>}>
            <div className="menu-heading">{demoMode ? 'Demo workspace' : owner.email}</div>
            {demoMode ? <MenuItem onSelect={() => showAbout(true)}>About this demo</MenuItem> :
              <MenuItem onSelect={() => void onLogout().catch(error => notify({ text: problem(error), error: true }))}>Sign out</MenuItem>}
          </Menu>
        </div>
      </header>
      {offline && <div className="workspace-inner offline"><div className="banner warning" role="status"><CircleAlert size={18} />Offline. The last loaded files may be out of date. Changes are unavailable.</div></div>}
      <Routes>
        <Route path="/drive" element={<Drive {...props} {...driveActions} parent={owner.rootId} />} />
        <Route path="/drive/:folderId" element={<FolderRoute {...props} {...driveActions} />} />
        <Route path="/search" element={<Drive {...props} {...driveActions} parent={owner.rootId} search />} />
        <Route path="/trash" element={<Trash {...props} />} />
        <Route path="/storage" element={<SimpleLocation title="Storage"><StorageBody /></SimpleLocation>} />
        <Route path="/settings" element={<SimpleLocation title="Settings"><SettingsBody /></SimpleLocation>} />
        <Route path="*" element={<Navigate to="/drive" replace />} />
      </Routes>
    </main>
    <nav className="mobile-nav" aria-label="Workspace">
      <MobileLink {...mainNav[0]} />
      <NavLink to="/search" className="mobile-nav-item"><Search size={20} /><span>Search</span></NavLink>
      <MobileLink {...mainNav[1]} />
      <button type="button" className={`mobile-nav-item${extraNav.some(item => item.to === location.pathname) ? ' active' : ''}`} onClick={() => showMore(true)}>
        <MoreHorizontal size={20} /><span>More</span></button>
    </nav>
    <TransferDrawer />
    {outlet}
    {search && <SearchDialog onClose={() => { showSearch(false); window.requestAnimationFrame(() => searchButton.current?.focus()); }}
      onPreview={item => { showSearch(false); viewing.open(item, searchButton.current); }} />}
    {viewing.id && <FileViewer key={viewing.id} id={viewing.id} onClose={viewing.close} onError={text => notify({ text, error: true })} />}
    {recovering && !viewing.id && <OperationDialog key={recovering.id} operation={{ kind: 'restore', item: recovering }}
      root={owner.rootId} offline={offline} onClose={() => setRestoreQueue(queue => queue.slice(1))}
      onDownload={() => {}} onSubmit={async values => {
        try {
          await api.restore(recovering.id, values);
          notify({ text: 'Item restored.' });
          refresh();
        } catch (error) { return problem(error); }
      }} />}
    {more && <Modal title="Workspace" className="navigation-dialog" onClose={() => showMore(false)}>
      <nav aria-label="Workspace destinations">
        <div className="tablet-drawer-links"><NavItems onClick={() => showMore(false)} /></div>
        <NavItems items={extraNav} onClick={() => showMore(false)} />
      </nav>
      {demoMode && <p className="muted">Demo workspace</p>}
    </Modal>}
    {about && <Modal title="Demo workspace" description="Try The Index with sample files." onClose={() => showAbout(false)}>
      <p>Open the PDF, text, or image samples to try file previews. Some archive entries show sample metadata only. Imported files stay in this tab. Workspace changes reset on reload; appearance preferences are saved on this device.</p>
    </Modal>}
  </div>;
}

function FolderRoute(props: WorkspaceProps & DriveActions) {
  const { folderId } = useParams();
  return <Drive {...props} parent={folderId!} />;
}

function SimpleLocation({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · Aether Drive`; }, [title]);
  return <div className="workspace-inner"><DirectoryStrip title={title} /><LocationHeading title={title} />{children}</div>;
}

export function App() {
  return <QueryClientProvider client={client}><PreferencesProvider><BrowserRouter><Session /></BrowserRouter></PreferencesProvider></QueryClientProvider>;
}
