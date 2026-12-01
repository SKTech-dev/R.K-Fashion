import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ActionLink, CollectionTile, ContactBand, DesignTile, Kicker, Picture, Reveal, SectionHeading, Seo } from '../components/editorial';
import { formatIndex, usePortfolio } from '../content/portfolio';

const mobilePortrait = /^\/images\/campaign-0[123]\.webp$/;

function CampaignHero() {
  const { data: { brand, banners } } = usePortfolio();
  const [selected, setSelected] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const index = selected % (banners.length || 1);
  const slide = banners[index];
  const firstImage = slide?.image === '/images/campaign-01.webp';
  const step = (direction: number) => setSelected((current) => (current % banners.length + direction + banners.length) % banners.length);

  useEffect(() => {
    if (banners.length <= 1 || paused || reduced) return;
    const timer = window.setTimeout(() => {
      setSelected((current) => (current + 1) % banners.length);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [banners.length, paused, reduced, selected]);

  return <section
    className="hero"
    aria-label={`${brand.name} campaigns`}
    aria-roledescription={banners.length > 1 ? 'carousel' : undefined}
    onPointerEnter={(event) => { if (event.pointerType === 'mouse') setPaused(true); }}
    onPointerLeave={(event) => { if (event.pointerType === 'mouse') setPaused(false); }}
    onFocusCapture={(event) => { if (event.target.matches(':focus-visible')) setPaused(true); }}
    onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false); }}
  >
    <AnimatePresence initial={false}>
      {slide && <motion.div className="hero-media" key={slide.id} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.65, ease: 'easeInOut' }}>
        <picture>
          {mobilePortrait.test(slide.image) && <source media="(max-width: 600px)" srcSet={slide.image.replace('.webp', '-mobile.webp')} />}
          <Picture src={slide.image} alt={slide.alt} sizes="100vw" eager fetchPriority={firstImage ? 'high' : 'auto'} />
        </picture>
      </motion.div>}
    </AnimatePresence>
    <div className="shell hero-inner">
      <AnimatePresence initial={false} mode="wait">
        <motion.div className="hero-copy" key={slide?.id || 'brand'} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -6 }} transition={{ duration: reduced ? 0 : 0.27 }}>
          <Kicker ruled>{slide?.eyebrow || brand.label}</Kicker>
          <h1>{brand.name}<span aria-hidden="true">.</span></h1>
          <p className="hero-tagline">{slide?.headline || brand.tagline}</p>
          <p className="hero-description">{slide?.description || brand.description}</p>
          <ActionLink to="/collections" variant="light">Explore Collections</ActionLink>
        </motion.div>
      </AnimatePresence>
      {banners.length > 1 && <div className="hero-controls">
        <p aria-live={paused || reduced ? 'polite' : 'off'} aria-label={`Campaign ${index + 1} of ${banners.length}`}><span>{formatIndex(index + 1)}</span><span className="hero-counter-slash">/</span>{formatIndex(banners.length)}</p>
        <div><button type="button" className="icon-button" aria-label="Previous campaign" onClick={() => step(-1)}><ArrowLeft size={18} strokeWidth={1.45} /></button><button type="button" className="icon-button" aria-label="Next campaign" onClick={() => step(1)}><ArrowRight size={18} strokeWidth={1.45} /></button></div>
      </div>}
    </div>
  </section>;
}

export default function Home() {
  const { data: { brand, banners, collections, designs } } = usePortfolio();
  const featuredCollections = collections.filter((item) => item.featured);
  const edit = (featuredCollections.length ? featuredCollections : collections).slice(0, 3);
  const designEdit = [...designs].sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.newArrival) - Number(a.newArrival)).slice(0, 4);

  return <>
    <Seo image={banners[0]?.image} />
    <CampaignHero />
    {edit.length > 0 && <section className="shell collection-preview content-section" aria-label="Selected collections">
      <SectionHeading eyebrow={`The ${brand.name} Edit`} title="Selected Collections" link="/collections" label="View All Collections" />
      <div className="collection-grid">{edit.map((collection, index) => <CollectionTile key={collection.id} collection={collection} index={index} />)}</div>
    </section>}
    <section className="studio-editorial">
      <div className="studio-image"><Picture src={brand.storyImage} alt={brand.storyAlt} sizes="(max-width: 770px) 100vw, 54vw" /></div>
      <Reveal className="studio-copy"><Kicker ruled>Inside the Studio</Kicker><h2>{brand.storyTitle}</h2><p>{brand.storyIntro}</p><ActionLink to="/our-story" variant="text" diagonal>Discover Our Story</ActionLink></Reveal>
    </section>
    {designEdit.length > 0 && <section className="shell content-section design-preview" aria-label="Latest designs">
      <SectionHeading eyebrow="New from the Studio" title="The Design Edit" link="/designs" label="View Design Index" />
      <div className="design-grid">{designEdit.map((design) => <DesignTile key={design.id} design={design} collection={collections.find((item) => item.id === design.collectionId)} />)}</div>
    </section>}
    <ContactBand />
  </>;
}