// VEYNS Admin, Feedback manager: browser helper for the feedback gateway routes (Step 6J).
// Same style as admin-menu-api.ts: the staff member's session token goes in the Authorization header;
// the server takes the user id from the token, never from the body. The messages come from the server and are shown as they are.

import { supabase } from '@/lib/supabase';

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

async function callRoute(path: string, payload: Record<string, unknown>): Promise<{ ok: true; body: any } | { ok: false; error: string }> {
  try {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess?.session?.access_token;
    if (!token) return { ok: false, error: 'Your session expired. Please sign in again.' };
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null);
    if (!body) return { ok: false, error: res.status === 404 ? `The feedback service (${path}) is not deployed.` : 'Unexpected response from the feedback service.' };
    if (!res.ok || !body.ok) return { ok: false, error: body.error || 'Request failed.' };
    return { ok: true, body };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

export type FeedbackReplyRow = { id: string; body: string; created_at: string; updated_at: string };

export async function setFeedbackStatus(postId: string, status: 'published' | 'pending' | 'hidden'): Promise<Result<{ status: string }>> {
  const r = await callRoute('/api/admin-feedback-set-status', { postId, status });
  return r.ok ? { ok: true, status: r.body.status } : r;
}

// replyId = null creates the official reply; a reply id updates it.
export async function saveFeedbackReply(postId: string, replyId: string | null, body: string): Promise<Result<{ reply: FeedbackReplyRow }>> {
  const r = await callRoute('/api/admin-feedback-reply-save', { postId, replyId, body });
  return r.ok ? { ok: true, reply: r.body.reply } : r;
}

export async function deleteFeedbackReply(replyId: string): Promise<Result<{}>> {
  const r = await callRoute('/api/admin-feedback-reply-delete', { replyId });
  return r.ok ? { ok: true } : r;
}

export async function deleteFeedbackPost(postId: string): Promise<Result<{ filesRemoved: boolean }>> {
  const r = await callRoute('/api/admin-feedback-post-delete', { postId });
  return r.ok ? { ok: true, filesRemoved: r.body.filesRemoved !== false } : r;
}

export async function cleanFeedbackOrphans(): Promise<Result<{ found: number; removed: number }>> {
  const r = await callRoute('/api/admin-feedback-clean-orphans', {});
  return r.ok ? { ok: true, found: Number(r.body.found) || 0, removed: Number(r.body.removed) || 0 } : r;
}
