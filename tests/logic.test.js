/*
 * Unit tests for the pure expense logic in app.js.
 * Run from 01_Source_Files/:  node --test tests/logic.test.js
 * (Node 18+; no dependencies.)
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app.js');

const validExpense = {
  type: 'expense', amount: '1500.50', category: 'Food & Dining', date: '2026-12-10', note: 'Groceries'
};

test('validateTransaction accepts a valid expense and rounds the amount', () => {
  const r = app.validateTransaction(validExpense);
  assert.equal(r.ok, true);
  assert.equal(r.value.amount, 1500.5);
  assert.equal(r.value.note, 'Groceries');
});

test('validateTransaction rejects zero, negative and non-numeric amounts', () => {
  for (const amount of ['0', '-5', 'abc', '']) {
    const r = app.validateTransaction({ ...validExpense, amount });
    assert.equal(r.ok, false, `amount="${amount}" should be rejected`);
  }
});

test('validateTransaction rejects a category from the wrong type list', () => {
  const r = app.validateTransaction({ ...validExpense, category: 'Salary' });
  assert.equal(r.ok, false);
});

test('validateTransaction rejects impossible dates', () => {
  assert.equal(app.validateTransaction({ ...validExpense, date: '2026-02-30' }).ok, false);
  assert.equal(app.validateTransaction({ ...validExpense, date: '10/12/2026' }).ok, false);
  assert.equal(app.validateTransaction({ ...validExpense, date: '2026-12-10' }).ok, true);
});

test('summarize computes all-time balance plus current-month totals', () => {
  const txs = [
    { type: 'income', amount: 5000, date: '2026-12-01' },
    { type: 'expense', amount: 1200, date: '2026-12-05' },
    { type: 'expense', amount: 300, date: '2026-11-20' }
  ];
  const s = app.summarize(txs, '2026-12');
  assert.equal(s.balance, 3500);
  assert.equal(s.incomeMonth, 5000);
  assert.equal(s.expenseMonth, 1200);
  assert.equal(s.netMonth, 3800);
  assert.equal(s.expenseCountMonth, 1);
});

test('filterTransactions filters by month, category, type and search; newest first', () => {
  const txs = [
    { type: 'expense', amount: 100, category: 'Transport', date: '2026-12-02', note: 'Fuel', createdAt: 1 },
    { type: 'income', amount: 900, category: 'Salary', date: '2026-12-01', note: 'Pay', createdAt: 2 },
    { type: 'expense', amount: 50, category: 'Food & Dining', date: '2026-11-15', note: 'Fuel snacks', createdAt: 3 }
  ];
  assert.equal(app.filterTransactions(txs, { month: '2026-12' }).length, 2);
  assert.equal(app.filterTransactions(txs, { category: 'Transport' }).length, 1);
  assert.equal(app.filterTransactions(txs, { type: 'income' }).length, 1);
  assert.equal(app.filterTransactions(txs, { search: 'fuel' }).length, 2);
  assert.equal(app.filterTransactions(txs, {})[0].date, '2026-12-02');
});

test('categoryTotals returns sorted totals with percentage shares', () => {
  const txs = [
    { type: 'expense', amount: 600, category: 'Food & Dining', date: '2026-12-01' },
    { type: 'expense', amount: 400, category: 'Transport', date: '2026-12-02' },
    { type: 'income', amount: 9999, category: 'Salary', date: '2026-12-01' }
  ];
  const rows = app.categoryTotals(txs, 'expense');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].category, 'Food & Dining');
  assert.equal(rows[0].pct, 60);
  assert.equal(rows[1].pct, 40);
});

test('toCSV escapes commas and quotes in notes', () => {
  const csv = app.toCSV([
    { date: '2026-12-10', type: 'expense', category: 'Food & Dining', amount: 250, note: 'Tea, "special"' }
  ]);
  assert.match(csv, /"Tea, ""special"""/);
});

test('sampleTransactions generates valid rows in the current and previous month', () => {
  const rows = app.sampleTransactions(new Date(2026, 11, 15));
  assert.ok(rows.length >= 10);
  for (const tx of rows) assert.equal(app.validateTransaction(tx).ok, true);
  const months = [...new Set(rows.map((t) => app.monthKeyOf(t.date)))].sort();
  assert.deepEqual(months, ['2026-11', '2026-12']);
});
