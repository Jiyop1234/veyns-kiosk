// Tests for the Logs dashboard helpers (Step L2).
// Run from the project root:  npx tsx --test server/tests/adminLogs.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dateRangeError, ledgerActorIds, ledgerKindLabel, ledgerSign, ledgerStatus, manilaDayStartIso, manilaNextDayStartIso,
  orFilter, pesoFromCentavos, searchTerm, stockTrailText, toLogLedgerRow, toLogStockRow,
  orderLogMatches, orderLogSort, orderLogTime, orderLogTotal, pageCount, pageWindow, rowsThatFit,
} from '../../src/components/admin/logs/admin-logs-calc.js';

test('a Manila day starts at 16:00 UTC the day before, and the next day starts 24 hours later', () => {
  assert.equal(manilaDayStartIso('2026-12-07'), '2026-12-06T16:00:00.000Z');
  assert.equal(manilaNextDayStartIso('2026-12-07'), '2026-12-07T16:00:00.000Z');
  assert.equal(manilaNextDayStartIso('2026-12-31'), '2026-12-31T16:00:00.000Z');
  assert.equal(manilaDayStartIso('2026-12-07abc'), null);
  assert.equal(manilaDayStartIso(''), null);
  assert.equal(manilaDayStartIso('2026-13-45'), null);
});

test('date range check: empty is fine, backwards or invalid is explained', () => {
  assert.equal(dateRangeError('', ''), '');
  assert.equal(dateRangeError('2026-12-01', ''), '');
  assert.equal(dateRangeError('', '2026-12-01'), '');
  assert.equal(dateRangeError('2026-12-01', '2026-12-01'), '');
  assert.match(dateRangeError('2026-12-05', '2026-12-01'), /after/);
  assert.match(dateRangeError('nope', ''), /from/);
  assert.match(dateRangeError('', 'nope'), /to/);
});

test('search text: filter symbols removed, spaces tidied, 60 characters at most', () => {
  assert.equal(searchTerm('  pork   belly '), 'pork belly');
  assert.equal(searchTerm('50%_off,(x)*"y"'), '50 off x y');
  assert.equal(searchTerm('a\\b'), 'a b');
  assert.equal(searchTerm('   '), '');
  assert.equal(searchTerm('x'.repeat(100)).length, 60);
});

test('or filter: one clause per column; no search means no filter', () => {
  assert.equal(orFilter(['description', 'category'], 'rent'), 'description.ilike.%rent%,category.ilike.%rent%');
  assert.equal(orFilter(['description'], ''), '');
});

test('money: whole centavos shown as pesos with 2 decimals; labels and signs in the owner words', () => {
  assert.equal(pesoFromCentavos(123456), '₱1,234.56');
  assert.equal(pesoFromCentavos(5), '₱0.05');
  assert.equal(pesoFromCentavos(0), '₱0.00');
  assert.equal(pesoFromCentavos(-2500), '₱25.00');
  assert.equal(ledgerKindLabel('income'), 'Added');
  assert.equal(ledgerKindLabel('expense'), 'Deducted');
  assert.equal(ledgerSign('income'), '+');
  assert.equal(ledgerSign('expense'), '−');
});

const ledgerRow = (over: Record<string, unknown> = {}) => toLogLedgerRow({
  id: 'e1', kind: 'expense', occurred_at: '2026-12-05T02:00:00+00:00', description: 'Pork', category: 'Ingredients', amount_centavos: '152000',
  notes: null, created_by: 'u1', created_at: '2026-12-05T02:00:00+00:00', updated_by: null, updated_at: null, voided_by: null, voided_at: null, ...over,
});

test('ledger row: numbers and dates are converted, missing parts become null or empty', () => {
  const r = ledgerRow();
  assert.equal(r.amountCentavos, 152000);
  assert.equal(r.notes, '');
  assert.equal(r.createdBy, 'u1');
  assert.equal(r.updatedBy, null);
  assert.equal(r.voidedAt, null);
  assert.equal(r.occurredAt, Date.parse('2026-12-05T02:00:00+00:00'));
});

test('ledger status: voided wins; edited only when changed more than a second after it was created', () => {
  assert.equal(ledgerStatus(ledgerRow()), 'active');
  assert.equal(ledgerStatus(ledgerRow({ updated_by: 'u1', updated_at: '2026-12-05T02:00:00.400+00:00' })), 'active');
  assert.equal(ledgerStatus(ledgerRow({ updated_by: 'u2', updated_at: '2026-12-05T03:00:00+00:00' })), 'edited');
  assert.equal(ledgerStatus(ledgerRow({ updated_by: 'u2', updated_at: '2026-12-05T03:00:00+00:00', voided_by: 'u2', voided_at: '2026-12-05T04:00:00+00:00' })), 'voided');
});

test('people behind the rows: each id once, none for missing', () => {
  const rows = [ledgerRow(), ledgerRow({ id: 'e2', updated_by: 'u2', voided_by: 'u1' }), ledgerRow({ id: 'e3', created_by: null })];
  assert.deepEqual(ledgerActorIds(rows).sort(), ['u1', 'u2']);
  assert.deepEqual(ledgerActorIds([]), []);
});

test('stock trail: before and after with the unit; nothing for old movements without numbers', () => {
  assert.equal(stockTrailText(1000, 1500, 'ml'), '1,000 → 1,500 ml');
  assert.equal(stockTrailText(1450, 954.6, 'ml'), '1,450 → 954.6 ml');
  assert.equal(stockTrailText(0, 20, ''), '0 → 20');
  assert.equal(stockTrailText(null, 5, 'g'), '');
  assert.equal(stockTrailText(5, null, 'g'), '');
});

test('stock row: names, numbers and ids are converted; blanks become null', () => {
  const r = toLogStockRow({ id: 'm1', at: '2026-12-05T02:00:00+00:00', action: 'Usage', item_name: 'Soy Sauce', qty_label: '−285 ml', ingredient_id: 'i1', dish_id: null, created_by: '', stock_before: '1000.00', stock_after: 715, qty_change: -285 });
  assert.equal(r.item, 'Soy Sauce');
  assert.equal(r.dishId, null);
  assert.equal(r.createdBy, null);
  assert.equal(r.stockBefore, 1000);
  assert.equal(r.stockAfter, 715);
  assert.equal(toLogStockRow({ id: 'm2', at: '2026-12-05T02:00:00+00:00', action: 'Waste', item_name: 'x', qty_label: '', stock_before: null, stock_after: undefined }).stockAfter, null);
});

test('order panel: total uses the PWD price when a PWD discount was applied', () => {
  assert.equal(orderLogTotal({ total: 500 }), 500);
  assert.equal(orderLogTotal({ total: 500, pwdApplied: true, pwdFinal: 400 }), 400);
  assert.equal(orderLogTotal({ total: 'abc' }), 0);
  assert.equal(orderLogTotal({}), 0);
});

test('order panel: time is read from createdAt, and a missing or bad date is null', () => {
  assert.equal(orderLogTime({ createdAt: '2026-12-07T00:00:00.000Z' }), Date.parse('2026-12-07T00:00:00.000Z'));
  assert.equal(orderLogTime({ createdAt: 'nope' }), null);
  assert.equal(orderLogTime({}), null);
});

test('order panel: search matches number, name, nickname and phone; status chip narrows', () => {
  const o = { orderNumber: 'VY-0042', name: 'Maria Cruz', accountNickname: 'mia', phone: '0917123', status: 'pending' };
  assert.equal(orderLogMatches(o, 'all', ''), true);
  assert.equal(orderLogMatches(o, 'all', 'vy-42'), false);
  assert.equal(orderLogMatches(o, 'all', 'vy-0042'), true);
  assert.equal(orderLogMatches(o, 'all', 'CRUZ'), true);
  assert.equal(orderLogMatches(o, 'all', 'mia'), true);
  assert.equal(orderLogMatches(o, 'all', '0917'), true);
  assert.equal(orderLogMatches(o, 'completed', ''), false);
  assert.equal(orderLogMatches(o, 'pending', 'zzz'), false);
  assert.equal(orderLogMatches({ status: 'pending' }, 'all', 'x'), false);
});

test('order panel: newest first, undated orders last, the input list is not changed', () => {
  const a = { id: 'a', createdAt: '2026-12-01T00:00:00Z' };
  const b = { id: 'b', createdAt: '2026-12-05T00:00:00Z' };
  const c = { id: 'c' };
  const input = [a, c, b];
  assert.deepEqual(orderLogSort(input).map((x) => x.id), ['b', 'a', 'c']);
  assert.deepEqual(input.map((x) => x.id), ['a', 'c', 'b']);
});

test('page bar: page count is never below 1', () => {
  assert.equal(pageCount(0, 5), 1);
  assert.equal(pageCount(5, 5), 1);
  assert.equal(pageCount(6, 5), 2);
  assert.equal(pageCount(37, 4), 10);
  assert.equal(pageCount(10, 0), 1);
  assert.equal(pageCount(-3, 5), 1);
});

test('page bar: few pages show all numbers, many pages show first, last and the ones around the current', () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(3, 7), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(pageWindow(1, 12), [1, 2, 3, 4, '…', 12]);
  assert.deepEqual(pageWindow(6, 12), [1, '…', 5, 6, 7, '…', 12]);
  assert.deepEqual(pageWindow(12, 12), [1, '…', 9, 10, 11, 12]);
  assert.deepEqual(pageWindow(3, 12), [1, 2, 3, 4, '…', 12]);
  assert.deepEqual(pageWindow(2, 8), [1, 2, 3, 4, '…', 8]);
});

test('rows that fit: whole rows only, never below the minimum', () => {
  assert.equal(rowsThatFit(300, 32, 60), 4);
  assert.equal(rowsThatFit(100, 32, 60), 2);
  assert.equal(rowsThatFit(0, 32, 60), 2);
  assert.equal(rowsThatFit(500, 32, 0), 2);
  assert.equal(rowsThatFit(500, 32, 62, 3), 7);
});
