import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Camera, Check, Copy, ImagePlus, Layers, Mail, Pencil, Shirt, Trash2 } from 'lucide-react';
import { Picture } from '../components/editorial';
import type { Inquiry, Media, Overview } from '../content/model';
import { json } from '../content/portfolio';
import { AdminEmpty, AdminError, AdminHeading, AdminLoading, Confirmation, errorMessage, Field, inputAccept, StudioDialog, upload, useResource, useStudio } from './ui';

const date = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
const day = (value: string) => new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`));

export function OverviewPage() {
  const { data, loading, error, reload } = useResource<Overview>('/admin/overview');
  const maximum = Math.max(1, ...(data?.views.map((entry) => entry.views) || []));
  return <>
    <AdminHeading title="Overview" description="A snapshot of your public portfolio and studio inbox." />
    {loading ? <AdminLoading /> : error ? <><AdminError message={error} /><button type="button" className="admin-button secondary" onClick={() => void reload()}>Try again</button></> : data && <>
      <div className="admin-stats">
        {[
          { label: 'Collections', Icon: Layers, value: data.collections, to: 'collections' },
          { label: 'Showcased designs', Icon: Shirt, value: data.designs, to: 'designs' },
          { label: 'Gallery photos', Icon: Camera, value: data.gallery, to: 'gallery' },
          { label: 'Unread inquiries', Icon: Mail, value: data.unread, to: 'inquiries' },
        ].map(({ label, Icon, value, to }) => <Link to={`/admin/${to}`} className="admin-stat" key={to}><span><Icon size={17} strokeWidth={1.65} />{label}</span><div><strong>{value}</strong><ArrowUpRight size={16} strokeWidth={1.6} /></div></Link>)}
      </div>
      <div className="admin-overview-layout">
        <section className="admin-panel"><div className="panel-heading"><h2>Portfolio views</h2><p>Approximate page views over the last seven days (UTC).</p></div><div className="analytics-graph" aria-label="Daily portfolio page views">{data.views.map((item) => <div key={item.day} className="analytics-day" aria-label={`${item.day}: ${item.views} views`}><div><span>{item.views}</span><i style={{ height: `${Math.max(2, 100 * item.views / maximum)}%` }} /></div><p>{day(item.day)}</p></div>)}</div></section>
        <section className="admin-panel"><div className="panel-heading"><h2>Studio activity</h2><p>Manage new work and keep the portfolio up to date.</p></div><div className="admin-shortcuts"><Link to="/admin/banners">Update the homepage <ArrowUpRight size={15} /></Link><Link to="/admin/media">Upload photography <ArrowUpRight size={15} /></Link><Link to="/admin/inquiries">Open inbox <span>{data.inquiries}</span><ArrowUpRight size={15} /></Link></div></section>
      </div>
    </>}
  </>;
}

function RenameImage({ media, close, save }: { media: Media; close: () => void; save: (name: string) => Promise<void> }) {
  const [name, setName] = useState(media.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await save(name); close(); }
    catch (error) { setError(errorMessage(error)); setBusy(false); }
  }
  return <StudioDialog title="Rename image" subtitle="The image link and its uses on the site will not change." close={close} busy={busy} compact>
    <form className="admin-form" onSubmit={(event) => void submit(event)}><Field label="Image name"><input value={name} onChange={(event) => setName(event.target.value)} maxLength={140} required /></Field><AdminError message={error} /><div className="dialog-actions"><button type="button" className="admin-button secondary" onClick={close} disabled={busy}>Cancel</button><button type="submit" className="admin-button" disabled={busy}>{busy ? 'Saving...' : 'Save name'}</button></div></form>
  </StudioDialog>;
}

export function MediaPage() {
  const { request, announce } = useStudio();
  const { data, loading, error, reload, setData } = useResource<Media[]>('/admin/media');
  const [pending, setPending] = useState('');
  const [localError, setLocalError] = useState('');
  const [remove, setRemove] = useState<Media | null>(null);
  const [rename, setRename] = useState<Media | null>(null);

  async function add(files: File[]) {
    setLocalError('');
    const errors: string[] = [];
    let success = 0;
    for (const [index, file] of files.entries()) {
      setPending(`Uploading ${index + 1} of ${files.length}...`);
      try { await upload(request, file); success++; }
      catch (error) { errors.push(errorMessage(error)); }
    }
    setPending('');
    setLocalError(errors.join(' '));
    if (success) { await reload(); announce(`${success} ${success === 1 ? 'image' : 'images'} uploaded.`); }
  }

  async function copy(item: Media) {
    setLocalError('');
    try { await navigator.clipboard.writeText(new URL(item.url, window.location.origin).href); announce('Image link copied.'); }
    catch { setLocalError('Could not copy the link. Open the image and use the address bar.'); }
  }

  return <>
    <AdminHeading title="Media Library" description="Upload photographs once and reuse them across studio content."><label className="admin-button upload-button" aria-disabled={Boolean(pending)}><ImagePlus size={16} />{pending || 'Upload images'}<input type="file" aria-label="Upload images" multiple accept={inputAccept} disabled={Boolean(pending)} onChange={(event) => { const files = [...(event.target.files || [])]; if (files.length) void add(files); event.target.value = ''; }} /></label></AdminHeading>
    <p className="admin-info">JPEG, PNG, and WebP up to 12 MB. Uploads are resized and converted to WebP. The bundled demo images are separate from your uploads.</p>
    <AdminError message={error || localError} />
    {error && <button type="button" className="admin-button secondary" onClick={() => void reload()}>Try again</button>}
    {loading ? <AdminLoading label="Loading your media library..." /> : data?.length ? <div className="admin-media-grid">{data.map((item) => <article key={item.id} className="admin-media-item"><a className="admin-media-photo" href={item.url} target="_blank" rel="noreferrer" aria-label={`Open ${item.name}`}><Picture src={item.url} alt={item.name} sizes="240px" /></a><div className="admin-media-caption"><div><h2 title={item.name}>{item.name}</h2><p>{item.width} &times; {item.height} &middot; {Math.max(1, Math.round(item.bytes / 1024))} KB</p></div><div className="table-actions"><button type="button" className="admin-icon" onClick={() => setRename(item)} aria-label={`Rename ${item.name}`} title="Rename image"><Pencil size={15} /></button><button type="button" className="admin-icon" onClick={() => void copy(item)} aria-label={`Copy link to ${item.name}`} title="Copy image URL"><Copy size={15} /></button><button type="button" className="admin-icon admin-remove" onClick={() => setRemove(item)} aria-label={`Delete ${item.name}`} title="Delete image"><Trash2 size={15} /></button></div></div></article>)}</div> : !error && <AdminEmpty title="No uploads yet">Use Upload images to add photographs to the library.</AdminEmpty>}
    {rename && <RenameImage media={rename} close={() => setRename(null)} save={async (name) => { const updated = await request<Media>(`/admin/media/${rename.id}`, json('PATCH', { name })); setData((items) => items?.map((item) => item.id === updated.id ? updated : item) || []); announce('Image renamed.'); }} />}
    {remove && <Confirmation title="Delete image?" description={`${remove.name} will be removed if it is not used in any portfolio content.`} close={() => setRemove(null)} confirm={async () => { await request(`/admin/media/${remove.id}`, { method: 'DELETE' }); await reload(); announce('Image deleted.'); }} />}
  </>;
}

export function InquiriesPage() {
  const { request, announce } = useStudio();
  const [offset, setOffset] = useState(0);
  const { data, error, loading, reload, setData } = useResource<{ items: Inquiry[]; total: number }>(`/admin/inquiries?offset=${offset}`);
  const [active, setActive] = useState<Inquiry | null>(null);
  const [remove, setRemove] = useState<Inquiry | null>(null);
  const [localError, setLocalError] = useState('');
  const [busy, setBusy] = useState(false);

  async function mark(item: Inquiry, read: boolean) {
    setBusy(true); setLocalError('');
    try {
      const updated = await request<Inquiry>(`/admin/inquiries/${item.id}`, json('PATCH', { read }));
      setActive(updated);
      setData((previous) => previous ? { ...previous, items: previous.items.map((entry) => entry.id === updated.id ? updated : entry) } : null);
    } catch (error) { setLocalError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <>
    <AdminHeading title="Inquiries" description="Read and organize messages submitted through the public contact form." />
    <AdminError message={error} />
    {error && <button type="button" className="admin-button secondary" onClick={() => void reload()}>Try again</button>}
    {loading ? <AdminLoading label="Loading messages..." /> : data?.items.length ? <div className="admin-table-scroll"><table className="admin-table inquiry-table"><thead><tr><th scope="col">Sender</th><th scope="col">Message</th><th scope="col">Received</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{data.items.map((item) => <tr key={item.id} className={item.read ? '' : 'inquiry-unread'}><th scope="row"><button type="button" className="inquiry-sender" onClick={() => { setLocalError(''); setActive(item); }}><span className="unread-dot" aria-label={item.read ? 'Read' : 'Unread'} />{item.name}</button><small>{item.email}</small></th><td className="inquiry-preview">{item.design && <strong>{item.design}: </strong>}{item.message.slice(0, 85)}{item.message.length > 85 ? '...' : ''}</td><td>{date(item.receivedAt)}</td><td><div className="table-actions"><button type="button" className="admin-icon" onClick={() => { setLocalError(''); setActive(item); }} aria-label={`Open message from ${item.name}`}><ArrowUpRight size={16} /></button><button type="button" className="admin-icon admin-remove" onClick={() => setRemove(item)} aria-label={`Delete message from ${item.name}`}><Trash2 size={16} /></button></div></td></tr>)}</tbody>
    </table></div> : !error && <AdminEmpty title="No messages yet">Inquiries submitted through the contact form will appear here.</AdminEmpty>}
    {data && (data.total > 25 || offset > 0) && <div className="admin-pagination"><button type="button" className="admin-button secondary" disabled={offset === 0 || loading} onClick={() => setOffset(offset - 25)}><ArrowLeft size={15} /> Previous</button><span>{offset + 1}&ndash;{Math.min(offset + 25, data.total)} of {data.total}</span><button type="button" className="admin-button secondary" disabled={offset + 25 >= data.total || loading} onClick={() => setOffset(offset + 25)}>Next <ArrowRight size={15} /></button></div>}
    {active && <StudioDialog title={`Message from ${active.name}`} subtitle={`${active.email} / ${date(active.receivedAt)}`} close={() => setActive(null)} busy={busy}><div className="admin-form"><p className="kicker">{active.design ? `Design: ${active.design}` : 'General inquiry'}</p><p className="inquiry-message">{active.message}</p><AdminError message={localError} /><div className="dialog-actions"><button type="button" className="admin-button secondary" disabled={busy} onClick={() => void mark(active, !active.read)}><Check size={16} />{active.read ? 'Mark unread' : 'Mark read'}</button><a href={`mailto:${active.email}?subject=${encodeURIComponent('Re: Your studio inquiry')}`} className="admin-button"><Mail size={16} /> Reply by email</a></div></div></StudioDialog>}
    {remove && <Confirmation title="Delete inquiry?" description={`The message from ${remove.name} will be permanently removed.`} close={() => setRemove(null)} confirm={async () => { await request(`/admin/inquiries/${remove.id}`, { method: 'DELETE' }); if (offset && data?.items.length === 1) setOffset(offset - 25); else await reload(); announce('Inquiry deleted.'); }} />}
  </>;
}