// Gateway routes: Menu Manager photos (Step 6H-S). Staff (employee or admin), the same level the old browser rule had.
// The gateway already did: token check, STAFF role check, rate limit, body size and JSON check, timeout, safe errors.
// The browser no longer writes to the menu-images bucket itself:
//   1. it asks for an upload slip (one file name, chosen HERE, valid for a short time) and uploads the shrunk photo with it;
//   2. it asks us to remove an old photo, and WE check that it is one of our files and that no menu item still uses it.
// The bucket itself limits uploads to WebP / JPEG files up to 1 MB (STEP-6H-S-1B.sql).
//
// POST /api/admin-menu-photo-upload-slip  body: ext ("webp" or "jpg")  -> 200 { ok, path, token, url }
// POST /api/admin-menu-photo-remove       body: url                    -> 200 { ok, removed }
import { randomBytes } from 'node:crypto';
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const BUCKET = 'menu-images';
const MARKER = `/storage/v1/object/public/${BUCKET}/`;

export function adminMenuPhotoRoutes(getClient: () => any): RouteDef[] {
  const common = {
    method: 'POST' as const,
    access: 'staff' as const,
    timeoutMs: 9000,
    maxBodyBytes: 2000,
    rateLimit: { max: 30, windowSeconds: 60 },
  };
  return [
    { ...common, path: '/admin-menu-photo-upload-slip', handle: (ctx) => uploadSlip(ctx, getClient()) },
    { ...common, path: '/admin-menu-photo-remove', handle: (ctx) => removePhoto(ctx, getClient()) },
  ];
}

function bad(message: string, code: string): never {
  throw new HttpError(400, message, code);
}

// The file name inside the bucket for one of OUR picture links. Anything else (bundled /assets/ pictures, other sites, odd names) gives ''.
function bucketPathFromUrl(url: string): string {
  const at = url.indexOf(MARKER);
  if (at === -1) return '';
  const raw = url.slice(at + MARKER.length).split('?')[0].split('#')[0];
  let path = '';
  try { path = decodeURIComponent(raw); } catch { return ''; }
  return /^[A-Za-z0-9_.-]+$/.test(path) && !path.startsWith('.') ? path : '';
}

async function uploadSlip(ctx: RouteContext, db: any): Promise<RouteResult> {
  const ext = ctx.body.ext;
  if (ext !== 'webp' && ext !== 'jpg') bad('The photo must be a WebP or JPG file.', 'invalid_ext');
  // The name is chosen here, never by the browser: it cannot pick an existing name and overwrite someone else's photo.
  const path = `${randomBytes(8).toString('hex')}_${Date.now()}.${ext}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token) {
    console.error('admin-menu-photo: upload slip failed:', error?.message);
    throw new HttpError(500, 'The photo could not be prepared for upload. Nothing was changed. Please try again.', 'photo_slip_failed');
  }
  const url = db.storage.from(BUCKET).getPublicUrl(path)?.data?.publicUrl;
  if (!url) throw new HttpError(500, 'The photo could not be prepared for upload. Nothing was changed. Please try again.', 'photo_slip_failed');
  return { status: 200, body: { ok: true, path, token: data.token, url } };
}

async function removePhoto(ctx: RouteContext, db: any): Promise<RouteResult> {
  const url = ctx.body.url;
  if (typeof url !== 'string' || !url || url.length > 600) bad('The photo link is not valid.', 'invalid_url');
  const path = bucketPathFromUrl(url as string);
  if (!path) return { status: 200, body: { ok: true, removed: false } }; // not one of our files: never touched
  // Keep the file if any menu item still points at it, or if we cannot tell (a failed check never deletes).
  const { data: stillUsed, error: checkError } = await db.from('menu_items').select('id').like('image_url', `%/${BUCKET}/${path}%`).limit(1);
  if (checkError || (stillUsed && stillUsed.length > 0)) return { status: 200, body: { ok: true, removed: false } };
  const { error } = await db.storage.from(BUCKET).remove([path]);
  if (error) {
    console.error('admin-menu-photo: remove failed:', error.message);
    throw new HttpError(500, 'The old photo could not be removed. Nothing else was changed.', 'photo_remove_failed');
  }
  return { status: 200, body: { ok: true, removed: true } };
}
