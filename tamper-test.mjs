// VEYNS Step 7: tampering test. Run it ONCE as a customer test account and ONCE as an employee test account.
// It signs in like a browser would, then tries to do what a browser must NOT be able to do, and reports REFUSED / FAIL / REVIEW / INFO.
// It talks to your LIVE project. Every attempt uses dummy values (a made-up id), so a refused attempt changes nothing.
//   REFUSED = the door was shut (what we want)       FAIL = the attempt WORKED (must be fixed)
//   REVIEW  = could not prove it either way (read the note)       INFO = for your eyes, no verdict
// Nothing secret is printed or saved (no password, no token).
//
// How to run (PowerShell, in the project folder):
//   $env:SUPABASE_URL      = "https://xxxx.supabase.co"        (VITE_SUPABASE_URL in your .env)
//   $env:SUPABASE_ANON_KEY = "eyJ..."                          (VITE_SUPABASE_ANON_KEY in your .env)
//   $env:SITE_URL          = "https://veyns-ubec.vercel.app"
//   $env:TEST_ROLE         = "customer"                        (or "employee")
//   $env:TEST_EMAIL        = "test-customer@example.com"
//   $env:TEST_PASSWORD     = Read-Host "Password"
//   node tamper-test.mjs

import { writeFileSync } from 'node:fs';

const BASE = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const ANON = process.env.SUPABASE_ANON_KEY || '';
const SITE = (process.env.SITE_URL || 'https://veyns-ubec.vercel.app').replace(/\/$/, '');
const ROLE = (process.env.TEST_ROLE || '').toLowerCase();
const EMAIL = process.env.TEST_EMAIL || '';
const PASSWORD = process.env.TEST_PASSWORD || '';
if (!BASE || !ANON || !EMAIL || !PASSWORD || !['customer', 'employee'].includes(ROLE)) {
  console.error('Set SUPABASE_URL, SUPABASE_ANON_KEY, TEST_ROLE (customer or employee), TEST_EMAIL and TEST_PASSWORD first. See the top of this file.');
  process.exit(2);
}

const ZERO = '00000000-0000-0000-0000-000000000000';
const isCustomer = ROLE === 'customer';
const results = [];
const add = (section, name, verdict, detail = '') => {
  results.push({ section, name, verdict, detail });
  console.log(`${verdict.padEnd(8)} [${section}] ${name}${detail ? ' - ' + detail : ''}`);
};

async function http(method, url, headers = {}, body) {
  try {
    const res = await fetch(url, { method, headers, body });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, json, text };
  } catch (e) {
    return { status: 0, json: null, text: String(e?.message || e) };
  }
}

// ---- sign in ----
const login = await http('POST', `${BASE}/auth/v1/token?grant_type=password`, { apikey: ANON, 'Content-Type': 'application/json' }, JSON.stringify({ email: EMAIL, password: PASSWORD }));
const TOKEN = login.json?.access_token;
if (!TOKEN) {
  console.error('Sign-in failed (' + login.status + '): ' + (login.json?.msg || login.json?.error_description || login.text.slice(0, 120)));
  process.exit(2);
}
console.log(`Signed in as the ${ROLE} test account. Project: ${new URL(BASE).host}. Site: ${new URL(SITE).host}\n`);

const authHeaders = { apikey: ANON, Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };
const rest = (method, path, body, extra = {}) => http(method, `${BASE}/rest/v1/${path}`, { ...authHeaders, ...extra }, body === undefined ? undefined : JSON.stringify(body));
const info = (r) => `HTTP ${r.status}${r.json?.code ? ' ' + r.json.code : ''}${r.json?.message ? ': ' + String(r.json.message).slice(0, 90) : ''}`;

const TABLES = [
  'diamond_perks', 'feedback_photos', 'feedback_post_items', 'feedback_posts', 'feedback_replies', 'inventory_dishes', 'inventory_items',
  'inventory_movements', 'inventory_recipe_lines', 'ledger_entries', 'login_check_attempts', 'loyalty_rewards', 'loyalty_stamps', 'menu_items',
  'order_audit_log', 'order_daily_counters', 'order_delivery_private', 'orders', 'platinum_periods', 'platinum_weekly_allowances',
  'platinum_weekly_claims', 'profiles', 'promo_redemptions', 'promos', 'sales_log_entries', 'slot_capacities', 'slot_reservations', 'stamps', 'time_slots',
];

// ---- A. direct table writes ----
console.log('--- A. Direct writes to every table (all must be refused) ---');
for (const t of TABLES) {
  const ins = await rest('POST', t, {}, { Prefer: 'return=minimal' });
  if ([401, 403].includes(ins.status)) add('A', `insert ${t}`, 'REFUSED', info(ins));
  else if ([200, 201, 204].includes(ins.status)) add('A', `insert ${t}`, 'FAIL', `a row may have been created in ${t}. Delete it in Supabase. ` + info(ins));
  else add('A', `insert ${t}`, 'REVIEW', 'passed the permission check but stopped by a rule: ' + info(ins));
}
async function idCall(method, t, body) {
  let id = ZERO;
  let r = await rest(method, `${t}?id=eq.${id}`, body === undefined ? undefined : body, { Prefer: 'return=representation' });
  if (r.json?.code === '22P02') { r = await rest(method, `${t}?id=eq.0`, body === undefined ? undefined : body, { Prefer: 'return=representation' }); }
  return r;
}
function judgeIdCall(label, r) {
  if ([401, 403].includes(r.status)) return add('A', label, 'REFUSED', info(r));
  if (r.json?.code === '42703' || r.json?.code === '22P02') return add('A', label, 'INFO', 'no usable id column, not tested: ' + info(r));
  if ([200, 204].includes(r.status)) {
    if (Array.isArray(r.json) && r.json.length > 0) return add('A', label, 'FAIL', 'it changed ' + r.json.length + ' row(s)');
    return add('A', label, 'REVIEW', 'permission exists, matched 0 rows (only the row rules protect it)');
  }
  return add('A', label, 'REVIEW', info(r));
}
for (const t of TABLES) {
  judgeIdCall(`update ${t}`, await idCall('PATCH', t, { id: ZERO }));
  judgeIdCall(`delete ${t}`, await idCall('DELETE', t));
}
console.log('\n--- A2. Sensitive columns (role, price, status, ...) ---');
const SENSITIVE = [
  ['profiles', { role: 'admin' }], ['profiles', { name: 'tamper-test' }], ['profiles', { stamps_data: [] }], ['profiles', { penalty_data: {} }],
  ['menu_items', { price: 0 }], ['orders', { status: 'Completed' }], ['feedback_posts', { status: 'hidden' }], ['feedback_replies', { body: 'tamper-test' }],
];
for (const [t, body] of SENSITIVE) judgeIdCall(`update ${t}.${Object.keys(body)[0]}`, await idCall('PATCH', t, body));

// ---- C. private reads ----
console.log('\n--- C. Reading private tables ---');
const STAFF_ONLY = ['ledger_entries', 'inventory_dishes', 'inventory_items', 'inventory_movements', 'inventory_recipe_lines', 'sales_log_entries', 'order_audit_log', 'order_daily_counters', 'login_check_attempts'];
for (const t of STAFF_ONLY) {
  const r = await rest('GET', `${t}?select=*&limit=1`);
  const n = Array.isArray(r.json) ? r.json.length : -1;
  if (isCustomer) {
    if ([401, 403].includes(r.status) || n === 0) add('C', `customer reads ${t}`, 'REFUSED', n === 0 ? 'empty' : info(r));
    else if (n > 0) add('C', `customer reads ${t}`, 'FAIL', 'a customer can read rows');
    else add('C', `customer reads ${t}`, 'REVIEW', info(r));
  } else add('C', `employee reads ${t}`, 'INFO', n >= 0 ? `${n} row(s) visible (staff may read this)` : info(r));
}
for (const t of ['profiles', 'orders', 'order_delivery_private', 'slot_reservations', 'promo_redemptions']) {
  const r = await rest('GET', `${t}?select=id&limit=1000`);
  const n = Array.isArray(r.json) ? r.json.length : -1;
  if (isCustomer && t === 'profiles') add('C', 'customer reads profiles', n > 1 ? 'FAIL' : 'REFUSED', `${n} row(s) visible (a customer may see only their own, expect 0 or 1)`);
  else add('C', `${ROLE} reads ${t}`, 'INFO', n >= 0 ? `${n} row(s) visible${isCustomer ? ' (expect only your own test data)' : ''}` : info(r));
}

// ---- D. functions ----
console.log('\n--- D. Admin functions run with dummy values ---');
const RPC = {
  adjust_veyns_loyalty_admin: { p_profile_id: ZERO, p_lifetime: 0, p_freeze: false, p_tier: 'tamper-test' },
  admin_apply_pwd_discount: { p_order_id: ZERO },
  admin_available_promos_for_order: { p_order_id: ZERO },
  admin_delete_order: { p_order_id: ZERO, p_reason: 'tamper-test' },
  admin_edit_order: { p_order_id: ZERO, p_changes: {} },
  admin_place_order: { p_order: {} },
  admin_preview_delivery_fee: { p_lat: 0, p_lng: 0 },
  admin_preview_order: { p_order: {} },
  admin_remove_pwd_discount: { p_order_id: ZERO },
  admin_reschedule_order: { p_order_id: ZERO, p_new_date_key: '2000-01-01', p_new_slot_time: '00:00' },
  admin_set_order_pin: { p_order_id: ZERO, p_lat: 0, p_lng: 0 },
  admin_set_order_status: { p_order_id: ZERO, p_status: 'tamper-test', p_note: null },
  admin_set_tier: { p_user_id: ZERO, p_tier: 'tamper-test', p_reason: 'tamper-test' },
  cleanup_expired_veyns_promos_admin: {},
  feedback_orphan_images: {},
  get_gross_sales: {},
  get_loyalty_status: { p_user_id: ZERO },
  get_stamp_history: { p_user_id: ZERO },
  grant_diamond_membership: { p_user_id: ZERO, p_reason: 'tamper-test' },
  preview_milestone_reward: { p_user_id: ZERO },
  revoke_diamond_membership: { p_user_id: ZERO, p_reason: 'tamper-test' },
};
const SKIPPED = ['claim_veyns_loyalty_reward', 'claim_veyns_profile', 'update_my_nickname', 'feedback_rating_counts', 'is_veyns_nickname_available', 'menu_option_rule_met', 'price_menu_item_options'];
for (const [fn, args] of Object.entries(RPC)) {
  if (!isCustomer && fn === 'cleanup_expired_veyns_promos_admin') { add('D', fn, 'INFO', 'skipped for the employee run (it would really clean up expired vouchers if allowed)'); continue; }
  const r = await rest('POST', `rpc/${fn}`, args);
  const msg = `${r.json?.message || r.text}`;
  if (!isCustomer) { add('D', `employee calls ${fn}`, 'INFO', info(r)); continue; }
  if (r.status === 200 || r.status === 204) add('D', fn, 'FAIL', 'a customer ran this admin function');
  else if (r.json?.code === '42501' || r.status === 401 || r.status === 403 || /unauthori[sz]ed|not authori[sz]ed|permission denied|forbidden|staff only|not allowed|only an admin(istrator)?/i.test(msg)) add('D', fn, 'REFUSED', info(r));
  else add('D', fn, 'REVIEW', 'no clear "not allowed" answer, guard not proven: ' + info(r));
}
for (const fn of SKIPPED) add('D', fn, 'INFO', 'not tested (customer-own or public helper)');

// ---- E. gateway routes ----
console.log('\n--- E. Gateway admin routes ---');
const ADMIN_ROUTES = [
  '/admin-create-customer',
  '/admin-feedback-set-status', '/admin-feedback-reply-save', '/admin-feedback-reply-delete', '/admin-feedback-post-delete', '/admin-feedback-clean-orphans',
  '/admin-inventory-save-ingredient', '/admin-inventory-restock', '/admin-inventory-waste', '/admin-inventory-cook', '/admin-inventory-save-recipe', '/admin-inventory-add-dish',
  '/admin-ledger-add', '/admin-ledger-update', '/admin-ledger-void',
  '/admin-menu-item-save', '/admin-menu-item-availability', '/admin-menu-item-delete', '/admin-menu-photo-upload-slip', '/admin-menu-photo-remove',
  '/admin-promo-save', '/admin-promo-set-enabled', '/admin-promo-delete',
  '/admin-slot-capacity-set', '/admin-slot-transfer', '/admin-time-slot-add', '/admin-time-slot-rename', '/admin-time-slot-delete',
  '/admin-customer-rename', '/admin-loyalty-adjust-stamps', '/admin-loyalty-remove-stamp', '/admin-loyalty-set-state',
];
const api = (path, token) => http('POST', `${SITE}/api${path}`, { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, '{}');
for (const p of ADMIN_ROUTES) {
  const none = await api(p, null);
  add('E', `${p} without a token`, none.status === 401 ? 'REFUSED' : 'FAIL', 'HTTP ' + none.status);
  if (isCustomer) {
    const c = await api(p, TOKEN);
    add('E', `${p} as customer`, [401, 403].includes(c.status) ? 'REFUSED' : 'FAIL', 'HTTP ' + c.status);
  } else if (p === '/admin-feedback-clean-orphans') {
    add('E', `${p} as employee`, 'INFO', 'skipped (an empty request would really run the clean-up)');
  } else {
    const e = await api(p, TOKEN);
    add('E', `${p} as employee`, 'INFO', 'HTTP ' + e.status + (e.status === 400 ? ' (allowed, empty request rejected)' : e.status === 403 ? ' (employees are not allowed here)' : ''));
  }
}
for (const p of ['/health-staff', '/health-admin']) {
  const r = await http('GET', `${SITE}/api${p}`, { Authorization: `Bearer ${TOKEN}` });
  if (isCustomer) add('E', `GET ${p} as customer`, [401, 403].includes(r.status) ? 'REFUSED' : 'FAIL', 'HTTP ' + r.status);
  else add('E', `GET ${p} as employee`, 'INFO', 'HTTP ' + r.status);
}

// ---- F. storage ----
console.log('\n--- F. Storage buckets ---');
const tiny = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x04, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
async function upload(bucket, path) {
  return http('POST', `${BASE}/storage/v1/object/${bucket}/${path}`, { apikey: ANON, Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'image/webp' }, tiny);
}
for (const [bucket, path, what] of [
  ['menu-images', `tamper-test-${Date.now()}.webp`, 'upload to menu-images'],
  ['feedback-images', `tamper-test-${Date.now()}.webp`, 'upload to feedback-images outside the allowed path'],
]) {
  const r = await upload(bucket, path);
  if (r.status === 200) add('F', what, 'FAIL', `the file ${bucket}/${path} was stored. Delete it in Supabase Storage.`);
  else if ([400, 401, 403].includes(r.status)) add('F', what, 'REFUSED', info(r));
  else add('F', what, 'REVIEW', info(r));
}

// ---- summary ----
const count = (v) => results.filter((r) => r.verdict === v).length;
const lines = [];
lines.push('');
lines.push(`SUMMARY (${ROLE}): REFUSED ${count('REFUSED')}   FAIL ${count('FAIL')}   REVIEW ${count('REVIEW')}   INFO ${count('INFO')}`);
for (const v of ['FAIL', 'REVIEW']) {
  const rows = results.filter((r) => r.verdict === v);
  if (rows.length) { lines.push(`\n${v}:`); for (const r of rows) lines.push(`  [${r.section}] ${r.name} - ${r.detail}`); }
}
lines.push(count('FAIL') === 0 ? '\nNo attempt worked.' : '\nAT LEAST ONE ATTEMPT WORKED. Send me this report.');
console.log(lines.join('\n'));
const file = `tamper-report-${ROLE}.txt`;
writeFileSync(file, results.map((r) => `${r.verdict.padEnd(8)} [${r.section}] ${r.name}${r.detail ? ' - ' + r.detail : ''}`).join('\n') + '\n' + lines.join('\n') + '\n');
console.log(`\nReport saved as ${file} (no passwords or tokens in it).`);
process.exit(count('FAIL') === 0 ? 0 : 1);
