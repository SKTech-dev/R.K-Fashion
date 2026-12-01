import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, CircleAlert, LoaderCircle } from 'lucide-react';
import { ActionLink, ContactBand, Kicker, PageIntro, Picture, Reveal, Seo, SocialLinks } from '../components/editorial';
import { api, formatIndex, json, usePortfolio } from '../content/portfolio';

export function StoryPage() {
  const { data: { brand } } = usePortfolio();
  return <>
    <Seo title="Our Story" description={brand.storyIntro} image={brand.storyImage} />
    <section className="shell story-masthead"><PageIntro eyebrow="The Studio" title={brand.storyTitle}>{brand.storyIntro}</PageIntro></section>
    <div className="story-image-band"><Picture src={brand.storyImage} alt={brand.storyAlt} sizes="100vw" eager /></div>
    <div className="shell story-body">
      <section className="story-chapter"><Kicker ruled>01 / The Beginning</Kicker><Reveal><h2>Less, but more considered.</h2><p>{brand.history}</p></Reveal></section>
      <section className="story-chapter"><Kicker ruled>02 / Design Philosophy</Kicker><Reveal><h2>Start with the silhouette.</h2><p>{brand.philosophy}</p>{brand.principles.length > 0 && <ol className="principles">{brand.principles.map((item, index) => <li key={item}><span>{formatIndex(index + 1)}</span>{item}</li>)}</ol>}</Reveal></section>
      <section className="story-chapter"><Kicker ruled>03 / Looking Ahead</Kicker><Reveal className="story-notes"><div><h2>Our mission</h2><p>{brand.mission}</p></div><div><h2>Our vision</h2><p>{brand.vision}</p></div></Reveal></section>
    </div>
    <ContactBand />
  </>;
}

export function ContactPage() {
  const { data: { brand, designs } } = usePortfolio();
  const [params] = useSearchParams();
  const design = designs.find((item) => item.id === params.get('design'));
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const placeholders = !brand.whatsapp || brand.facebook === 'https://www.facebook.com/' || brand.instagram === 'https://www.instagram.com/';

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'sending') return;
    const form = new FormData(event.currentTarget);
    setError('');
    setState('sending');
    try {
      await api('/contact', json('POST', { name: form.get('name'), email: form.get('email'), message: form.get('message'), website: form.get('website'), designId: design?.id || '' }));
      setState('sent');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The message could not be sent. Please try again.');
      setState('idle');
    }
  }

  return <div className="shell interior-page contact-page">
    <Seo title="Contact" description={`Get in touch with ${brand.name} Studio about designs, collaborations, and the latest collections.`} />
    <PageIntro eyebrow="In Conversation" title="Get in touch.">For design questions, collaborations, or simply to say hello.</PageIntro>
    <div className="contact-layout">
      <section className="contact-info"><Kicker ruled>Find the Studio</Kicker><h2>Let&rsquo;s connect.</h2>
        {brand.location && <p>{brand.location}</p>}{brand.email && <a className="contact-email" href={`mailto:${brand.email}`}>{brand.email}</a>}
        <SocialLinks labels />
        {placeholders && <p className="contact-disclaimer">Some social links open the platform rather than a studio account. To reach the studio here, use the message form.</p>}
      </section>
      <section className="contact-form-section" aria-labelledby="contact-form-title"><Kicker ruled>Write to Us</Kicker><h2 id="contact-form-title">Send a message</h2>
        {state === 'sent' ? <div className="form-success" role="status"><Check size={25} strokeWidth={1.5} /><h3>Message received.</h3><p>Thank you for writing. The studio will reply to the email you provided.</p><button type="button" className="action action-text" onClick={() => setState('idle')}>Send another message <ArrowRight size={15} /></button></div> :
          <form onSubmit={(event) => void send(event)} className="studio-form">
            {design && <p className="form-context">Design inquiry: <strong>{design.name}</strong></p>}
            <label>Your name<input name="name" autoComplete="name" placeholder="Full name" minLength={2} maxLength={100} required /></label>
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} required /></label>
            <label>Message<textarea name="message" placeholder="Tell us what you have in mind" rows={5} minLength={10} maxLength={3000} required /></label>
            <div className="honey-field" aria-hidden="true"><label>Leave blank<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
            {error && <p className="form-error" role="alert"><CircleAlert size={16} />{error}</p>}
            <p className="form-privacy">Your details are used only to respond to this inquiry.</p>
            <button type="submit" className="action action-dark" disabled={state === 'sending'}>{state === 'sending' ? 'Sending' : 'Send Message'}{state === 'sending' ? <LoaderCircle className="spinner" size={16} /> : <ArrowRight size={16} strokeWidth={1.5} />}</button>
          </form>}
      </section>
    </div>
  </div>;
}

export function NotFound() {
  return <div className="shell interior-page not-found"><Seo title="Page not found" noIndex /><PageIntro eyebrow="404 / Studio Index" title="Out of frame.">This page is not part of the current studio archive.</PageIntro><ActionLink to="/">Back to Home</ActionLink></div>;
}