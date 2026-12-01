import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Menu, MessageCircle, X } from 'lucide-react';
import { api, formatIndex, json, usePortfolio, whatsApp } from '../content/portfolio';
import type { Collection, Design, ImageEntry } from '../content/model';

const nav = [
  ['/', 'Home'], ['/collections', 'Collections'], ['/lookbook', 'Lookbook'], ['/gallery', 'Gallery'], ['/our-story', 'Our Story'],
];

function Instagram({ size, strokeWidth }: { size: number; strokeWidth: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.8" r=".8" fill="currentColor" stroke="none" /></svg>;
}

function Facebook({ size, strokeWidth }: { size: number; strokeWidth: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round"><path d="M14 21v-8h3l.6-3H14V8c0-1 .3-2 2-2h2V3.4a15 15 0 0 0-2.7-.3C12.4 3.1 10 4.8 10 8v2H7v3h3v8" /></svg>;
}

export function Wordmark({ className = '' }: { className?: string }) {
  const { data: { brand } } = usePortfolio();
  return <Link to="/" className={`wordmark ${className}`} aria-label={`${brand.name} home`}>{brand.name}<span aria-hidden="true">.</span></Link>;
}

function Header() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [open]);

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Wordmark />
        <nav className="desktop-nav" aria-label="Main navigation">
          {nav.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>)}
        </nav>
        <NavLink to="/contact" className="header-contact">Get in touch <ArrowUpRight size={14} strokeWidth={1.65} /></NavLink>
        <button type="button" ref={toggle} className="menu-toggle icon-button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls={open ? 'mobile-nav' : undefined} onClick={() => setOpen(!open)}>
          {open ? <X size={23} strokeWidth={1.45} /> : <Menu size={24} strokeWidth={1.45} />}
        </button>
      </div>
      <AnimatePresence>
        {open && <motion.nav key="mobile" id="mobile-nav" className="mobile-nav" aria-label="Mobile navigation"
          initial={reduced ? false : { opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
          {[...nav, ['/contact', 'Get in touch']].map(([to, label], index) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}><span><small>{formatIndex(index + 1)}</small>{label}</span><ArrowUpRight size={18} strokeWidth={1.3} /></NavLink>)}
        </motion.nav>}
      </AnimatePresence>
    </header>
  );
}

export function SocialLinks({ labels = false }: { labels?: boolean }) {
  const { data: { brand } } = usePortfolio();
  const links = [
    { label: 'Instagram', url: brand.instagram, Icon: Instagram },
    { label: 'Facebook', url: brand.facebook, Icon: Facebook },
    { label: 'WhatsApp', url: whatsApp(brand), Icon: MessageCircle },
  ];
  return <div className={labels ? 'social-list' : 'social-icons'}>
    {links.filter(({ url }) => url).map(({ label, url, Icon }) => <a href={url} target="_blank" rel="noreferrer" key={label} aria-label={label}><Icon size={labels ? 16 : 18} strokeWidth={1.55} />{labels && <>{label}<ArrowUpRight size={14} strokeWidth={1.5} /></>}</a>)}
  </div>;
}

function Footer() {
  const { data: { brand } } = usePortfolio();
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-main">
          <div className="footer-brand"><Wordmark /><p>{brand.label}</p><p>{brand.tagline}</p></div>
          <div><h2 className="kicker">Explore</h2><Link to="/collections">Collections</Link><Link to="/lookbook">Lookbook</Link><Link to="/designs">Design Index</Link><Link to="/gallery">Gallery</Link></div>
          <div><h2 className="kicker">Studio</h2><Link to="/our-story">Our Story</Link><Link to="/contact">Contact</Link>{brand.location && <p>{brand.location}</p>}</div>
          <div><h2 className="kicker">Follow Us</h2><SocialLinks labels /></div>
        </div>
        <div className="footer-floor"><span>&copy; {new Date().getFullYear()} {brand.name}</span><Link to="/admin">Studio Admin <ArrowUpRight size={13} strokeWidth={1.5} /></Link></div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  const { pathname } = useLocation();
  useEffect(() => {
    try {
      const key = `rk-fashion:view:${pathname}`;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        void api('/visit', json('POST', { path: pathname })).catch(() => undefined);
      }
    } catch { /* Storage may be disabled in private browsing. */ }
  }, [pathname]);

  return <><a className="skip-link" href="#main-content">Skip to content</a><Header /><main id="main-content"><Outlet /></main><Footer /></>;
}

export function Seo({ title, description, image, noIndex = false }: { title?: string; description?: string; image?: string; noIndex?: boolean }) {
  const { data: { brand } } = usePortfolio();
  const { pathname } = useLocation();
  useEffect(() => {
    const pageTitle = title ? `${title} | ${brand.name}` : `${brand.name} | ${brand.tagline}`;
    document.title = pageTitle;
    const link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]') || document.createElement('link');
    const origin = link.href ? new URL(link.href).origin : window.location.origin;
    const canonical = new URL(pathname === '/about' ? '/our-story' : pathname.replace(/\/+$/, '') || '/', origin).href;
    const hero = new URL(image || brand.storyImage || '/images/campaign-01.webp', origin).href;
    for (const [key, value] of Object.entries({ description: description || brand.description, 'og:title': pageTitle, 'og:description': description || brand.description, 'og:url': canonical, 'og:image': hero, robots: noIndex ? 'noindex, nofollow' : 'index, follow' })) {
      const attribute = key.startsWith('og:') ? 'property' : 'name';
      const element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`) || document.createElement('meta');
      element.setAttribute(attribute, key);
      element.content = value;
      if (!element.parentElement) document.head.appendChild(element);
    }
    link.rel = 'canonical';
    link.href = canonical;
    if (!link.parentElement) document.head.appendChild(link);
  }, [title, description, image, brand, pathname, noIndex]);
  return null;
}

export function Picture({ src, alt, eager = false, sizes = '(max-width: 640px) 92vw, (max-width: 930px) 48vw, 29vw', ...rest }: Omit<ComponentProps<'img'>, 'src' | 'alt' | 'loading'> & { src: string; alt: string; eager?: boolean }) {
  const builtIn = src.match(/^\/images\/(campaign-\d+|collection-\d+|look-\d+|studio)\.webp$/);
  const key = builtIn?.[1] || '';
  const widths = key.startsWith('look') ? [320, 636] : (key.startsWith('collection') ? [520, 1060] : [850, 1800]);
  const cloudinary = src.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/.+)$/);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed || !src) return <span role="img" aria-label={alt || 'Image unavailable'} className={`image-unavailable ${rest.className || ''}`}><span>Image unavailable</span></span>;
  const srcSet = builtIn
    ? `/images/${key}-sm.webp ${widths[0]}w, ${src} ${widths[1]}w`
    : cloudinary
      ? [480, 960, 1600].map((w) => `${cloudinary[1]}f_auto,q_auto,w_${w},c_limit/${cloudinary[2]} ${w}w`).join(', ')
      : undefined;
  return <img {...rest} src={src} alt={alt} sizes={srcSet ? sizes : undefined} srcSet={srcSet} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} />;
}

export function Kicker({ children, ruled = false }: { children: ReactNode; ruled?: boolean }) {
  return <p className={`kicker${ruled ? ' kicker-ruled' : ''}`}>{children}</p>;
}

export function ActionLink({ to, children, variant = 'dark', diagonal = false }: { to: string; children: ReactNode; variant?: 'dark' | 'light' | 'outline' | 'text'; diagonal?: boolean }) {
  const className = `action action-${variant}`;
  const Icon = diagonal ? ArrowUpRight : ArrowRight;
  const label = <>{children}<Icon size={16} strokeWidth={1.55} aria-hidden="true" /></>;
  return /^(https:|mailto:)/.test(to) ? <a className={className} href={to} target={to.startsWith('https:') ? '_blank' : undefined} rel="noreferrer">{label}</a> : <Link className={className} to={to}>{label}</Link>;
}

export function SectionHeading({ eyebrow, title, link, label }: { eyebrow: string; title: string; link?: string; label?: string }) {
  return <div className="section-heading"><div><Kicker ruled>{eyebrow}</Kicker><h2>{title}</h2></div>{link && <ActionLink to={link} variant="text" diagonal>{label}</ActionLink>}</div>;
}

export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return <div className="page-intro"><Kicker ruled>{eyebrow}</Kicker><h1>{title}</h1>{children && <p>{children}</p>}</div>;
}

export function FilterBar({ values, value, onChange, label }: { values: string[]; value: string; onChange: (value: string) => void; label: string }) {
  if (values.length <= 1) return null;
  return <div className="filter-bar" role="group" aria-label={label}>
    {values.map((option) => <button type="button" onClick={() => onChange(option)} aria-pressed={option === value} key={option}>{option}</button>)}
  </div>;
}

export function CollectionTile({ collection, index, summary = false }: { collection: Collection; index: number; summary?: boolean }) {
  return <Link to={`/collections/${collection.id}`} className="editorial-tile">
    <div className="tile-image"><Picture src={collection.image} alt={collection.alt} /></div>
    <div className="tile-caption"><Kicker>{collection.season}</Kicker><span className="tile-number">{formatIndex(index + 1)}</span></div>
    <div className="tile-name"><h3>{collection.name}</h3><ArrowUpRight size={20} strokeWidth={1.3} aria-hidden="true" /></div>
    {summary && <p className="tile-summary">{collection.description}</p>}
  </Link>;
}

export function DesignTile({ design, collection }: { design: Design; collection?: Collection }) {
  const primary = design.images[0];
  return <Link to={`/designs/${design.id}`} className="editorial-tile design-tile">
    <div className="tile-image"><Picture src={primary?.url || ''} alt={primary?.alt || design.name} sizes="(max-width: 650px) 46vw, (max-width: 980px) 31vw, 24vw" /></div>
    <div className="tile-caption"><Kicker>{design.newArrival ? 'New Design' : collection?.name || 'Studio Design'}</Kicker></div>
    <div className="tile-name"><h3>{design.name}</h3><ArrowUpRight size={17} strokeWidth={1.35} aria-hidden="true" /></div>
  </Link>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty-state"><h2>{title}</h2>{children && <p>{children}</p>}</div>;
}

export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={reduced ? false : { opacity: 0, y: 15 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.18 }} transition={{ duration: 0.58, ease: [0.2, 0.65, 0.3, 1] }}>{children}</motion.div>;
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="back-link"><ArrowLeft size={15} strokeWidth={1.5} />{children}</Link>;
}

export function Lightbox({ images, index, setIndex, close }: { images: (ImageEntry & { title?: string })[]; index: number; setIndex: (index: number) => void; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const touch = useRef<number | null>(null);
  const reduced = useReducedMotion();
  const item = images[index];
  const length = images.length;
  const step = (direction: number) => setIndex((index + direction + length) % length);

  useEffect(() => {
    const element = dialog.current;
    const focus = document.activeElement as HTMLElement | null;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element?.showModal();
    closeButton.current?.focus();
    return () => { document.body.style.overflow = previous; element?.close(); focus?.focus(); };
  }, []);

  if (!item) return null;
  return <dialog ref={dialog} className="lightbox" aria-label="Full screen photography" onCancel={(event) => { event.preventDefault(); close(); }}
    onKeyDown={(event) => { if (length > 1 && ['ArrowRight', 'ArrowLeft'].includes(event.key)) { event.preventDefault(); step(event.key === 'ArrowRight' ? 1 : -1); } }}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="lightbox-top"><span>{formatIndex(index + 1)} / {formatIndex(length)}</span><button ref={closeButton} type="button" className="icon-button lightbox-close" onClick={close} aria-label="Close image viewer"><X size={25} strokeWidth={1.4} /></button></div>
    <motion.figure key={item.url} className="lightbox-figure" initial={reduced ? false : { opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.22 }}
      onTouchStart={(event) => { touch.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => { if (touch.current !== null && length > 1) { const delta = event.changedTouches[0].clientX - touch.current; if (Math.abs(delta) > 55) step(delta < 0 ? 1 : -1); } touch.current = null; }}>
      <Picture src={item.url} alt={item.alt} eager sizes="100vw" /><figcaption>{item.title || item.alt}</figcaption>
    </motion.figure>
    {length > 1 && <div className="lightbox-controls"><button type="button" className="icon-button" onClick={() => step(-1)} aria-label="Previous image"><ArrowLeft size={22} strokeWidth={1.4} /></button><button type="button" className="icon-button" onClick={() => step(1)} aria-label="Next image"><ArrowRight size={22} strokeWidth={1.4} /></button></div>}
  </dialog>;
}

export function ContactBand() {
  const { data: { brand } } = usePortfolio();
  return <section className="contact-band"><div className="shell contact-band-inner">
    <div><Kicker ruled>In conversation</Kicker><h2>Let&rsquo;s talk.</h2><p>For design inquiries, collaborations, or a closer look at the collections.</p></div>
    <div className="contact-band-actions"><ActionLink to={whatsApp(brand)} diagonal>WhatsApp</ActionLink>{brand.facebook && <ActionLink to={brand.facebook} variant="outline" diagonal>Facebook</ActionLink>}</div>
  </div></section>;
}