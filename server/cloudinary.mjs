import 'dotenv/config';
import { createHash } from 'node:crypto';

const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || '';
const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || '';
const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || '';

export const cloudinaryFolder = (process.env.CLOUDINARY_FOLDER || 'rk-fashion').replace(/^\/+|\/+$/g, '');
export const cloudinaryEnabled = Boolean(cloudName && apiKey && apiSecret);

function sign(params) {
  const payload = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  return createHash('sha1').update(`${payload}${apiSecret}`).digest('hex');
}

export async function uploadToCloudinary(buffer, publicId, { overwrite = false, filename = 'image.webp' } = {}) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const params = {
    folder: cloudinaryFolder,
    overwrite: overwrite ? 'true' : 'false',
    public_id: publicId,
    timestamp,
  };
  const body = new FormData();
  body.set('file', new Blob([buffer], { type: 'image/webp' }), filename);
  body.set('api_key', apiKey);
  body.set('signature', sign(params));
  for (const [key, value] of Object.entries(params)) {
    if (value !== '') body.set(key, value);
  }

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: 'POST',
    body,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.secure_url) {
    throw new Error(data?.error?.message || `Cloudinary upload failed (${response.status})`);
  }
  return {
    url: data.secure_url,
    publicId: data.public_id,
    width: data.width,
    height: data.height,
    bytes: data.bytes,
  };
}

export async function deleteFromCloudinary(publicId) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const params = {
    invalidate: 'true',
    public_id: publicId,
    timestamp,
  };
  const body = new FormData();
  body.set('api_key', apiKey);
  body.set('signature', sign(params));
  for (const [key, value] of Object.entries(params)) {
    body.set(key, value);
  }

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
    method: 'POST',
    body,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || (data?.result !== 'ok' && data?.result !== 'not found')) {
    throw new Error(data?.error?.message || `Cloudinary delete failed (${response.status})`);
  }
}
