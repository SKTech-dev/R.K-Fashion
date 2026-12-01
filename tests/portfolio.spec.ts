import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const email = 'test-owner@example.com';
const password = 'test-only-studio-password-27';
const collection = { name: 'Winter Study', season: 'Winter Edit', category: 'Outerwear', description: 'A study of modular layers for the coldest part of the year.', image: '/images/collection-03.webp', alt: 'Layered wool tailoring in afternoon light', featured: false, position: 12 };

async function signIn(page: Page) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Admin navigation' })).toBeVisible();
}

test('editorial navigation, campaign carousel, filters, and full-screen photography', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'R.K Fashion', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Instagram' })).toHaveCount(0);
  await expect(page.locator('footer').getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', 'https://www.facebook.com/profile.php?id=100094462506282');
  await expect(page.locator('footer').getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /wa\.me\/94786622684/);
  await expect(page.getByText('Quiet by design.', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Next campaign' }).click();
  await expect(page.getByText('In soft form.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous campaign' }).click();
  await page.getByRole('link', { name: 'Explore Collections' }).click();
  await page.getByRole('button', { name: 'Tailoring', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A Study in Black' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Off Hours', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: /A Study in Black/ }).click();
  await page.getByRole('button', { name: 'View A Study in Black images full screen' }).click();
  const viewer = page.getByRole('dialog', { name: 'Full screen photography' });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByText('The Frame Coat', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await page.getByRole('link', { name: /The Column Blazer/ }).click();
  await expect(page.getByText('Colorways', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Inquire on WhatsApp' })).toHaveAttribute('href', /wa\.me\/94786622684.*The%20Column%20Blazer/);
});

test('mobile navigation opens the filterable lookbook without overflow', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto(`${baseURL}/`);
  await expect(page.locator('.hero img')).toHaveJSProperty('complete', true);
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: /Lookbook/ }).click();
  await expect(page.getByRole('heading', { name: 'Lookbook', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Between Seasons', exact: true }).click();
  await expect(page.locator('.lookbook-grid figure')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.close();
});

test('design inquiry reaches the private inbox and can be marked read', async ({ page }) => {
  await page.goto('/designs/column-blazer');
  await page.getByRole('link', { name: 'Send a studio message' }).click();
  await expect(page.getByText('Design inquiry:')).toBeVisible();
  await page.getByLabel('Your name').fill('Jordan Test');
  await page.getByLabel('Email address').fill('jordan@example.com');
  await page.getByLabel('Message', { exact: true }).fill('Could you share more about the tailoring and sizing?');
  await page.getByRole('button', { name: 'Send Message' }).click();
  await expect(page.getByText('Message received.', { exact: true })).toBeVisible();
  await page.goto('/admin/inquiries');
  await signIn(page);
  await page.getByRole('button', { name: 'Open message from Jordan Test' }).click();
  const dialog = page.getByRole('dialog', { name: 'Message from Jordan Test' });
  await expect(dialog.getByText('Design: The Column Blazer')).toBeVisible();
  await dialog.getByRole('button', { name: 'Mark read', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Mark unread' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  expect((await page.request.get('/api/admin/inquiries')).status()).toBe(401);
});

test('administrator can publish, update, and delete a collection in the dashboard', async ({ page }) => {
  await page.goto('/admin/collections');
  await signIn(page);
  await page.getByRole('button', { name: 'New collection' }).click();
  const form = page.getByRole('dialog', { name: 'New collection' });
  for (const [label, value] of Object.entries({ Name: collection.name, Season: collection.season, Category: collection.category, Description: collection.description, 'Image URL': collection.image, 'Image description': collection.alt })) {
    await form.getByLabel(label, { exact: ['Name', 'Season', 'Category', 'Description'].includes(label) }).fill(value);
  }
  await form.getByRole('button', { name: 'Publish collection' }).click();
  await expect(page.getByRole('row', { name: /Winter Study/ })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Winter Study' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit collection' });
  await editor.getByLabel('Name', { exact: true }).fill('Winter Forms');
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('row', { name: /Winter Forms/ })).toBeVisible();
  const published = await page.request.get('/api/portfolio');
  expect((await published.json()).collections.find((item: { id: string }) => item.id === 'winter-study').name).toBe('Winter Forms');
  await page.getByRole('button', { name: 'Delete Winter Forms' }).click();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByRole('row', { name: /Winter Forms/ })).toHaveCount(0);
});

test('API enforces authentication, validates writes, and protects referenced uploads', async ({ request }) => {
  expect((await request.get('/api/admin/content')).status()).toBe(401);
  expect((await request.get('/server/auth.mjs')).status()).toBe(403);
  expect((await request.post('/api/contact', { headers: { Origin: 'https://example.org' }, data: { name: 'Invalid' } })).status()).toBe(403);
  expect((await request.post('/api/contact', { data: { email: 'not-an-email' } })).status()).toBe(400);
  expect((await request.post('/api/admin/login', { data: { email, password: 'incorrect-password' } })).status()).toBe(401);
  const login = await request.post('/api/admin/login', { data: { email, password } });
  await expect(login).toBeOK();
  expect(login.headers()['set-cookie']).toMatch(/HttpOnly; SameSite=Strict/);

  const bytes = readFileSync(new URL('../public/images/look-01-sm.webp', import.meta.url));
  const added = await request.post('/api/admin/media', { data: bytes, headers: { 'Content-Type': 'image/webp', 'X-File-Name': 'test-photo.webp' } });
  await expect(added).toBeOK();
  const asset = await added.json();
  expect((await request.get(asset.url)).headers()['content-type']).toBe('image/webp');
  const renamed = await request.patch(`/api/admin/media/${asset.id}`, { data: { name: 'Studio Coat Reference' } });
  await expect(renamed).toBeOK();
  expect((await renamed.json()).url).toBe(asset.url);

  const addCollection = await request.post('/api/admin/content/collections', { data: { ...collection, name: 'Test Edition' } });
  await expect(addCollection).toBeOK();
  const edition = await addCollection.json();
  const design = { name: 'Test Coat', collectionId: edition.id, description: 'A coat from the test edition.', material: 'Wool', colors: ['Charcoal'], sizes: ['S', 'M'], images: [{ url: asset.url, alt: 'The test coat' }, { url: '/images/look-01-detail.webp', alt: 'Detail of the coat' }], featured: false, newArrival: true, position: 30 };
  const addDesign = await request.post('/api/admin/content/designs', { data: design });
  await expect(addDesign).toBeOK();
  const { id: designId } = await addDesign.json();
  await expect(await request.put(`/api/admin/content/designs/${designId}`, { data: { ...design, name: 'Test Wool Coat' } })).toBeOK();
  expect((await request.delete(`/api/admin/content/collections/${edition.id}`)).status()).toBe(409);
  expect((await request.delete(`/api/admin/media/${asset.id}`)).status()).toBe(409);
  await expect(await request.delete(`/api/admin/content/designs/${designId}`)).toBeOK();
  await expect(await request.delete(`/api/admin/content/collections/${edition.id}`)).toBeOK();

  for (const [kind, entry] of Object.entries({
    banners: { eyebrow: 'Test edit', headline: 'Autumn.', description: 'An autumn study.', image: asset.url, alt: 'Test banner image', position: 40 },
    gallery: { name: 'In the studio', category: 'Behind the Scenes', image: asset.url, alt: 'Textural coats in the studio', position: 40 },
  })) {
    const created = await request.post(`/api/admin/content/${kind}`, { data: entry });
    await expect(created).toBeOK();
    const { id } = await created.json();
    await expect(await request.put(`/api/admin/content/${kind}/${id}`, { data: { ...entry, position: 41 } })).toBeOK();
    await expect(await request.delete(`/api/admin/content/${kind}/${id}`)).toBeOK();
  }

  const publicContent = await (await request.get('/api/portfolio')).json();
  const updated = { ...publicContent.brand, email: 'hello@example.com', whatsapp: '+44 7700 900000', facebook: 'https://www.facebook.com/example-studio' };
  await expect(await request.put('/api/admin/brand', { data: updated })).toBeOK();
  const { brand } = await (await request.get('/api/portfolio')).json();
  expect(brand.email).toBe(updated.email);
  expect(brand.whatsapp).toBe(updated.whatsapp);
  await expect(await request.put('/api/admin/brand', { data: publicContent.brand })).toBeOK();
  await expect(await request.delete(`/api/admin/media/${asset.id}`)).toBeOK();
  expect((await request.get(asset.url)).status()).toBe(404);
});