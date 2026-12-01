import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Camera, ContactRound, Eye, EyeOff, Image, Layers, LayoutDashboard, Link2, LogOut, Mail, PanelsTopLeft, Shirt, SquarePen } from 'lucide-react';
import { Kicker, Picture, Wordmark } from '../components/editorial';
import { api, ApiError, json, usePortfolio } from '../content/portfolio';
import type { AdminUser, Portfolio } from '../content/model';
import { BrandEditor, ContentManager } from '../admin/Cms';
import { InquiriesPage, MediaPage, OverviewPage } from '../admin/Operations';
import { AdminError, AdminLoading, errorMessage, Notice, StudioContext } from '../admin/ui';
import '../admin/admin.css';

const navigation = [
  { label: 'Workspace', links: [{ to: '', name: 'Overview', Icon: LayoutDashboard }, { to: 'inquiries', name: 'Inquiries', Icon: Mail }] },
  { label: 'Portfolio', links: [{ to: 'collections', name: 'Collections', Icon: Layers }, { to: 'designs', name: 'Designs', Icon: Shirt }, { to: 'gallery', name: 'Gallery', Icon: Camera }, { to: 'banners', name: 'Homepage Banners', Icon: PanelsTopLeft }, { to: 'media', name: 'Media Library', Icon: Image }] },
  { label: 'Studio Settings', links: [{ to: 'brand', name: 'Brand Story', Icon: SquarePen }, { to: 'social', name: 'Social Links', Icon: Link2 }, { to: 'contact', name: 'Contact Information', Icon: ContactRound }] },
];

function Login({ onLogin }: { onLogin: (user: AdminUser) => void }) {
  const { data: { brand, banners } } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const { user } = await api<{ user: AdminUser }>('/admin/login', json('POST', { email: form.get('email'), password: form.get('password') }));
      onLogin(user);
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <main className="admin-login">
    <div className="admin-login-image"><Picture src={banners[0]?.image || brand.storyImage} alt="" eager sizes="55vw" /><div><Wordmark /><p>{brand.label}</p></div></div>
    <div className="admin-login-pane">
      <Link to="/" className="admin-view-site">View portfolio <ArrowUpRight size={15} /></Link>
      <div className="admin-login-content"><Kicker ruled>Private Workspace</Kicker><h1>Studio Console</h1><p>Sign in to manage the {brand.name} portfolio.</p>
        <form className="studio-form" onSubmit={(event) => void signIn(event)}>
          <label>Email address<input name="email" type="email" autoComplete="username" placeholder="studio@example.com" maxLength={254} required /></label>
          <label>Password<span className="password-field"><input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" maxLength={200} required /><button type="button" className="admin-icon" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
          <AdminError message={error} />
          <button type="submit" className="admin-button" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}<ArrowRight size={16} /></button>
        </form>
        <p className="login-note">Access is issued by the studio administrator.</p>
      </div>
    </div>
  </main>;
}

function Dashboard({ user, onExit }: { user: AdminUser; onExit: () => void }) {
  const { setData } = usePortfolio();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const request = useCallback(async <T,>(endpoint: string, options?: RequestInit): Promise<T> => {
    try { return await api<T>(endpoint, options); }
    catch (error) { if (error instanceof ApiError && error.status === 401) onExit(); throw error; }
  }, [onExit]);
  const refresh = useCallback(async () => setData(await request<Portfolio>('/admin/content')), [request, setData]);
  const load = useCallback(async () => {
    setError('');
    try { await refresh(); setReady(true); }
    catch (error) { setError(errorMessage(error)); }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 4000); return () => window.clearTimeout(timer); }, [notice]);
  async function signOut() {
    setSigningOut(true); setError('');
    try { await api('/admin/logout', json('POST', {})); onExit(); }
    catch (error) { setError(errorMessage(error)); setSigningOut(false); }
  }

  return <StudioContext.Provider value={{ user, request, refresh, announce: setNotice }}>
    <div className="admin-shell">
      <aside className="admin-sidebar"><div className="admin-sidebar-brand"><Wordmark /><p className="kicker">Studio Console</p></div>
        <nav className="admin-sidebar-nav" aria-label="Admin navigation">{navigation.map(({ label, links }) => <div key={label} className="admin-nav-group"><p>{label}</p>{links.map(({ to, name, Icon }) => <NavLink key={to} to={to ? `/admin/${to}` : '/admin'} end={!to}><Icon size={16} strokeWidth={1.6} />{name}</NavLink>)}</div>)}</nav>
        <div className="admin-sidebar-foot"><a href="/" target="_blank" rel="noreferrer">View portfolio <ArrowUpRight size={15} /></a><button type="button" onClick={() => void signOut()} disabled={signingOut}><LogOut size={15} />{signingOut ? 'Signing out...' : 'Sign out'}</button></div>
      </aside>
      <div className="admin-workspace"><div className="admin-topline"><span>Portfolio Management</span><div><span className="admin-address">{user.email}</span><span className="admin-role">Administrator</span></div></div>
        <main className="admin-body">
          <AdminError message={error} />
          {notice && <Notice>{notice}</Notice>}
          {!ready ? error ? <button type="button" className="admin-button secondary" onClick={() => void load()}>Try again</button> : <AdminLoading /> : <Routes>
            <Route index element={<OverviewPage />} />
            <Route path="collections" element={<ContentManager key="collections" kind="collections" />} />
            <Route path="designs" element={<ContentManager key="designs" kind="designs" />} />
            <Route path="gallery" element={<ContentManager key="gallery" kind="gallery" />} />
            <Route path="banners" element={<ContentManager key="banners" kind="banners" />} />
            <Route path="media" element={<MediaPage />} />
            <Route path="brand" element={<BrandEditor key="brand" section="brand" />} />
            <Route path="social" element={<BrandEditor key="social" section="social" />} />
            <Route path="contact" element={<BrandEditor key="contact" section="contact" />} />
            <Route path="inquiries" element={<InquiriesPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>}
        </main>
      </div>
    </div>
  </StudioContext.Provider>;
}

export default function Admin() {
  const { data: { brand } } = usePortfolio();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const onExit = useCallback(() => setUser(null), []);
  const loadSession = useCallback(async (signal?: AbortSignal) => {
    setError(''); setLoading(true);
    try { setUser((await api<{ user: AdminUser | null }>('/admin/session', { signal })).user); }
    catch (error) { if (!signal?.aborted) setError(errorMessage(error)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSession(controller.signal);
    return () => controller.abort();
  }, [loadSession]);
  useEffect(() => {
    document.title = `Studio Console | ${brand.name} Studio`;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]') || document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex, nofollow';
    if (!meta.parentElement) document.head.appendChild(meta);
  }, [brand.name]);

  if (loading) return <main className="admin-state"><Wordmark /><AdminLoading label="Checking studio access..." /></main>;
  if (error) return <main className="admin-state"><Wordmark /><h1>Studio Console</h1><AdminError message={error} /><button className="admin-button secondary" type="button" onClick={() => void loadSession()}>Try again</button><Link to="/">Return to portfolio</Link></main>;
  return user ? <Dashboard user={user} onExit={onExit} /> : <Login onLogin={setUser} />;
}