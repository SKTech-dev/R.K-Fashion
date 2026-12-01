import { z } from 'zod';

const text = (label, min = 1, max = 160) => z.string().trim().min(min, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);
const optional = (label, max) => text(label, 0, max).default('');
const title = text('Name', 1, 100);
const description = text('Description', 1, 2000);
const alt = text('Image description', 1, 180);
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid record ID.').max(100);
const localImage = /^\/(?:images|media)\/[\w-]+\.(?:webp|png|jpe?g|avif)$/i;
const httpsUrl = (value) => {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
};
const image = text('Image', 1, 2048).refine((value) => localImage.test(value) || httpsUrl(value), 'Use an uploaded image or an HTTPS image link.');
const host = (root, label) => optional(label, 2048).refine((value) => {
  if (!value) return true;
  if (!httpsUrl(value)) return false;
  const { hostname } = new URL(value);
  return hostname === root || hostname.endsWith(`.${root}`) || (root === 'facebook.com' && hostname === 'fb.watch');
}, `Enter a valid https://${root} link.`);
const list = (label, max) => z.array(text(label, 1, 80)).max(max).transform((values) => [...new Set(values)]);
const position = z.number().int().min(0).max(10000);
const email = z.string().trim().max(254).pipe(z.email('Enter a valid email address.')).transform((value) => value.toLowerCase());

export const entrySchemas = {
  banners: z.strictObject({ eyebrow: text('Campaign label', 1, 80), headline: text('Headline', 1, 80), description: text('Supporting line', 1, 220), image, alt, position }),
  collections: z.strictObject({ name: title, season: text('Season', 1, 70), category: text('Category', 1, 55), description, image, alt, featured: z.boolean(), position }),
  designs: z.strictObject({ name: title, collectionId: id, description, material: optional('Material', 130), colors: list('Color', 16), sizes: list('Size', 16), images: z.array(z.strictObject({ url: image, alt })).min(1, 'Add at least one image.').max(12, 'Add no more than 12 images.'), featured: z.boolean(), newArrival: z.boolean(), position }),
  gallery: z.strictObject({ name: title, category: text('Category', 1, 55), image, alt, position }),
};

export const brandSchema = z.strictObject({
  name: text('Brand name', 1, 45), label: text('Studio label', 1, 85), tagline: text('Tagline', 1, 90), description: text('Description', 1, 220),
  storyTitle: text('Story headline', 1, 140), storyIntro: description, history: description, mission: description, vision: description, philosophy: description,
  principles: list('Principle', 10), storyImage: image, storyAlt: alt, email: z.union([z.literal(''), email]), location: optional('Location', 160),
  facebook: host('facebook.com', 'Facebook'), instagram: host('instagram.com', 'Instagram'), campaignUrl: host('facebook.com', 'Facebook campaign'),
  whatsapp: optional('WhatsApp number', 30).refine((value) => value === '' || /^\+[1-9]\d{6,14}$/.test(value.replace(/[\s()-]/g, '')), 'Include a country code, e.g. +44 7700 900000.'),
});

export const inquirySchema = z.strictObject({ name: text('Name', 2, 100), email, message: text('Message', 10, 3000), website: optional('Website', 200), designId: z.union([z.literal(''), id]).default('') });
export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(200) });
export const inquiryUpdateSchema = z.strictObject({ read: z.boolean() });
export const mediaUpdateSchema = z.strictObject({ name: text('Image name', 1, 140) });
export const visitSchema = z.strictObject({ path: z.string().regex(/^\/(?:collections(?:\/[a-z0-9-]+)?|designs(?:\/[a-z0-9-]+)?|lookbook|gallery|our-story|about|contact)?\/?$/).max(150) });

export function validate(schema, data) {
  const checked = schema.safeParse(data);
  if (checked.success) return checked.data;
  const issue = checked.error.issues[0];
  const label = issue.path.join('.');
  throw new HttpError(400, issue.message.startsWith('Invalid input') && label ? `Check the ${label} field.` : issue.message);
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}