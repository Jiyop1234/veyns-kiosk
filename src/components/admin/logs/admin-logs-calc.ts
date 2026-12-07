// VEYNS Admin, Logs: small pure helpers for the Logs dashboard (Step L2): date ranges, search text, labels, money.
// Nothing here touches the database, so it is covered by the unit tests (server/tests/adminLogs.test.ts).

export const LOG_PAGE_SIZE = 50;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

// A day typed as YYYY-MM-DD means that day in Manila (UTC+8, no daylight saving). Returns the instant it starts, or null if not a real date.
export function manilaDayStartIso(day: string): string | null {
  if (!DAY_RE.test(day)) return null;
  const ms = Date.parse(`${day}T00:00:00+08:00`);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

// The instant the NEXT Manila day starts: use it with "earlier than", so the whole last day is included.
export function manilaNextDayStartIso(day: string): string | null {
  const start = manilaDayStartIso(day);
  return start === null ? null : new Date(Date.parse(start) + DAY_MS).toISOString();
}

export function dateRangeError(from: string, to: string): string {
  if (from && manilaDayStartIso(from) === null) return 'The "from" date is not valid.';
  if (to && manilaDayStartIso(to) === null) return 'The "to" date is not valid.';
  if (from && to && from > to) return 'The "from" date is after the "to" date.';
  return '';
}

// What the owner typed in the search box, made safe for a database text filter: no filter symbols, one space between words, at most 60 characters.
export function searchTerm(raw: string): string {
  return raw.replace(/[%,()*\\_"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

// "column.ilike.%word%" for each column, joined for the database "or" filter. Empty search gives an empty string (no filter).
export function orFilter(columns: string[], term: string): string {
  return term ? columns.map((c) => `${c}.ilike.%${term}%`).join(',') : '';
}

// Whole centavos (integers) shown as pesos: 123456 -> "₱1,234.56". The sign is added by the caller.
export function pesoFromCentavos(centavos: number): string {
  const pesos = Math.abs(Number.isFinite(centavos) ? centavos : 0) / 100;
  return '₱' + pesos.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export type LedgerKindName = 'income' | 'expense';

// The ledger kind in the owner's words: income = money added, expense = money deducted.
export const ledgerKindLabel = (kind: string): string => (kind === 'income' ? 'Added' : kind === 'expense' ? 'Deducted' : kind);
export const ledgerSign = (kind: string): string => (kind === 'income' ? '+' : kind === 'expense' ? '−' : '');

export type LogLedgerRow = {
  id: string;
  kind: string;
  occurredAt: number;
  description: string;
  category: string;
  amountCentavos: number;
  notes: string;
  createdBy: string | null;
  createdAt: number | null;
  updatedBy: string | null;
  updatedAt: number | null;
  voidedBy: string | null;
  voidedAt: number | null;
};

const ms = (v: unknown): number | null => {
  if (typeof v !== 'string' || !v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
};
const idOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

// One database row of ledger_entries -> the row the Logs screen shows.
export function toLogLedgerRow(r: Record<string, unknown>): LogLedgerRow {
  return {
    id: String(r.id),
    kind: String(r.kind),
    occurredAt: ms(r.occurred_at) ?? 0,
    description: String(r.description ?? ''),
    category: String(r.category ?? ''),
    amountCentavos: Number(r.amount_centavos),
    notes: typeof r.notes === 'string' ? r.notes : '',
    createdBy: idOrNull(r.created_by),
    createdAt: ms(r.created_at),
    updatedBy: idOrNull(r.updated_by),
    updatedAt: ms(r.updated_at),
    voidedBy: idOrNull(r.voided_by),
    voidedAt: ms(r.voided_at),
  };
}

export type LedgerStatus = 'active' | 'edited' | 'voided';

// voided wins; "edited" only when it was changed noticeably after it was created (more than 1 second).
export function ledgerStatus(r: LogLedgerRow): LedgerStatus {
  if (r.voidedAt !== null) return 'voided';
  if (r.updatedAt !== null && r.createdAt !== null && r.updatedAt - r.createdAt > 1000) return 'edited';
  return 'active';
}

// Everybody behind one ledger row (created, edited, voided by), for one lookup of names.
export function ledgerActorIds(rows: LogLedgerRow[]): string[] {
  const ids = new Set<string>();
  rows.forEach((r) => [r.createdBy, r.updatedBy, r.voidedBy].forEach((id) => { if (id) ids.add(id); }));
  return [...ids];
}

// "1,000 → 715 ml": what the stock was and what it became. Movements written before Step I1-1 carry no numbers and show nothing.
export function stockTrailText(before: number | null, after: number | null, unit: string): string {
  if (before === null || after === null) return '';
  const n = (v: number): string => Number(v.toFixed(2)).toLocaleString('en-PH');
  return `${n(before)} → ${n(after)}${unit ? ' ' + unit : ''}`;
}

export type LogStockRow = {
  id: string;
  at: number;
  action: string;
  item: string;
  qtyLabel: string;
  createdBy: string | null;
  ingredientId: string | null;
  dishId: string | null;
  stockBefore: number | null;
  stockAfter: number | null;
};

const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function toLogStockRow(r: Record<string, unknown>): LogStockRow {
  return {
    id: String(r.id),
    at: ms(r.at) ?? 0,
    action: String(r.action),
    item: String(r.item_name ?? ''),
    qtyLabel: String(r.qty_label ?? ''),
    createdBy: idOrNull(r.created_by),
    ingredientId: idOrNull(r.ingredient_id),
    dishId: idOrNull(r.dish_id),
    stockBefore: numOrNull(r.stock_before),
    stockAfter: numOrNull(r.stock_after),
  };
}

// Manila date and time, like the other admin screens.
export const fmtManila = (t: number | null): string =>
  t === null ? '' : new Date(t).toLocaleString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// ---- Orders panel (Step L2b): the compact order list works on the orders the dashboard already holds, so these are plain helpers. ----

// What the customer was charged: the PWD price when a PWD discount was applied, otherwise the order total.
export function orderLogTotal(o: Record<string, unknown>): number {
  const v = o.pwdApplied ? Number(o.pwdFinal) : Number(o.total);
  return Number.isFinite(v) ? v : 0;
}

// When the order was placed (milliseconds), or null when the order has no usable date.
export function orderLogTime(o: Record<string, unknown>): number | null {
  const t = typeof o.createdAt === 'string' ? Date.parse(o.createdAt) : NaN;
  return Number.isNaN(t) ? null : t;
}

// Search by order number, customer name, nickname or phone; and by status ('all' keeps every status).
export function orderLogMatches(o: Record<string, unknown>, status: string, term: string): boolean {
  if (status !== 'all' && o.status !== status) return false;
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return [o.orderNumber, o.name, o.accountNickname, o.phone].some((v) => typeof v === 'string' && v.toLowerCase().includes(t));
}

// Newest first. Orders without a date go last, so a broken row never hides the real ones.
export function orderLogSort<T extends Record<string, unknown>>(orders: T[]): T[] {
  return [...orders].sort((a, b) => (orderLogTime(b) ?? -Infinity) - (orderLogTime(a) ?? -Infinity));
}
