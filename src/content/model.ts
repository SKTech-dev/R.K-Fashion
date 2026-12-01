export type ImageEntry = { url: string; alt: string };

type Entry = { id: string; position: number };

export type Banner = Entry & {
  eyebrow: string;
  headline: string;
  description: string;
  image: string;
  alt: string;
};

export type Collection = Entry & {
  name: string;
  season: string;
  category: string;
  description: string;
  image: string;
  alt: string;
  featured: boolean;
};

export type Design = Entry & {
  name: string;
  collectionId: string;
  description: string;
  material: string;
  colors: string[];
  sizes: string[];
  images: ImageEntry[];
  featured: boolean;
  newArrival: boolean;
};

export type GalleryEntry = Entry & {
  name: string;
  category: string;
  image: string;
  alt: string;
};

export type Brand = {
  name: string;
  label: string;
  tagline: string;
  description: string;
  storyTitle: string;
  storyIntro: string;
  history: string;
  mission: string;
  vision: string;
  philosophy: string;
  principles: string[];
  storyImage: string;
  storyAlt: string;
  email: string;
  location: string;
  facebook: string;
  instagram: string;
  whatsapp: string;
  campaignUrl: string;
};

export type Portfolio = {
  brand: Brand;
  banners: Banner[];
  collections: Collection[];
  designs: Design[];
  gallery: GalleryEntry[];
};

export type ContentKind = Exclude<keyof Portfolio, 'brand'>;
export type AdminUser = { email: string; role: 'admin' };
export type Media = { id: string; name: string; url: string; width: number; height: number; bytes: number; createdAt: string };
export type Inquiry = { id: string; name: string; email: string; message: string; design: string; read: boolean; receivedAt: string };
export type Overview = {
  collections: number; designs: number; gallery: number; unread: number; inquiries: number;
  views: { day: string; views: number }[];
};