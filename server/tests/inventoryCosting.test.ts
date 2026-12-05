// Tests for the Inventory calculations (Step I1-1): your Pork Sugba spreadsheet must keep giving the same answers,
// and the new "before -> after" line of the stock history must read correctly.
// Run from the project root:  npx tsx --test server/tests/inventoryCosting.test.ts   (or: npm test)
// Pure functions only: no database, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { byIdMap, consumptionFor, costPerBowl, ledgerTrail, lineCost, recipeGroups, linesForCategory, sectionTotals, unitCost } from '../../src/components/admin/inventory/admin-inventory-calc.js';
import type { Ingredient, InventoryLedgerEntry, RecipeLine, Section } from '../../src/components/admin/inventory/admin-inventory-types.js';

// The ingredients of the Pork Sugba sheet: price of one pack, packs bought, total amount bought.
const mk = (id: string, name: string, category: Section, unit: string, price: number, packs: number, amount: number): Ingredient =>
  ({ id, name, category, unit, stock: amount, par: 0, price, packs, amount });
const ING: Ingredient[] = [
  mk('pork', 'Pork Belly', 'Marinade', 'g', 560, 1, 2000),
  mk('soy', 'Soy Sauce', 'Marinade', 'ml', 57, 1, 1000),
  mk('oyster', 'Oyster Sauce', 'Marinade', 'g', 196, 1, 765),
  mk('sugar', 'Brown Sugar', 'Marinade', 'g', 18, 1, 250),
  mk('sarap', 'Magic Sarap', 'Marinade', 'sachet', 6, 3, 3),
  mk('garlic', 'Garlic', 'Marinade', 'cloves', 7, 2, 20),
  mk('calamansi', 'Calamansi', 'Marinade', 'pieces', 45, 1, 26),
  mk('cucumber', 'Cucumber', 'Garnish', 'g', 22, 2, 550),
  mk('onion-leaf', 'Green Onion', 'Garnish', 'g', 45, 2, 64),
  mk('chili', 'Chili', 'Garnish', 'pieces', 10, 1, 48),
  mk('vinegar', 'Vinegar', 'Sauce', 'ml', 47, 1, 1000),
  mk('onion', 'Onion', 'Sauce', 'g', 14, 2, 154),
  mk('bowl', 'Paper Bowl', 'Packaging', 'pcs', 10, 1, 1),
  mk('spork', 'Spork', 'Packaging', 'pcs', 2, 1, 1),
  mk('cup', 'Sauce Cup', 'Packaging', 'pcs', 2, 1, 1),
  mk('bag', 'Paper Bag', 'Packaging', 'pcs', 1, 1, 1),
  mk('rice', 'Rice', 'Utilities', 'g', 114, 1, 2000),
  mk('charcoal', 'Charcoal', 'Utilities', 'bag', 20, 2, 2),
];
// used = amount in the sheet, serves = how many bowls that amount is enough for (1 = per bowl, 20 = the batch, 50 = the sauce batch).
const L = (ingredientId: string, section: Section, used: number, serves: number): RecipeLine => ({ ingredientId, section, used, serves });
const LINES: RecipeLine[] = [
  L('pork', 'Marinade', 100, 1), L('soy', 'Marinade', 285, 20), L('oyster', 'Marinade', 90, 20), L('sugar', 'Marinade', 40, 20),
  L('sarap', 'Marinade', 3, 20), L('garlic', 'Marinade', 12, 20), L('calamansi', 'Marinade', 6, 20),
  L('cucumber', 'Garnish', 4, 1), L('onion-leaf', 'Garnish', 4, 1), L('chili', 'Garnish', 1, 1),
  L('soy', 'Sauce', 526, 50), L('vinegar', 'Sauce', 474, 50), L('onion', 'Sauce', 20, 1),
  L('bowl', 'Packaging', 1, 1), L('spork', 'Packaging', 1, 1), L('cup', 'Packaging', 1, 1), L('bag', 'Packaging', 1, 1),
  L('rice', 'Utilities', 220, 1), L('charcoal', 'Utilities', 2, 20),
];
const byId = byIdMap(ING);
const r2 = (n: number): number => Math.round(n * 100) / 100;

test('sheet: unit cost and cost per bowl of single lines match the spreadsheet', () => {
  assert.equal(r2(unitCost(byId.get('pork')!)), 0.28);
  assert.equal(r2(lineCost(LINES[0], byId.get('pork'))), 28.0); // pork belly 100 g
  assert.equal(r2(lineCost(LINES[1], byId.get('soy'))), 0.81); // soy sauce 285 for the 20-bowl batch
  assert.equal(r2(lineCost(LINES[2], byId.get('oyster'))), 1.15);
  assert.equal(r2(lineCost(LINES[4], byId.get('sarap'))), 0.9); // 3 sachets bought at ₱6 each, 3 used for the batch
  assert.equal(r2(lineCost(LINES[8], byId.get('onion-leaf'))), 5.63);
  assert.equal(r2(lineCost(LINES[17], byId.get('rice'))), 12.54);
  assert.equal(r2(lineCost(LINES[18], byId.get('charcoal'))), 2.0);
});

test('sheet: the five category totals match the spreadsheet', () => {
  const t = sectionTotals(LINES, byId);
  assert.equal(r2(t.Marinade), 31.95);
  assert.equal(r2(t.Garnish), 6.15);
  assert.equal(r2(t.Sauce), 4.68);
  assert.equal(r2(t.Packaging), 15.0);
  assert.equal(r2(t.Utilities), 14.54);
});

test('sheet: cost per bowl is 72.32 and profit per bowl at 99 is 26.68', () => {
  const cost = costPerBowl(LINES, byId);
  assert.equal(r2(cost), 72.32);
  assert.equal(r2(99 - r2(cost)), 26.68);
});

test('cooking one batch (20 bowls) takes out what the database takes out; an ingredient used in two sections is added up', () => {
  const use = consumptionFor(LINES, 20);
  assert.equal(r2(use.get('pork')!), 2000);
  assert.equal(r2(use.get('soy')!), 495.4); // 285 + 526 x 20 / 50
  assert.equal(r2(use.get('charcoal')!), 2);
});

const entry = (over: Partial<InventoryLedgerEntry>): InventoryLedgerEntry => ({
  id: 'm1', at: 0, action: 'Restock', item: 'Soy Sauce', qtyLabel: '+500 ml', by: '',
  ingredientId: 'soy', dishId: null, qtyChange: null, stockBefore: null, stockAfter: null, ...over,
});

test('history line: shows before -> after with the unit; older movements without numbers show nothing', () => {
  const soy = byId.get('soy');
  assert.equal(ledgerTrail(entry({ stockBefore: 1000, stockAfter: 1500, qtyChange: 500 }), soy), '1,000 → 1,500 ml');
  assert.equal(ledgerTrail(entry({ stockBefore: 1450, stockAfter: 954.6, qtyChange: -495.4 }), soy), '1,450 → 954.6 ml');
  assert.equal(ledgerTrail(entry({ stockBefore: 0, stockAfter: 20 }), undefined), '0 → 20');
  assert.equal(ledgerTrail(entry({}), soy), '');
  assert.equal(ledgerTrail(entry({ stockBefore: 5, stockAfter: null }), soy), '');
});

test('recipe groups: only groups with lines, in the order they appear, then the empty ones just added', () => {
  const lines = [{ section: 'Sauce' }, { section: 'Sisig base' }, { section: 'Marinade' }, { section: 'Sisig base' }];
  assert.deepEqual(recipeGroups(lines, []), ['Sauce', 'Sisig base', 'Marinade']);
  assert.deepEqual(recipeGroups(lines, ['Toppings', 'Sauce']), ['Sauce', 'Sisig base', 'Marinade', 'Toppings']);
  assert.deepEqual(recipeGroups([], []), []);
});

test('add category: every ingredient of that category becomes a line (used 1, for 1); nothing is added twice', () => {
  const added = linesForCategory('Marinade', ING, []);
  assert.deepEqual(added.map((l) => l.ingredientId), ING.filter((i) => i.category === 'Marinade').map((i) => i.id));
  assert.ok(added.every((l) => l.section === 'Marinade' && l.used === 1 && l.serves === 1));
  assert.equal(linesForCategory('Marinade', ING, [{ section: 'Marinade', ingredientId: 'pork' }]).some((l) => l.ingredientId === 'pork'), false);
  assert.equal(linesForCategory('Marinade', ING, [{ section: 'Other batch', ingredientId: 'pork' }]).some((l) => l.ingredientId === 'pork'), true);
  assert.deepEqual(linesForCategory('Nothing here', ING, []), []);
});

test('group totals: a group with no lines is not listed; a custom group name is added up', () => {
  const byId = byIdMap([mk('a', 'A', 'Marinade', 'g', 100, 1, 100)]);
  const t = sectionTotals([L('a', 'Sisig base', 50, 1), L('a', 'Sisig base', 10, 1)], byId);
  assert.deepEqual(Object.keys(t), ['Sisig base']);
  assert.equal(Math.round(t['Sisig base'] * 100) / 100, 60);
});
