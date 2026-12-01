import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpRight, ImagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Picture } from '../components/editorial';
import { json, usePortfolio } from '../content/portfolio';
import type { Banner, Brand, Collection, ContentKind, Design, GalleryEntry, ImageEntry } from '../content/model';
import { AdminEmpty, AdminError, AdminHeading, Confirmation, errorMessage, Field, ImageField, inputAccept, MediaPicker, StudioDialog, upload, useStudio } from './ui';

type Entry = Banner | Collection | Design | GalleryEntry;
type Draft = {
  name: string; eyebrow: string; headline: string; description: string; season: string; category: string; image: string; alt: string;
  collectionId: string; material: string; colors: string; sizes: string; images: ImageEntry[]; featured: boolean; newArrival: boolean; position: number;
};

const sections = {
  collections: { title: 'Collections', singular: 'collection', description: 'Organize the seasonal editions that appear in the public archive.' },
  designs: { title: 'Designs', singular: 'design', description: 'Publish individual designs with photography, materials, colors, and sizing.' },
  gallery: { title: 'Gallery', singular: 'photograph', description: 'Manage campaign, lifestyle, and behind-the-scenes photography.' },
  banners: { title: 'Homepage Banners', singular: 'banner', description: 'Set the order and copy of the full-width campaigns on the homepage.' },
};

function titleOf(item: Entry) { return 'headline' in item ? item.headline : item.name; }
function imageOf(item: Entry) { return 'images' in item ? item.images[0] : { url: item.image, alt: item.alt }; }
function splitList(value: string) { return value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean); }

function getDraft(item: Entry | null, position: number): Draft {
  return {
    name: '', eyebrow: '', headline: '', description: '', season: '', category: '', image: '', alt: '', collectionId: '', material: '',
    images: [], featured: false, newArrival: false, position, ...item,
    colors: item && 'colors' in item ? item.colors.join(', ') : '', sizes: item && 'sizes' in item ? item.sizes.join(', ') : '',
  };
}

function serialize(kind: ContentKind, draft: Draft) {
  const { position, name, eyebrow, headline, description, season, category, image, alt, collectionId, material, colors, sizes, images, featured, newArrival } = draft;
  switch (kind) {
    case 'banners': return { position, eyebrow, headline, description, image, alt };
    case 'collections': return { position, name, season, category, description, image, alt, featured };
    case 'gallery': return { position, name, category, image, alt };
    case 'designs': return { position, name, collectionId, description, material, colors: splitList(colors), sizes: splitList(sizes), images, featured, newArrival };
  }
}

function DesignImages({ images, change, uploading, setUploading }: { images: ImageEntry[]; change: (items: ImageEntry[]) => void; uploading: boolean; setUploading: (busy: boolean) => void }) {
  const { request } = useStudio();
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState('');
  const full = images.length >= 12;
  const add = (item: ImageEntry) => { if (!full) change([...images, item]); };
  function move(index: number, offset: number) {
    const ordered = [...images];
    [ordered[index + offset], ordered[index]] = [ordered[index], ordered[index + offset]];
    change(ordered);
  }
  async function uploadFiles(files: File[]) {
    setUploading(true); setError('');
    const result: ImageEntry[] = [];
    const problems: string[] = [];
    if (files.length + images.length > 12) problems.push('Only the first 12 photographs can be attached.');
    for (const file of files.slice(0, 12 - images.length)) {
      try { const record = await upload(request, file); result.push({ url: record.url, alt: record.name.replace(/\.[^.]+$/, '') }); }
      catch (error) { problems.push(errorMessage(error)); }
    }
    change([...images, ...result]);
    setError(problems.join(' '));
    setUploading(false);
  }
  return <fieldset className="admin-image-field"><legend>Design photography</legend>
    <p className="admin-description">Add 1 to 12 images. The first image is the cover.</p>
    {images.map((item, index) => <div className="design-image-row" key={index}>
      <div className="admin-image-thumb"><Picture src={item.url} alt={item.alt || 'Image preview'} sizes="82px" /></div>
      <div className="design-image-fields"><Field label={`Image ${index + 1} URL`}><input value={item.url} onChange={(event) => change(images.map((image, i) => i === index ? { ...image, url: event.target.value } : image))} disabled={uploading} maxLength={2048} required /></Field><Field label={`Image ${index + 1} alt text`}><input value={item.alt} onChange={(event) => change(images.map((image, i) => i === index ? { ...image, alt: event.target.value } : image))} disabled={uploading} maxLength={180} required /></Field></div>
      <div className="design-image-order"><button type="button" className="admin-icon" aria-label={`Move image ${index + 1} earlier`} disabled={uploading || index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></button><button type="button" className="admin-icon" aria-label={`Move image ${index + 1} later`} disabled={uploading || index === images.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button><button type="button" className="admin-icon admin-remove" aria-label={`Remove image ${index + 1}`} disabled={uploading} onClick={() => change(images.filter((_, i) => i !== index))}><Trash2 size={15} /></button></div>
    </div>)}
    <div className="admin-image-buttons">
      <label className="admin-button secondary upload-button" aria-disabled={full || uploading}><ImagePlus size={16} />{uploading ? 'Uploading...' : 'Upload images'}<input type="file" multiple accept={inputAccept} disabled={full || uploading} onChange={(event) => { const files = [...(event.target.files || [])]; if (files.length) void uploadFiles(files); event.target.value = ''; }} /></label>
      <button type="button" className="admin-button secondary" disabled={full || uploading} onClick={() => setPicker(!picker)} aria-expanded={picker}>{picker ? 'Hide library' : 'Choose from library'}</button>
      <button type="button" className="admin-button secondary" disabled={full || uploading} onClick={() => add({ url: '', alt: '' })}>Add image URL</button>
    </div>
    {picker && <MediaPicker choose={(item) => { if (!uploading) add({ url: item.url, alt: item.name.replace(/\.[^.]+$/, '') }); setPicker(false); }} />}
    <AdminError message={error} />
  </fieldset>;
}

function EntryEditor({ kind, item, position, close }: { kind: ContentKind; item: Entry | null; position: number; close: () => void }) {
  const { request, refresh, announce } = useStudio();
  const { data: { collections } } = usePortfolio();
  const [draft, setDraft] = useState(() => getDraft(item, position));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const { singular } = sections[kind];
  function change<K extends keyof Draft>(key: K, value: Draft[K]) { setDraft((previous) => ({ ...previous, [key]: value })); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || uploading) return;
    setSaving(true); setError('');
    try {
      await request<Entry>(`/admin/content/${kind}${item ? `/${item.id}` : ''}`, json(item ? 'PUT' : 'POST', serialize(kind, draft)));
      await refresh();
      announce(`${kind === 'gallery' ? 'Photograph' : singular[0].toUpperCase() + singular.slice(1)} ${item ? 'updated' : 'published'}.`);
      close();
    } catch (error) { setError(errorMessage(error)); setSaving(false); }
  }
  return <StudioDialog title={`${item ? 'Edit' : 'New'} ${singular}`} subtitle="Changes appear on the public site as soon as they are saved." busy={saving || uploading} close={close}>
    <form className="admin-form" onSubmit={(event) => void save(event)}>
      <div className="admin-form-grid">
        {kind === 'banners' ? <><Field label="Campaign label"><input value={draft.eyebrow} onChange={(event) => change('eyebrow', event.target.value)} maxLength={80} required /></Field><Field label="Headline"><input value={draft.headline} onChange={(event) => change('headline', event.target.value)} maxLength={80} required /></Field></> : <Field label="Name" wide><input value={draft.name} onChange={(event) => change('name', event.target.value)} maxLength={100} required /></Field>}
        {kind === 'collections' && <Field label="Season"><input value={draft.season} onChange={(event) => change('season', event.target.value)} placeholder="Autumn / Winter 2025" maxLength={70} required /></Field>}
        {(kind === 'collections' || kind === 'gallery') && <Field label="Category"><input value={draft.category} list={`category-${kind}`} onChange={(event) => change('category', event.target.value)} maxLength={55} required /><datalist id={`category-${kind}`}>{(kind === 'collections' ? ['Tailoring', 'Essentials', 'Outerwear', 'Evening'] : ['Campaign', 'Lifestyle', 'Behind the Scenes']).map((category) => <option key={category} value={category} />)}</datalist></Field>}
        {kind === 'designs' && <><Field label="Collection"><select value={draft.collectionId} onChange={(event) => change('collectionId', event.target.value)} required><option value="">Choose a collection</option>{collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select></Field><Field label="Material"><input value={draft.material} onChange={(event) => change('material', event.target.value)} maxLength={130} placeholder="Washed European linen" /></Field><Field label="Colorways" note="Separate colors with commas."><input value={draft.colors} onChange={(event) => change('colors', event.target.value)} placeholder="Black, Charcoal" /></Field><Field label="Sizes" note="Separate sizes with commas."><input value={draft.sizes} onChange={(event) => change('sizes', event.target.value)} placeholder="XS, S, M, L" /></Field></>}
        {kind !== 'gallery' && <Field label={kind === 'banners' ? 'Supporting line' : 'Description'} wide><textarea value={draft.description} rows={kind === 'banners' ? 2 : 4} onChange={(event) => change('description', event.target.value)} maxLength={kind === 'banners' ? 220 : 2000} required /></Field>}
        <Field label="Display order" note="Lower numbers appear first."><input type="number" value={draft.position.toString()} onChange={(event) => change('position', Number(event.target.value))} min={0} max={10000} step={1} required /></Field>
        {(kind === 'collections' || kind === 'designs') && <div className="admin-flags"><label><input type="checkbox" checked={draft.featured} onChange={(event) => change('featured', event.target.checked)} />Featured on the homepage</label>{kind === 'designs' && <label><input type="checkbox" checked={draft.newArrival} onChange={(event) => change('newArrival', event.target.checked)} />New arrival</label>}</div>}
      </div>
      {kind === 'designs' ? <DesignImages images={draft.images} change={(images) => change('images', images)} uploading={uploading} setUploading={setUploading} /> : <ImageField label={kind === 'banners' ? 'Campaign image' : 'Cover image'} url={draft.image} alt={draft.alt} onUrl={(url) => change('image', url)} onAlt={(alt) => change('alt', alt)} busy={uploading} setBusy={setUploading} />}
      <AdminError message={error} />
      <div className="dialog-actions"><button className="admin-button secondary" type="button" onClick={close} disabled={saving || uploading}>Cancel</button><button className="admin-button" type="submit" disabled={saving || uploading}>{saving ? 'Saving...' : item ? 'Save changes' : `Publish ${singular}`}</button></div>
    </form>
  </StudioDialog>;
}

export function ContentManager({ kind }: { kind: ContentKind }) {
  const { data } = usePortfolio();
  const { request, refresh, announce } = useStudio();
  const [filter, setFilter] = useState('');
  const [edit, setEdit] = useState<{ item: Entry | null } | null>(null);
  const [remove, setRemove] = useState<Entry | null>(null);
  const entries: Entry[] = data[kind];
  const section = sections[kind];
  const shown = entries.filter((item) => `${titleOf(item)} ${'category' in item ? item.category : ''}`.toLowerCase().includes(filter.trim().toLowerCase()));
  function details(item: Entry) {
    if ('headline' in item) return item.eyebrow;
    if ('collectionId' in item) return data.collections.find((collection) => collection.id === item.collectionId)?.name || 'Unassigned';
    return 'season' in item ? `${item.category} / ${item.season}` : item.category;
  }

  return <>
    <AdminHeading title={section.title} description={section.description}><button type="button" className="admin-button" onClick={() => setEdit({ item: null })} disabled={kind === 'designs' && !data.collections.length}><Plus size={16} /> New {section.singular}</button></AdminHeading>
    {kind === 'designs' && !data.collections.length && <p className="admin-description admin-info">Create a <Link to="/admin/collections">collection</Link> before adding a design.</p>}
    <div className="admin-list-tools"><span>{entries.length} {entries.length === 1 ? 'record' : 'records'}</span><label className="admin-search"><Search size={15} /><input aria-label={`Search ${section.title.toLowerCase()}`} placeholder="Search records" value={filter} onChange={(event) => setFilter(event.target.value)} /></label></div>
    {shown.length ? <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th scope="col">Name</th><th scope="col">Details</th><th scope="col">Order</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>
      {shown.map((item) => { const image = imageOf(item); return <tr key={item.id}>
        <th scope="row"><div className="record-name"><Picture src={image?.url || ''} alt="" sizes="60px" /><div>{titleOf(item)}{'featured' in item && item.featured && <small>Featured</small>}</div></div></th>
        <td>{details(item)}</td><td>{item.position}</td>
        <td><div className="table-actions">{['collections', 'designs'].includes(kind) && <Link className="admin-icon" to={`/${kind}/${item.id}`} title="View on the public site" aria-label={`View ${titleOf(item)} on site`}><ArrowUpRight size={16} /></Link>}<button type="button" className="admin-icon" onClick={() => setEdit({ item })} title="Edit record" aria-label={`Edit ${titleOf(item)}`}><Pencil size={16} /></button><button type="button" className="admin-icon admin-remove" onClick={() => setRemove(item)} title="Delete record" aria-label={`Delete ${titleOf(item)}`}><Trash2 size={16} /></button></div></td>
      </tr>; })}
    </tbody></table></div> : <AdminEmpty title={filter ? 'No matches' : `No ${section.title.toLowerCase()} yet`}>{filter ? 'Try a different search.' : 'Create a record to build out the public portfolio.'}</AdminEmpty>}
    {edit && <EntryEditor kind={kind} item={edit.item} position={Math.min(10000, Math.max(0, ...entries.map((item) => item.position)) + 1)} close={() => setEdit(null)} />}
    {remove && <Confirmation title={`Delete ${section.singular}?`} description={`"${titleOf(remove)}" will be removed from the public portfolio.`} close={() => setRemove(null)} confirm={async () => { await request(`/admin/content/${kind}/${remove.id}`, { method: 'DELETE' }); await refresh(); announce('Record deleted.'); }} />}
  </>;
}

type SettingsKind = 'brand' | 'social' | 'contact';
const settings = {
  brand: { title: 'Brand Story', description: 'Edit the studio identity, history, and design philosophy.' },
  social: { title: 'Social Links', description: 'Connect visitors to the studio accounts and an optional Facebook campaign.' },
  contact: { title: 'Contact Information', description: 'Set the email and service area shown on the contact page and in the footer.' },
};

export function BrandEditor({ section }: { section: SettingsKind }) {
  const { data: { brand } } = usePortfolio();
  const { request, refresh, announce } = useStudio();
  const [draft, setDraft] = useState<Brand>(brand);
  const [principles, setPrinciples] = useState(brand.principles.join('\n'));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const change = <K extends keyof Brand>(key: K, value: Brand[K]) => setDraft((previous) => ({ ...previous, [key]: value }));
  const heading = settings[section];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || uploading) return;
    setBusy(true); setError('');
    try {
      await request<Brand>('/admin/brand', json('PUT', { ...draft, principles: principles.split('\n').map((line) => line.trim()).filter(Boolean) }));
      await refresh(); announce('Studio settings saved.');
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <>
    <AdminHeading title={heading.title} description={heading.description} />
    <form className="admin-form settings-form" onSubmit={(event) => void save(event)}>
      <div className="admin-form-grid">
        {section === 'brand' && <>
          <Field label="Brand name"><input value={draft.name} onChange={(event) => change('name', event.target.value)} maxLength={45} required /></Field>
          <Field label="Studio label"><input value={draft.label} onChange={(event) => change('label', event.target.value)} maxLength={85} required /></Field>
          <Field label="Default tagline"><input value={draft.tagline} onChange={(event) => change('tagline', event.target.value)} maxLength={90} required /></Field>
          <Field label="Short brand description"><input value={draft.description} onChange={(event) => change('description', event.target.value)} maxLength={220} required /></Field>
          <Field label="Story headline" wide><input value={draft.storyTitle} onChange={(event) => change('storyTitle', event.target.value)} maxLength={140} required /></Field>
          {([['storyIntro', 'Story introduction'], ['history', 'Studio history'], ['philosophy', 'Design philosophy and inspiration'], ['mission', 'Mission'], ['vision', 'Vision']] as const).map(([key, label]) => <Field label={label} key={key} wide><textarea value={draft[key]} onChange={(event) => change(key, event.target.value)} rows={3} maxLength={2000} required /></Field>)}
          <Field label="Studio principles" note="Place each principle on its own line." wide><textarea value={principles} onChange={(event) => setPrinciples(event.target.value)} rows={4} /></Field>
        </>}
        {section === 'social' && <>
          <Field label="Facebook Page URL" wide><input type="url" value={draft.facebook} onChange={(event) => change('facebook', event.target.value)} placeholder="https://www.facebook.com/yourstudio" maxLength={2048} /></Field>
          <Field label="Instagram Profile URL" note="Optional. Leave blank if there is no Instagram page." wide><input type="url" value={draft.instagram} onChange={(event) => change('instagram', event.target.value)} placeholder="https://www.instagram.com/yourstudio/" maxLength={2048} /></Field>
          <Field label="WhatsApp number" note="Include the international country code. An empty number opens WhatsApp without a recipient." wide><input type="tel" value={draft.whatsapp} onChange={(event) => change('whatsapp', event.target.value)} placeholder="+44 7700 900000" maxLength={30} /></Field>
          <Field label="Facebook Campaign URL" note="Optional. A public post link appears on the gallery page." wide><input type="url" value={draft.campaignUrl} onChange={(event) => change('campaignUrl', event.target.value)} placeholder="https://www.facebook.com/..." maxLength={2048} /></Field>
        </>}
        {section === 'contact' && <>
          <Field label="Public email address" wide><input type="email" value={draft.email} onChange={(event) => change('email', event.target.value)} placeholder="hello@yourstudio.com" maxLength={254} /></Field>
          <Field label="Location or service area" wide><input value={draft.location} onChange={(event) => change('location', event.target.value)} maxLength={160} /></Field>
          <p className="admin-info admin-field-wide">Set the WhatsApp number and profile URLs in <Link to="/admin/social">Social Links</Link>. Messages from the contact form appear in <Link to="/admin/inquiries">Inquiries</Link>.</p>
        </>}
      </div>
      {section === 'brand' && <ImageField label="Studio story photograph" url={draft.storyImage} alt={draft.storyAlt} onUrl={(url) => change('storyImage', url)} onAlt={(alt) => change('storyAlt', alt)} busy={uploading} setBusy={setUploading} />}
      <AdminError message={error} />
      <div><button type="submit" className="admin-button" disabled={busy || uploading}>{busy ? 'Saving...' : 'Save changes'}</button></div>
    </form>
  </>;
}