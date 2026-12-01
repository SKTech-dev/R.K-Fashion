import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, CircleAlert, ImagePlus, LoaderCircle, X } from 'lucide-react';
import type { AdminUser, Media } from '../content/model';
import { Picture } from '../components/editorial';

export type Request = <T>(path: string, options?: RequestInit) => Promise<T>;
export const StudioContext = createContext<{ user: AdminUser; request: Request; refresh: () => Promise<void>; announce: (message: string) => void } | null>(null);

export function useStudio() {
  const studio = useContext(StudioContext);
  if (!studio) throw new Error('StudioContext is missing.');
  return studio;
}

export function useResource<T>(endpoint: string) {
  const { request } = useStudio();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const controller = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    controller.current?.abort();
    const pending = new AbortController();
    controller.current = pending;
    setLoading(true);
    setError('');
    try { setData(await request<T>(endpoint, { signal: pending.signal })); }
    catch (error) { if (!pending.signal.aborted) setError(errorMessage(error)); }
    finally { if (!pending.signal.aborted) setLoading(false); }
  }, [endpoint, request]);

  useEffect(() => { void reload(); return () => controller.current?.abort(); }, [reload]);
  return { data, setData, error, loading, reload };
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function AdminHeading({ label = 'Studio Console', title, description, children }: { label?: string; title: string; description: string; children?: ReactNode }) {
  return <div className="admin-heading"><div><p className="kicker">{label}</p><h1>{title}</h1><p className="admin-description">{description}</p></div>{children}</div>;
}

export function AdminError({ message }: { message: string }) {
  return message ? <p className="admin-error" role="alert"><CircleAlert size={17} />{message}</p> : null;
}

export function AdminLoading({ label = 'Loading studio records...' }: { label?: string }) {
  return <p className="admin-loading" role="status"><LoaderCircle className="spinner" size={18} />{label}</p>;
}

export function AdminEmpty({ title, children }: { title: string; children: ReactNode }) {
  return <div className="admin-empty"><h2>{title}</h2><p>{children}</p></div>;
}

export function StudioDialog({ title, subtitle, close, children, busy = false, compact = false }: { title: string; subtitle?: string; close: () => void; children: ReactNode; busy?: boolean; compact?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    const oldFocus = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { element?.close(); document.body.style.overflow = oldOverflow; oldFocus?.focus(); };
  }, []);
  return <dialog ref={ref} aria-label={title} className={`admin-dialog${compact ? ' admin-dialog-compact' : ''}`} onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}>
    <div className="dialog-header"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button type="button" className="admin-icon" onClick={close} disabled={busy} aria-label="Close dialog"><X size={19} /></button></div>
    {children}
  </dialog>;
}

export function Confirmation({ title, description, close, confirm }: { title: string; description: string; close: () => void; confirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function handle(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try { await confirm(); close(); }
    catch (error) { setError(errorMessage(error)); setBusy(false); }
  }
  return <StudioDialog title={title} close={close} busy={busy} compact><form className="admin-form" onSubmit={(event) => void handle(event)}><p className="admin-description">{description}</p><AdminError message={error} /><div className="dialog-actions"><button type="button" className="admin-button secondary" disabled={busy} onClick={close}>Cancel</button><button type="submit" className="admin-button danger" disabled={busy}>{busy ? 'Deleting...' : 'Delete permanently'}</button></div></form></StudioDialog>;
}

export function Field({ label, children, wide = false, note }: { label: string; children: ReactNode; wide?: boolean; note?: string }) {
  return <label className={`admin-field${wide ? ' admin-field-wide' : ''}`}><span>{label}</span>{children}{note && <small>{note}</small>}</label>;
}

const fileTypes = ['image/jpeg', 'image/png', 'image/webp'];
export const inputAccept = fileTypes.join(',');
export async function upload(request: Request, file: File) {
  if (file.size > 12 * 1024 * 1024) throw new Error(`${file.name} is larger than 12 MB.`);
  if (!fileTypes.includes(file.type)) throw new Error(`${file.name} is not a JPEG, PNG, or WebP image.`);
  return request<Media>('/admin/media', { method: 'POST', headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) }, body: file });
}

export function MediaPicker({ choose }: { choose: (media: Media) => void }) {
  const { data, error, loading, reload } = useResource<Media[]>('/admin/media');
  if (loading) return <AdminLoading label="Loading images..." />;
  if (error) return <><AdminError message={error} /><button type="button" className="admin-button secondary" onClick={() => void reload()}>Try again</button></>;
  if (!data?.length) return <p className="admin-description">Upload a photograph to start your media library.</p>;
  return <div className="asset-picker">{data.map((item) => <button type="button" key={item.id} onClick={() => choose(item)} title={item.name}><Picture src={item.url} alt={item.name} sizes="85px" /><span>{item.name}</span></button>)}</div>;
}

export function ImageField({ label, url, alt, onUrl, onAlt, busy, setBusy }: { label: string; url: string; alt: string; onUrl: (url: string) => void; onAlt: (alt: string) => void; busy: boolean; setBusy: (busy: boolean) => void }) {
  const { request } = useStudio();
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState('');
  async function uploadFile(file: File) {
    setError('');
    setBusy(true);
    try { const item = await upload(request, file); onUrl(item.url); if (!alt) onAlt(item.name.replace(/\.[^.]+$/, '')); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <fieldset className="admin-image-field"><legend>{label}</legend>
    <div className="admin-image-row"><div className="admin-image-thumb"><Picture src={url} alt={alt || 'Image preview'} sizes="96px" /></div>
      <div><div className="admin-image-buttons"><label className="admin-button secondary upload-button"><ImagePlus size={16} />{busy ? 'Uploading...' : 'Upload image'}<input type="file" accept={inputAccept} disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadFile(file); event.target.value = ''; }} /></label><button type="button" className="admin-button secondary" onClick={() => setPicker(!picker)} aria-expanded={picker}>{picker ? 'Hide library' : 'Choose from library'}</button></div>
        <Field label="Image URL" note="Use a studio upload, built-in image path, or HTTPS URL."><input value={url} onChange={(event) => onUrl(event.target.value)} placeholder="https://..." maxLength={2048} required /></Field>
      </div></div>
    {picker && <MediaPicker choose={(media) => { onUrl(media.url); if (!alt) onAlt(media.name.replace(/\.[^.]+$/, '')); setPicker(false); }} />}
    <Field label="Image description (alt text)"><input value={alt} onChange={(event) => onAlt(event.target.value)} placeholder="Describe the image for readers who cannot see it" maxLength={180} required /></Field>
    <AdminError message={error} />
  </fieldset>;
}

export function Notice({ children }: { children: ReactNode }) {
  return <p role="status" className="admin-notice"><Check size={16} />{children}</p>;
}