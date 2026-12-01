import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Check, Link2, Maximize2 } from 'lucide-react';
import { ActionLink, BackLink, CollectionTile, DesignTile, EmptyState, FilterBar, Kicker, Lightbox, PageIntro, Picture, SectionHeading, Seo } from '../components/editorial';
import { facebookShare, formatIndex, usePortfolio, whatsApp } from '../content/portfolio';

const swatches: Record<string, string> = { Black: '#211f1e', Charcoal: '#4b4a46', Ivory: '#eee9d9', Sand: '#c7b79d', Flax: '#b6a38b', Oatmeal: '#cfc4ad', Stone: '#a8a496', Umber: '#635449', Olive: '#656853', Taupe: '#867c6f', 'Warm Grey': '#a59b91' };

function LoadingNote() { return <p className="loading-note" role="status">Loading the studio archive&hellip;</p>; }

export function CollectionsPage() {
  const { data: { brand, collections }, loading } = usePortfolio();
  const [filter, setFilter] = useState('All');
  const categories = [...new Set(collections.map((item) => item.category))];
  const current = categories.includes(filter) ? filter : 'All';
  const shown = current === 'All' ? collections : collections.filter((item) => item.category === current);
  return <div className="shell interior-page">
    <Seo title="Collections" description={`Explore seasonal collections from ${brand.name} Studio.`} image={collections[0]?.image} />
    <PageIntro eyebrow="Seasonal Editions" title="The Collections">Each collection is a chapter in an ongoing study of shape, cloth, and the way we dress.</PageIntro>
    <FilterBar values={['All', ...categories.filter((item) => item !== 'All')]} value={current} onChange={setFilter} label="Filter collections" />
    {shown.length ? <div className="collection-grid interior-grid">{shown.map((collection, index) => <CollectionTile collection={collection} index={index} summary key={collection.id} />)}</div> : loading ? <LoadingNote /> : <EmptyState title="No collections yet">The archive will be updated with our next edition.</EmptyState>}
  </div>;
}

function ShareLinks() {
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(''), 2800);
    return () => window.clearTimeout(timeout);
  }, [feedback]);
  async function copy() {
    try { await navigator.clipboard.writeText(window.location.href); setFeedback('Link copied'); }
    catch { setFeedback('Copy the URL from your address bar.'); }
  }
  return <div className="share-links"><button type="button" onClick={() => void copy()}>{feedback === 'Link copied' ? <Check size={14} /> : <Link2 size={14} />} Copy link</button><a href={facebookShare()} target="_blank" rel="noreferrer">Share on Facebook <ArrowUpRight size={13} /></a><span role="status" className="share-feedback">{feedback}</span></div>;
}

export function CollectionPage() {
  const { id } = useParams();
  const { data: { collections, designs }, loading } = usePortfolio();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const collection = collections.find((item) => item.id === id);
  if (!collection) return <div className="shell interior-page">{loading ? <LoadingNote /> : <><Seo title="Collection not found" noIndex /><BackLink to="/collections">All Collections</BackLink><EmptyState title="Collection not found">This edition is not in the current archive.</EmptyState></>}</div>;
  const shown = designs.filter((design) => design.collectionId === collection.id);
  const pictures = [{ url: collection.image, alt: collection.alt, title: collection.name }, ...shown.flatMap((design) => design.images.slice(0, 1).filter((image) => image.url !== collection.image).map((image) => ({ ...image, title: design.name })))];
  return <div className="shell interior-page">
    <Seo title={collection.name} description={collection.description} image={collection.image} />
    <BackLink to="/collections">All Collections</BackLink>
    <section className="detail-grid collection-detail">
      <button type="button" className="photo-open detail-image" onClick={() => { setIndex(0); setOpen(true); }} aria-label={`View ${collection.name} images full screen`}>
        <Picture src={collection.image} alt={collection.alt} eager sizes="(min-width: 780px) 50vw, 94vw" /><span className="expand-mark"><Maximize2 size={18} strokeWidth={1.45} /></span>
      </button>
      <div className="detail-copy"><Kicker ruled>{collection.season}</Kicker><h1>{collection.name}</h1><p>{collection.description}</p><div className="detail-meta"><span>{collection.category}</span><span>{shown.length} {shown.length === 1 ? 'design' : 'designs'}</span></div><ShareLinks /></div>
    </section>
    <section className="detail-related"><SectionHeading eyebrow="Design Notes" title="From This Collection" />{shown.length ? <div className="design-grid">{shown.map((design) => <DesignTile key={design.id} design={design} collection={collection} />)}</div> : <EmptyState title="The edit is coming together">Individual designs will appear here when ready.</EmptyState>}</section>
    {open && <Lightbox images={pictures} index={index} setIndex={setIndex} close={() => setOpen(false)} />}
  </div>;
}

export function DesignsPage() {
  const { data: { brand, collections, designs }, loading } = usePortfolio();
  const [filter, setFilter] = useState('All Designs');
  const filters = ['All Designs', 'New Arrivals', 'Featured'];
  const shown = filter === 'Featured' ? designs.filter((item) => item.featured) : filter === 'New Arrivals' ? designs.filter((item) => item.newArrival) : designs;
  return <div className="shell interior-page">
    <Seo title="Design Index" description={`Explore individual ${brand.name} designs, materials, colorways, and sizing. Contact the studio to ask about a piece.`} />
    <PageIntro eyebrow="The Studio Index" title="The Designs">A closer look at each piece: its shape, material, and the details that make it distinct.</PageIntro>
    <FilterBar values={filters} value={filter} onChange={setFilter} label="Filter designs" />
    {shown.length ? <div className="design-grid interior-grid">{shown.map((design) => <DesignTile key={design.id} design={design} collection={collections.find((item) => item.id === design.collectionId)} />)}</div> : loading ? <LoadingNote /> : <EmptyState title="No designs in this edit">Try another filter or check back for new designs.</EmptyState>}
  </div>;
}

export function DesignPage() {
  const { id } = useParams();
  const { data: { brand, collections, designs }, loading } = usePortfolio();
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  const design = designs.find((item) => item.id === id);
  if (!design) return <div className="shell interior-page">{loading ? <LoadingNote /> : <><Seo title="Design not found" noIndex /><BackLink to="/designs">Design Index</BackLink><EmptyState title="Design not found">This piece is not in the current archive.</EmptyState></>}</div>;
  const collection = collections.find((item) => item.id === design.collectionId);
  const related = designs.filter((item) => item.collectionId === design.collectionId && item.id !== design.id).slice(0, 4);
  const index = selected % (design.images.length || 1);
  const image = design.images[index];
  const inquiry = `Hello ${brand.name}, I'd love to learn more about ${design.name}.`;
  const facebook = brand.facebook ? new URL(brand.facebook) : null;
  const hasFacebookPage = facebook && (facebook.pathname !== '/' || facebook.search);
  const inquiryChannel = brand.whatsapp || !hasFacebookPage ? { url: whatsApp(brand, inquiry), name: 'WhatsApp' } : { url: brand.facebook, name: 'Facebook' };
  return <div className="shell interior-page">
    <Seo title={design.name} description={design.description} image={design.images[0]?.url} />
    <BackLink to={collection ? `/collections/${collection.id}` : '/designs'}>{collection?.name || 'Design Index'}</BackLink>
    <section className="detail-grid">
      <div>
        <button type="button" className="photo-open detail-image" onClick={() => setOpen(true)} disabled={!image} aria-label={`View ${design.name} images full screen`}>
          <Picture src={image?.url || ''} alt={image?.alt || design.name} eager sizes="(min-width: 780px) 50vw, 94vw" /><span className="expand-mark"><Maximize2 size={18} strokeWidth={1.45} /></span>
        </button>
        {design.images.length > 1 && <div className="thumbs" aria-label="Design photography">{design.images.map((item, i) => <button key={`${item.url}-${i}`} type="button" onClick={() => setSelected(i)} aria-pressed={i === index} aria-label={`View image ${i + 1}: ${item.alt}`}><Picture src={item.url} alt="" sizes="90px" /></button>)}</div>}
      </div>
      <div className="detail-copy design-detail-copy">
        <Kicker ruled>{design.newArrival ? 'New Design' : collection?.name || 'The Studio Index'}</Kicker><h1>{design.name}</h1><p>{design.description}</p>
        <dl className="design-specs">
          {design.material && <div><dt>Material</dt><dd>{design.material}</dd></div>}
          {design.colors.length > 0 && <div><dt>Colorways</dt><dd className="colorways">{design.colors.map((color) => <span key={color}>{swatches[color] && <i aria-hidden="true" style={{ background: swatches[color] }} />}{color}</span>)}</dd></div>}
          {design.sizes.length > 0 && <div><dt>Sizing</dt><dd>{design.sizes.join(' / ')}</dd></div>}
        </dl>
        <div className="detail-actions"><ActionLink to={inquiryChannel.url} diagonal>Inquire on {inquiryChannel.name}</ActionLink><Link to={`/contact?design=${encodeURIComponent(design.id)}`}>Send a studio message</Link></div>
        <ShareLinks />
      </div>
    </section>
    {related.length > 0 && <section className="detail-related"><SectionHeading eyebrow="Continue Exploring" title="More from the Collection" /><div className="design-grid">{related.map((item) => <DesignTile key={item.id} design={item} collection={collection} />)}</div></section>}
    {open && image && <Lightbox images={design.images} index={index} setIndex={setSelected} close={() => setOpen(false)} />}
  </div>;
}

export function LookbookPage() {
  const { data: { brand, collections, designs }, loading } = usePortfolio();
  const [filter, setFilter] = useState('All Looks');
  const [selected, setSelected] = useState<number | null>(null);
  const available = collections.filter((collection) => designs.some((design) => design.collectionId === collection.id));
  const current = available.some((item) => item.name === filter) ? filter : 'All Looks';
  const shown = designs.filter((design) => design.images.length && (current === 'All Looks' || available.find((item) => item.id === design.collectionId)?.name === current));
  return <div className="shell interior-page">
    <Seo title="Lookbook" description={`The ${brand.name} lookbook, with seasonal editorials and full-screen views of the studio's clothing designs.`} image={shown[0]?.images[0].url} />
    <PageIntro eyebrow="The Visual Index" title="Lookbook">Silhouettes in context. Explore how the studio&rsquo;s pieces take shape in light and motion.</PageIntro>
    <div className="lookbook-tools"><FilterBar values={['All Looks', ...new Set(available.map((item) => item.name).filter((name) => name !== 'All Looks'))]} value={current} onChange={(value) => { setFilter(value); setSelected(null); }} label="Filter lookbook" /><ActionLink to="/designs" variant="text" diagonal>Design Index</ActionLink></div>
    {shown.length ? <div className="lookbook-grid interior-grid">{shown.map((design, index) => <figure key={design.id}>
      <button type="button" className="photo-open" onClick={() => setSelected(index)} aria-label={`View ${design.name} full screen`}><Picture src={design.images[0].url} alt={design.images[0].alt} /><span className="expand-mark"><Maximize2 size={17} strokeWidth={1.45} /></span></button>
      <figcaption><span>{formatIndex(index + 1)}</span><Link to={`/designs/${design.id}`}>{design.name}<ArrowUpRight size={15} strokeWidth={1.55} /></Link></figcaption>
    </figure>)}</div> : loading ? <LoadingNote /> : <EmptyState title="No looks in this edit">Lookbook photography will appear here when ready.</EmptyState>}
    {selected !== null && shown[selected] && <Lightbox images={shown.map((design) => ({ ...design.images[0], title: design.name }))} index={selected} setIndex={setSelected} close={() => setSelected(null)} />}
  </div>;
}

export function GalleryPage() {
  const { data: { brand, gallery }, loading } = usePortfolio();
  const [filter, setFilter] = useState('All Images');
  const [selected, setSelected] = useState<number | null>(null);
  const categories = [...new Set(gallery.map((entry) => entry.category))];
  const current = categories.includes(filter) ? filter : 'All Images';
  const shown = current === 'All Images' ? gallery : gallery.filter((item) => item.category === current);
  return <div className="shell interior-page">
    <Seo title="Gallery" description={`Campaign photography, studio details, and behind-the-scenes images from ${brand.name}.`} image={shown[0]?.image} />
    <PageIntro eyebrow="From the Archive" title="The Gallery">Campaign frames, studio details, and the moments in between.</PageIntro>
    <div className="lookbook-tools"><FilterBar values={['All Images', ...categories.filter((item) => item !== 'All Images')]} value={current} onChange={(value) => { setFilter(value); setSelected(null); }} label="Filter gallery" />{brand.campaignUrl && <ActionLink to={brand.campaignUrl} diagonal variant="text">Campaign on Facebook</ActionLink>}</div>
    {shown.length ? <div className="gallery-grid interior-grid">{shown.map((item, index) => <figure key={item.id}>
      <button type="button" className="photo-open" onClick={() => setSelected(index)} aria-label={`View ${item.name} full screen`}><Picture src={item.image} alt={item.alt} sizes="(max-width: 700px) 96vw, 55vw" /><span className="expand-mark"><Maximize2 size={17} strokeWidth={1.45} /></span></button>
      <figcaption><Kicker>{item.category}</Kicker><h2>{item.name}</h2></figcaption>
    </figure>)}</div> : loading ? <LoadingNote /> : <EmptyState title="The gallery is quiet for now">New photographs will appear here as they are published.</EmptyState>}
    {selected !== null && shown[selected] && <Lightbox images={shown.map((item) => ({ url: item.image, alt: item.alt, title: item.name }))} index={selected} setIndex={setSelected} close={() => setSelected(null)} />}
  </div>;
}