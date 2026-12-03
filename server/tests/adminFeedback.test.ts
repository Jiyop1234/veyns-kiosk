// Tests for the Feedback manager gateway routes (Step 6J).
// Run from the project root:  npx tsx --test server/tests/adminFeedback.test.ts
// Fake database / storage client and fake identity lookup: no network, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../gateway/gateway.js';
import { adminFeedbackRoutes } from '../routes/adminFeedback.js';
import type { Identity } from '../gateway/types.js';

const TOKENS: Record<string, Identity> = {
  'customer-token': { userId: 'u-customer', role: 'regular' },
  'employee-token': { userId: 'u-employee', role: 'employee' },
  'admin-token': { userId: 'u-admin', role: 'admin' },
};
const resolveIdentity = async (token: string) => TOKENS[token] || null;

const POST = '11111111-1111-4111-8111-111111111111';
const REPLY = '22222222-2222-4222-8222-222222222222';

type Reply = { data: any; error: any };

function harness(opts: { rpc?: (fn: string, args: any) => Reply; removeError?: any } = {}) {
  const calls: { kind: string; args: any[] }[] = [];
  const client = {
    rpc: async (fn: string, args: any) => {
      calls.push({ kind: 'rpc', args: [fn, args] });
      if (opts.rpc) return opts.rpc(fn, args);
      const data: Record<string, any> = {
        admin_feedback_set_status_for: 'hidden',
        admin_feedback_reply_save_for: { id: REPLY, body: 'Thanks!', created_at: 't1', updated_at: 't2' },
        admin_feedback_reply_delete_for: null,
        admin_feedback_post_delete_for: ['posts/p1/a.jpg', 'posts/p1/b.png'],
        admin_feedback_orphans_for: [{ name: 'posts/x/o1.jpg' }, 'posts/x/o2.webp'],
      };
      return { data: data[fn] ?? null, error: null };
    },
    storage: {
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          calls.push({ kind: 'remove', args: [bucket, paths] });
          return { data: null, error: opts.removeError || null };
        },
      }),
    },
  };
  const gateway = createGateway({ routes: adminFeedbackRoutes(() => client), resolveIdentity, log: () => {} });
  return { gateway, calls };
}

function post(g: (req: any, res: any) => Promise<void>, path: string, token: string | null, body: any, method = 'POST') {
  const headers: Record<string, string> = { 'x-forwarded-for': '1.1.1.1' };
  if (token) headers.authorization = 'Bearer ' + token;
  const req = { method, url: '/api/' + path, headers, body };
  const out: { status: number; body: any } = { status: 0, body: undefined };
  const res = { setHeader() {}, status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; } };
  return g(req, res).then(() => out);
}

const BODIES: Record<string, any> = {
  'admin-feedback-set-status': { postId: POST, status: 'hidden' },
  'admin-feedback-reply-save': { postId: POST, body: 'Thanks!' },
  'admin-feedback-reply-delete': { replyId: REPLY },
  'admin-feedback-post-delete': { postId: POST },
  'admin-feedback-clean-orphans': {},
};
const PATHS = Object.keys(BODIES);

test('who may call: no token 401, customer 403, GET 405; nothing is touched', async () => {
  const h = harness();
  for (const p of PATHS) {
    assert.equal((await post(h.gateway, p, null, BODIES[p])).status, 401);
    assert.equal((await post(h.gateway, p, 'customer-token', BODIES[p])).status, 403);
    assert.equal((await post(h.gateway, p, 'admin-token', undefined, 'GET')).status, 405);
  }
  assert.equal(h.calls.length, 0);
});

test('staff: an employee and an admin may both use every route', async () => {
  for (const token of ['employee-token', 'admin-token']) {
    const h = harness();
    for (const p of PATHS) assert.equal((await post(h.gateway, p, token, BODIES[p])).status, 200, p);
  }
});

test('the user id comes from the token, never from the body', async () => {
  const h = harness();
  for (const p of PATHS) await post(h.gateway, p, 'employee-token', { ...BODIES[p], p_uid: 'u-evil', uid: 'u-evil' });
  const rpcs = h.calls.filter((c) => c.kind === 'rpc');
  assert.equal(rpcs.length, PATHS.length);
  for (const c of rpcs) assert.equal(c.args[1].p_uid, 'u-employee');
});

test('status: only published, pending or hidden; clean arguments reach the database', async () => {
  const h = harness();
  const ok = await post(h.gateway, 'admin-feedback-set-status', 'admin-token', { postId: ' ' + POST + ' ', status: 'hidden' });
  assert.deepEqual(ok.body, { ok: true, status: 'hidden' });
  assert.deepEqual(h.calls[0].args, ['admin_feedback_set_status_for', { p_uid: 'u-admin', p_post_id: POST, p_status: 'hidden' }]);
  for (const status of ['deleted', 'HIDDEN', '', null, 5]) {
    const r = await post(h.gateway, 'admin-feedback-set-status', 'admin-token', { postId: POST, status });
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'invalid_status');
  }
  const noPost = await post(h.gateway, 'admin-feedback-set-status', 'admin-token', { postId: 'abc', status: 'hidden' });
  assert.equal(noPost.body.code, 'invalid_post');
  assert.equal(h.calls.length, 1);
});

test('reply save: a new reply and an edit send the right arguments; bad input is refused first', async () => {
  const h = harness();
  const created = await post(h.gateway, 'admin-feedback-reply-save', 'admin-token', { postId: POST, body: '  Thank you!  ' });
  assert.equal(created.status, 200);
  assert.equal(created.body.reply.id, REPLY);
  assert.deepEqual(h.calls[0].args, ['admin_feedback_reply_save_for', { p_uid: 'u-admin', p_post_id: POST, p_reply_id: null, p_body: 'Thank you!' }]);
  await post(h.gateway, 'admin-feedback-reply-save', 'admin-token', { postId: POST, replyId: REPLY, body: 'Edited' });
  assert.equal(h.calls[1].args[1].p_reply_id, REPLY);
  const before = h.calls.length;
  const bad: [any, string][] = [
    [{ postId: POST, body: '   ' }, 'invalid_body'],
    [{ postId: POST }, 'invalid_body'],
    [{ postId: POST, body: 'x'.repeat(1001) }, 'invalid_body'],
    [{ postId: POST, body: 5 }, 'invalid_body'],
    [{ postId: 'nope', body: 'hi' }, 'invalid_post'],
    [{ postId: POST, replyId: 'nope', body: 'hi' }, 'invalid_reply'],
  ];
  for (const [body, code] of bad) {
    const r = await post(h.gateway, 'admin-feedback-reply-save', 'admin-token', body);
    assert.equal(r.status, 400, code);
    assert.equal(r.body.code, code);
  }
  assert.equal(h.calls.length, before);
});

test('reply delete needs a valid reply id', async () => {
  const h = harness();
  assert.equal((await post(h.gateway, 'admin-feedback-reply-delete', 'admin-token', { replyId: REPLY })).status, 200);
  const r = await post(h.gateway, 'admin-feedback-reply-delete', 'admin-token', { replyId: 'x' });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'invalid_reply');
  assert.equal(h.calls.length, 1);
});

test('post delete: the row goes first, then only safe photo files are removed from feedback-images', async () => {
  const h = harness();
  const r = await post(h.gateway, 'admin-feedback-post-delete', 'admin-token', { postId: POST });
  assert.deepEqual(r.body, { ok: true, filesRemoved: true });
  assert.deepEqual(h.calls.map((c) => c.kind), ['rpc', 'remove']);
  assert.deepEqual(h.calls[1].args, ['feedback-images', ['posts/p1/a.jpg', 'posts/p1/b.png']]);
  // odd file names coming back are never removed
  const odd = harness({ rpc: () => ({ data: ['../secret.jpg', '/abs.jpg', 'a b.jpg', '.hidden', 'ok/file.jpg'], error: null }) });
  await post(odd.gateway, 'admin-feedback-post-delete', 'admin-token', { postId: POST });
  assert.deepEqual(odd.calls[1].args[1], ['ok/file.jpg']);
  // no photos: storage is not called
  const none = harness({ rpc: () => ({ data: [], error: null }) });
  assert.equal((await post(none.gateway, 'admin-feedback-post-delete', 'admin-token', { postId: POST })).status, 200);
  assert.equal(none.calls.filter((c) => c.kind === 'remove').length, 0);
});

test('post delete: a file-removal failure never undoes the delete; a database failure removes no files', async () => {
  const f = harness({ removeError: { message: 'bucket host 10.0.0.1 down' } });
  const r = await post(f.gateway, 'admin-feedback-post-delete', 'admin-token', { postId: POST });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, filesRemoved: false });
  assert.ok(!JSON.stringify(r.body).includes('10.0.0.1'));
  const d = harness({ rpc: () => ({ data: null, error: { code: 'P0002', message: 'This feedback post no longer exists.' } }) });
  const gone = await post(d.gateway, 'admin-feedback-post-delete', 'admin-token', { postId: POST });
  assert.equal(gone.status, 404);
  assert.equal(d.calls.filter((c) => c.kind === 'remove').length, 0);
});

test('clean orphans: removes the listed unused uploads (names or objects), skips odd names, none found is fine', async () => {
  const h = harness();
  const r = await post(h.gateway, 'admin-feedback-clean-orphans', 'admin-token', {});
  assert.deepEqual(r.body, { ok: true, found: 2, removed: 2 });
  assert.deepEqual(h.calls[1].args, ['feedback-images', ['posts/x/o1.jpg', 'posts/x/o2.webp']]);
  const none = harness({ rpc: () => ({ data: [], error: null }) });
  assert.deepEqual((await post(none.gateway, 'admin-feedback-clean-orphans', 'admin-token', {})).body, { ok: true, found: 0, removed: 0 });
  assert.equal(none.calls.filter((c) => c.kind === 'remove').length, 0);
  const odd = harness({ rpc: () => ({ data: [{ name: '../x.jpg' }, { name: 'ok/a.jpg' }, null], error: null }) });
  await post(odd.gateway, 'admin-feedback-clean-orphans', 'admin-token', {});
  assert.deepEqual(odd.calls[1].args[1], ['ok/a.jpg']);
  const fail = harness({ removeError: { message: 'host 10.0.0.1' } });
  const f = await post(fail.gateway, 'admin-feedback-clean-orphans', 'admin-token', {});
  assert.equal(f.status, 500);
  assert.equal(f.body.code, 'orphan_remove_failed');
  assert.ok(!JSON.stringify(f.body).includes('10.0.0.1'));
});

test('database answers: readable messages kept, not found 404, forbidden 403, signed out 401, raw details hidden', async () => {
  const run = async (path: string, error: any) => {
    const h = harness({ rpc: () => ({ data: null, error }) });
    return post(h.gateway, path, 'admin-token', BODIES[path]);
  };
  const S = 'admin-feedback-reply-save';
  const dup = await run(S, { code: '23505', message: 'Another staff member already replied. Reload the list.' });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'reply_exists');
  assert.ok(JSON.stringify(dup.body).includes('already replied'));
  const len = await run(S, { code: '22023', message: 'The reply must be 1 to 1000 characters.' });
  assert.equal(len.status, 400);
  assert.ok(JSON.stringify(len.body).includes('1 to 1000'));
  const rawDup = await run(S, { code: '23505', message: 'duplicate key value violates unique constraint "feedback_replies_post_id_key"' });
  assert.equal(rawDup.status, 400);
  assert.ok(!JSON.stringify(rawDup.body).includes('feedback_replies_post_id_key'));
  assert.equal((await run(S, { code: 'P0002', message: 'This reply no longer exists. Reload the list.' })).status, 404);
  assert.equal((await run(S, { code: '42501', message: 'Unauthorized' })).status, 403);
  assert.equal((await run(S, { code: '28000', message: 'not signed in' })).status, 401);
  const generic = await run(S, { code: 'XX000', message: 'connection to server at 10.0.0.1 failed' });
  assert.equal(generic.status, 500);
  assert.equal(generic.body.code, 'feedback_failed');
  assert.ok(!JSON.stringify(generic.body).includes('10.0.0.1'));
});

test('rate limit: the 61st call in a minute is 429', async () => {
  const h = harness();
  let last = 0;
  for (let i = 0; i < 61; i++) last = (await post(h.gateway, 'admin-feedback-reply-delete', 'admin-token', { replyId: 'x' })).status;
  assert.equal(last, 429);
});
