// Gateway routes: Feedback manager writes (Step 6J). Staff (employee or admin), the same level the old browser rules had.
// The gateway already did: token check, STAFF role check, rate limit, body size and JSON check, timeout, safe errors.
// These routes only check the shape of the input and call the service-only database functions from 6J-1A.
// The user id comes from the verified token, NEVER from the request body. The database holds the final rules
// (status list, reply 1 to 1000 characters, one reply per post). Photo FILES (storage bucket feedback-images) are removed here, with the
// service key, only AFTER the database row is gone, so a failure can never lose a post.
//
// POST /api/admin-feedback-set-status    body: postId, status ("published" | "pending" | "hidden")  -> 200 { ok, status }
// POST /api/admin-feedback-reply-save    body: postId, replyId? (edit), body                          -> 200 { ok, reply }
// POST /api/admin-feedback-reply-delete  body: replyId                                                -> 200 { ok }
// POST /api/admin-feedback-post-delete   body: postId                                                 -> 200 { ok, filesRemoved }
// POST /api/admin-feedback-clean-orphans body: (none)                                                 -> 200 { ok, found, removed }
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const BUCKET = 'feedback-images';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['published', 'pending', 'hidden'];
const MAX_REPLY = 1000;
const MAX_ORPHANS_PER_CALL = 500;

export function adminFeedbackRoutes(getClient: () => any): RouteDef[] {
  const common = {
    method: 'POST' as const,
    access: 'staff' as const,
    timeoutMs: 9000,
    maxBodyBytes: 8000,
    rateLimit: { max: 60, windowSeconds: 60 },
  };
  return [
    { ...common, path: '/admin-feedback-set-status', handle: (ctx) => setStatus(ctx, getClient()) },
    { ...common, path: '/admin-feedback-reply-save', handle: (ctx) => saveReply(ctx, getClient()) },
    { ...common, path: '/admin-feedback-reply-delete', handle: (ctx) => deleteReply(ctx, getClient()) },
    { ...common, path: '/admin-feedback-post-delete', handle: (ctx) => deletePost(ctx, getClient()) },
    { ...common, path: '/admin-feedback-clean-orphans', handle: (ctx) => cleanOrphans(ctx, getClient()) },
  ];
}

function bad(message: string, code: string): never {
  throw new HttpError(400, message, code);
}

function readUuid(value: unknown, message: string, code: string): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!UUID.test(v)) bad(message, code);
  return v;
}

// A storage file name we are willing to remove: letters, digits, "_", ".", "-" and "/" between parts; never "..", never a leading "/" or ".".
function safePath(value: unknown): string {
  if (typeof value !== 'string' || value.length > 300) return '';
  if (!/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/.test(value) || value.startsWith('.') || value.includes('..')) return '';
  return value;
}

// Turns a database refusal into a safe answer. The functions raise short readable messages (passed on);
// raw database wording and anything unexpected is not shown.
function fail(error: any, what: string): never {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  if (code === '28000') throw new HttpError(401, 'Please sign in again.', 'not_signed_in');
  if (code === '42501' || /unauthori[sz]ed|permission denied|not authori[sz]ed/i.test(msg)) {
    console.error('admin-feedback: refused by the database:', code, msg);
    throw new HttpError(403, 'Only staff can moderate feedback.', 'forbidden');
  }
  if (code === 'P0002') throw new HttpError(404, msg.slice(0, 200) || 'This feedback no longer exists.', 'feedback_not_found');
  if (['22023', '23505'].includes(code) && msg && !/^duplicate key|violates/i.test(msg)) {
    throw new HttpError(code === '23505' ? 409 : 400, msg.slice(0, 300), code === '23505' ? 'reply_exists' : 'feedback_rejected');
  }
  if (['P0001', '22023', '22P02', '22003', '23514', '23502', '23503', '23505'].includes(code)) {
    console.error('admin-feedback: rejected:', code, msg);
    throw new HttpError(400, 'The values were not accepted. Check the reply (1 to 1000 characters) and the status, then try again.', 'feedback_rejected');
  }
  console.error('admin-feedback: database error:', code, msg);
  throw new HttpError(500, `${what} Nothing was changed. Please try again.`, 'feedback_failed');
}

async function setStatus(ctx: RouteContext, db: any): Promise<RouteResult> {
  const postId = readUuid(ctx.body.postId, 'Choose the feedback post.', 'invalid_post');
  const status = ctx.body.status;
  if (typeof status !== 'string' || !STATUSES.includes(status)) bad('The status must be published, pending or hidden.', 'invalid_status');
  const { data, error } = await db.rpc('admin_feedback_set_status_for', { p_uid: ctx.identity!.userId, p_post_id: postId, p_status: status });
  if (error) fail(error, 'The status could not be changed.');
  return { status: 200, body: { ok: true, status: data } };
}

async function saveReply(ctx: RouteContext, db: any): Promise<RouteResult> {
  const postId = readUuid(ctx.body.postId, 'Choose the feedback post.', 'invalid_post');
  const replyId = ctx.body.replyId === undefined || ctx.body.replyId === null || ctx.body.replyId === ''
    ? null
    : readUuid(ctx.body.replyId, 'The reply is not valid.', 'invalid_reply');
  const raw = ctx.body.body;
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) bad('Write a reply first.', 'invalid_body');
  if (text.length > MAX_REPLY) bad(`The reply is limited to ${MAX_REPLY} characters.`, 'invalid_body');
  const { data, error } = await db.rpc('admin_feedback_reply_save_for', { p_uid: ctx.identity!.userId, p_post_id: postId, p_reply_id: replyId, p_body: text });
  if (error) fail(error, 'The reply could not be saved.');
  return { status: 200, body: { ok: true, reply: data } };
}

async function deleteReply(ctx: RouteContext, db: any): Promise<RouteResult> {
  const replyId = readUuid(ctx.body.replyId, 'Choose the reply to delete.', 'invalid_reply');
  const { error } = await db.rpc('admin_feedback_reply_delete_for', { p_uid: ctx.identity!.userId, p_reply_id: replyId });
  if (error) fail(error, 'The reply could not be deleted.');
  return { status: 200, body: { ok: true } };
}

async function deletePost(ctx: RouteContext, db: any): Promise<RouteResult> {
  const postId = readUuid(ctx.body.postId, 'Choose the feedback post.', 'invalid_post');
  const { data, error } = await db.rpc('admin_feedback_post_delete_for', { p_uid: ctx.identity!.userId, p_post_id: postId });
  if (error) fail(error, 'The post could not be deleted.');
  // The row is gone. Now remove its photo files. A failure here never undoes the delete (the orphan clean-up finds leftovers later).
  const paths = (Array.isArray(data) ? data : []).map(safePath).filter(Boolean);
  let filesRemoved = true;
  if (paths.length) {
    const { error: rmError } = await db.storage.from(BUCKET).remove(paths);
    if (rmError) {
      filesRemoved = false;
      console.error('admin-feedback: post deleted but its photo files were not removed:', rmError.message);
    }
  }
  return { status: 200, body: { ok: true, filesRemoved } };
}

async function cleanOrphans(ctx: RouteContext, db: any): Promise<RouteResult> {
  const { data, error } = await db.rpc('admin_feedback_orphans_for', { p_uid: ctx.identity!.userId });
  if (error) fail(error, 'The unused uploads could not be checked.');
  const names = (Array.isArray(data) ? data : [])
    .map((d: any) => safePath(typeof d === 'string' ? d : d?.name))
    .filter(Boolean)
    .slice(0, MAX_ORPHANS_PER_CALL);
  if (names.length === 0) return { status: 200, body: { ok: true, found: 0, removed: 0 } };
  const { error: rmError } = await db.storage.from(BUCKET).remove(names);
  if (rmError) {
    console.error('admin-feedback: orphan clean-up failed:', rmError.message);
    throw new HttpError(500, 'Some unused uploads could not be removed. Please try again.', 'orphan_remove_failed');
  }
  return { status: 200, body: { ok: true, found: names.length, removed: names.length } };
}
