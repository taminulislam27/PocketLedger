# PocketLedger — Personal Expense Tracker

A responsive personal expense tracker built with plain HTML, CSS, and
JavaScript — no build step, no dependencies. Record income and expenses,
see your balance and monthly totals, break spending down by category,
filter your history, and export it as CSV.

**TechWave Developers Independent Project — Frontend Development track.**

## How to open / run

- **Simplest:** double-click `index.html`, or open it with
  `?demo=1` appended to the URL to preload 12 sample transactions.
- **Or serve the folder** (same result, useful for testing on a phone):

  ```bash
  cd 01_Source_Files
  python -m http.server 8000
  # then visit http://localhost:8000 (add ?demo=1 for sample data)
  ```

## Tests

The money/filter logic in `app.js` is unit-tested with Node's built-in
test runner (no packages to install):

```bash
cd 01_Source_Files
node --test tests/logic.test.js
```

## Features

- Add, edit, and delete transactions (income/expense, category, date, note)
  with validation and delete confirmation
- Summary cards: total balance, plus this month's income, expenses, and net
- Spending-by-category breakdown with percentage bars
- Filter by month, category, and type; live search over notes
- Data persists in `localStorage` (this browser/device only)
- **Load sample data** button, and one-click **Export CSV** of the
  currently visible transactions
- Responsive layout (desktop, tablet, phone) with labelled controls

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure and form |
| `styles.css` | Responsive styling (custom properties, grid/flexbox) |
| `app.js` | Validation, totals, filtering, CSV export, UI rendering |
| `tests/logic.test.js` | Node unit tests for the pure logic in `app.js` |

## Notes

- Amounts are in Pakistani Rupees (Rs). Categories differ for income
  (Salary, Freelance, …) and expenses (Food & Dining, Transport, …).
- Because storage is `localStorage`, data is per-browser: clearing browser
  site data deletes it. Export CSV regularly as a backup.
- Opening with `?demo=1` seeds sample transactions only when storage is
  empty; use the **Load sample data** button to replace existing data
  (it asks first).
