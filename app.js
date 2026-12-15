/*
 * PocketLedger — Personal Expense Tracker
 * TechWave Developers Independent Project (Frontend Development)
 *
 * Plain HTML/CSS/JS. No build step and no dependencies: open index.html
 * (optionally with ?demo=1 to preload sample transactions) in any browser.
 * Data persists in localStorage on this device; CSV export is the backup.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'pocketledger.transactions.v1';

  var EXPENSE_CATEGORIES = [
    'Food & Dining', 'Transport', 'Shopping', 'Bills & Utilities',
    'Health', 'Education', 'Entertainment', 'Other Expense'
  ];
  var INCOME_CATEGORIES = ['Salary', 'Freelance', 'Business', 'Interest', 'Other Income'];

  // Deterministic colour per category, used for avatars and breakdown bars.
  var CATEGORY_COLORS = {
    'Food & Dining': '#b45309', 'Transport': '#0369a1', 'Shopping': '#be185d',
    'Bills & Utilities': '#6d28d9', 'Health': '#15803d', 'Education': '#0f766e',
    'Entertainment': '#c2410c', 'Other Expense': '#475569',
    'Salary': '#15803d', 'Freelance': '#0369a1', 'Business': '#6d28d9',
    'Interest': '#b45309', 'Other Income': '#475569'
  };
  var FALLBACK_COLOR = '#0f766e';

  /* ---------------- Pure logic (unit-tested in tests/logic.test.js) ---------------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function todayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function monthKeyOf(dateKey) {
    return typeof dateKey === 'string' && dateKey.length >= 7 ? dateKey.slice(0, 7) : '';
  }

  function isValidDateKey(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split('-').map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.getFullYear() === parts[0] && d.getMonth() === parts[1] - 1 && d.getDate() === parts[2];
  }

  function validateTransaction(input) {
    var raw = input || {};
    var type = raw.type;
    if (type !== 'income' && type !== 'expense') {
      return { ok: false, error: 'Please choose income or expense.' };
    }
    var amount = Number(raw.amount);
    if (!isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Enter an amount greater than zero.' };
    }
    var allowed = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    var category = String(raw.category || '').trim();
    if (allowed.indexOf(category) === -1) {
      return { ok: false, error: 'Please choose a category for this ' + type + '.' };
    }
    if (!isValidDateKey(raw.date)) {
      return { ok: false, error: 'Please choose a valid date.' };
    }
    var note = String(raw.note || '').trim().slice(0, 80);
    return {
      ok: true,
      value: {
        type: type,
        amount: Math.round(amount * 100) / 100,
        category: category,
        date: raw.date,
        note: note
      }
    };
  }

  function makeTransaction(input, id) {
    var check = validateTransaction(input);
    if (!check.ok) return check;
    check.value.id = id || ('tx-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36));
    check.value.createdAt = Date.now();
    return check;
  }

  function summarize(transactions, currentMonth) {
    var result = {
      balance: 0, incomeMonth: 0, expenseMonth: 0,
      incomeCountMonth: 0, expenseCountMonth: 0
    };
    transactions.forEach(function (tx) {
      var signed = tx.type === 'income' ? tx.amount : -tx.amount;
      result.balance += signed;
      if (monthKeyOf(tx.date) === currentMonth) {
        if (tx.type === 'income') { result.incomeMonth += tx.amount; result.incomeCountMonth += 1; }
        else { result.expenseMonth += tx.amount; result.expenseCountMonth += 1; }
      }
    });
    result.netMonth = result.incomeMonth - result.expenseMonth;
    result.balance = Math.round(result.balance * 100) / 100;
    result.incomeMonth = Math.round(result.incomeMonth * 100) / 100;
    result.expenseMonth = Math.round(result.expenseMonth * 100) / 100;
    result.netMonth = Math.round(result.netMonth * 100) / 100;
    return result;
  }

  function filterTransactions(transactions, filters) {
    var f = filters || {};
    var month = f.month || '';
    var category = f.category || 'all';
    var type = f.type || 'all';
    var search = String(f.search || '').trim().toLowerCase();
    return transactions
      .filter(function (tx) {
        if (month && monthKeyOf(tx.date) !== month) return false;
        if (category !== 'all' && tx.category !== category) return false;
        if (type !== 'all' && tx.type !== type) return false;
        if (search && (tx.note + ' ' + tx.category).toLowerCase().indexOf(search) === -1) return false;
        return true;
      })
      .sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }

  function categoryTotals(transactions, type) {
    var totals = {};
    var grand = 0;
    transactions.forEach(function (tx) {
      if (tx.type !== type) return;
      totals[tx.category] = (totals[tx.category] || 0) + tx.amount;
      grand += tx.amount;
    });
    return Object.keys(totals)
      .map(function (category) {
        var total = Math.round(totals[category] * 100) / 100;
        return {
          category: category,
          total: total,
          pct: grand > 0 ? Math.round((total / grand) * 1000) / 10 : 0,
          color: CATEGORY_COLORS[category] || FALLBACK_COLOR
        };
      })
      .sort(function (a, b) { return b.total - a.total; });
  }

  function csvEscape(value) {
    var s = String(value == null ? '' : value);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(transactions) {
    var lines = ['Date,Type,Category,Amount (Rs),Note'];
    transactions.forEach(function (tx) {
      lines.push([tx.date, tx.type, tx.category, tx.amount.toFixed(2), tx.note || ''].map(csvEscape).join(','));
    });
    return lines.join('\n');
  }

  function formatMoney(amount) {
    var formatted = Math.abs(amount).toLocaleString('en-PK', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
    return (amount < 0 ? '-Rs ' : 'Rs ') + formatted;
  }

  function formatDate(dateKey) {
    if (!isValidDateKey(dateKey)) return dateKey || '';
    var parts = dateKey.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2])
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function monthLabel(monthKey) {
    if (!monthKey) return 'All months';
    var parts = monthKey.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, 1)
      .toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }

  /* Sample data is generated relative to today so the demo always looks current. */
  function sampleTransactions(now) {
    var base = now || new Date();
    function daysAgo(n) {
      var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - n);
      return todayKey(d);
    }
    function onDay(dayOfMonth, monthOffset) {
      var d = new Date(base.getFullYear(), base.getMonth() - (monthOffset || 0), dayOfMonth);
      if (d > base) d = new Date(base.getFullYear(), base.getMonth() - 1, dayOfMonth);
      return todayKey(d);
    }
    var seed = [
      { type: 'income', amount: 85000, category: 'Salary', date: onDay(1), note: 'Monthly salary' },
      { type: 'expense', amount: 12500, category: 'Bills & Utilities', date: onDay(3), note: 'Rent share and utilities' },
      { type: 'expense', amount: 3400, category: 'Food & Dining', date: daysAgo(2), note: 'Weekly groceries' },
      { type: 'expense', amount: 1800, category: 'Transport', date: daysAgo(4), note: 'Fuel and rides' },
      { type: 'income', amount: 15000, category: 'Freelance', date: daysAgo(6), note: 'Landing page project' },
      { type: 'expense', amount: 5200, category: 'Shopping', date: daysAgo(8), note: 'Books and stationery' },
      { type: 'expense', amount: 950, category: 'Health', date: daysAgo(10), note: 'Pharmacy' },
      { type: 'expense', amount: 2600, category: 'Food & Dining', date: daysAgo(12), note: 'Dinner with family' },
      { type: 'expense', amount: 4200, category: 'Education', date: onDay(5), note: 'Online course' },
      { type: 'income', amount: 85000, category: 'Salary', date: onDay(1, 1), note: 'Monthly salary' },
      { type: 'expense', amount: 9800, category: 'Bills & Utilities', date: onDay(4, 1), note: 'Rent share and utilities' },
      { type: 'expense', amount: 3100, category: 'Food & Dining', date: daysAgo(34), note: 'Groceries and eating out' }
    ];
    return seed.map(function (item, i) {
      var made = makeTransaction(item);
      if (made.ok) made.value.createdAt = base.getTime() - (seed.length - i) * 1000;
      return made.value;
    }).filter(function (tx) { return Boolean(tx); });
  }

  /* ---------------- Storage ---------------- */

  function loadTransactions() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (tx) { return validateTransaction(tx).ok && tx.id; })
        .map(function (tx) {
          var v = validateTransaction(tx).value;
          v.id = tx.id;
          v.createdAt = Number(tx.createdAt) || 0;
          return v;
        });
    } catch (err) {
      return [];
    }
  }

  function saveTransactions(transactions) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    } catch (err) {
      /* Storage full/blocked: the in-memory list still works for this session. */
    }
  }

  /* ---------------- UI ---------------- */

  function init() {
    var els = {
      form: document.getElementById('tx-form'),
      amount: document.getElementById('amount'),
      category: document.getElementById('category'),
      date: document.getElementById('date'),
      note: document.getElementById('note'),
      formError: document.getElementById('form-error'),
      submitBtn: document.getElementById('submit-btn'),
      cancelEdit: document.getElementById('cancel-edit'),
      formHeading: document.getElementById('form-heading'),
      balance: document.getElementById('balance-amount'),
      incomeMonth: document.getElementById('income-month'),
      expenseMonth: document.getElementById('expense-month'),
      netMonth: document.getElementById('net-month'),
      incomeCount: document.getElementById('income-count'),
      expenseCount: document.getElementById('expense-count'),
      breakdownList: document.getElementById('breakdown-list'),
      breakdownEmpty: document.getElementById('breakdown-empty'),
      breakdownSub: document.getElementById('breakdown-sub'),
      monthFilter: document.getElementById('month-filter'),
      categoryFilter: document.getElementById('category-filter'),
      typeFilter: document.getElementById('type-filter'),
      searchFilter: document.getElementById('search-filter'),
      list: document.getElementById('tx-list'),
      emptyState: document.getElementById('empty-state'),
      resultCount: document.getElementById('result-count'),
      status: document.getElementById('status-line'),
      sampleBtn: document.getElementById('sample-btn'),
      exportBtn: document.getElementById('export-btn'),
      clearBtn: document.getElementById('clear-btn')
    };

    var transactions = loadTransactions();
    var editingId = null;

    var demoMode = new URLSearchParams(window.location.search).has('demo');
    if (demoMode && transactions.length === 0) {
      transactions = sampleTransactions();
      saveTransactions(transactions);
    }

    function say(message) { els.status.textContent = message; }

    function selectedType() {
      var checked = els.form.querySelector('input[name="tx-type"]:checked');
      return checked ? checked.value : 'expense';
    }

    function fillCategoryOptions(selectEl, type, selected) {
      selectEl.textContent = '';
      var categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      categories.forEach(function (name) {
        var opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        selectEl.appendChild(opt);
      });
      if (selected && categories.indexOf(selected) !== -1) selectEl.value = selected;
    }

    function buildMonthOptions() {
      var current = els.monthFilter.value;
      var months = [];
      transactions.forEach(function (tx) {
        var m = monthKeyOf(tx.date);
        if (m && months.indexOf(m) === -1) months.push(m);
      });
      var thisMonth = monthKeyOf(todayKey());
      if (months.indexOf(thisMonth) === -1) months.push(thisMonth);
      months.sort().reverse();
      els.monthFilter.textContent = '';
      var all = document.createElement('option');
      all.value = '';
      all.textContent = 'All months';
      els.monthFilter.appendChild(all);
      months.forEach(function (m) {
        var opt = document.createElement('option');
        opt.value = m;
        opt.textContent = monthLabel(m);
        els.monthFilter.appendChild(opt);
      });
      if (current && months.indexOf(current) !== -1) els.monthFilter.value = current;
      else if (months.indexOf(thisMonth) !== -1) els.monthFilter.value = thisMonth;
      else els.monthFilter.value = '';
    }

    function buildCategoryFilterOptions() {
      var current = els.categoryFilter.value || 'all';
      var present = [];
      transactions.forEach(function (tx) {
        if (present.indexOf(tx.category) === -1) present.push(tx.category);
      });
      els.categoryFilter.textContent = '';
      var all = document.createElement('option');
      all.value = 'all';
      all.textContent = 'All categories';
      els.categoryFilter.appendChild(all);
      present.sort().forEach(function (name) {
        var opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        els.categoryFilter.appendChild(opt);
      });
      els.categoryFilter.value = present.indexOf(current) !== -1 ? current : 'all';
    }

    function currentFilters() {
      return {
        month: els.monthFilter.value,
        category: els.categoryFilter.value,
        type: els.typeFilter.value,
        search: els.searchFilter.value
      };
    }

    function renderStats() {
      var s = summarize(transactions, monthKeyOf(todayKey()));
      els.balance.textContent = formatMoney(s.balance);
      els.incomeMonth.textContent = formatMoney(s.incomeMonth);
      els.expenseMonth.textContent = formatMoney(s.expenseMonth);
      els.netMonth.textContent = formatMoney(s.netMonth);
      els.incomeCount.textContent = s.incomeCountMonth + (s.incomeCountMonth === 1 ? ' entry' : ' entries');
      els.expenseCount.textContent = s.expenseCountMonth + (s.expenseCountMonth === 1 ? ' entry' : ' entries');
    }

    function renderBreakdown(visible) {
      var scoped = visible.filter(function (tx) { return tx.type === 'expense'; });
      var rows = categoryTotals(scoped, 'expense');
      els.breakdownList.textContent = '';
      els.breakdownEmpty.hidden = rows.length > 0;
      els.breakdownSub.textContent = els.monthFilter.value
        ? 'Expenses in ' + monthLabel(els.monthFilter.value) + ', as a share of total spending.'
        : 'All recorded expenses, as a share of total spending.';
      rows.forEach(function (row) {
        var li = document.createElement('li');
        li.className = 'breakdown-item';

        var top = document.createElement('div');
        top.className = 'breakdown-row';
        var name = document.createElement('span');
        name.className = 'breakdown-name';
        name.textContent = row.category;
        var meta = document.createElement('span');
        meta.className = 'breakdown-meta';
        meta.textContent = formatMoney(row.total) + ' · ' + row.pct + '%';
        top.appendChild(name);
        top.appendChild(meta);

        var bar = document.createElement('div');
        bar.className = 'breakdown-bar';
        var fill = document.createElement('div');
        fill.className = 'breakdown-fill';
        fill.style.width = row.pct + '%';
        fill.style.backgroundColor = row.color;
        bar.appendChild(fill);

        li.appendChild(top);
        li.appendChild(bar);
        els.breakdownList.appendChild(li);
      });
    }

    function renderList(visible) {
      els.list.textContent = '';
      els.emptyState.hidden = visible.length > 0;
      els.resultCount.textContent = visible.length === 1 ? '1 transaction' : visible.length + ' transactions';
      visible.forEach(function (tx) {
        var li = document.createElement('li');
        li.className = 'tx-item';

        var avatar = document.createElement('span');
        avatar.className = 'tx-avatar';
        avatar.setAttribute('aria-hidden', 'true');
        avatar.textContent = (tx.category || '?').charAt(0);
        avatar.style.backgroundColor = (CATEGORY_COLORS[tx.category] || FALLBACK_COLOR) + '1f';
        avatar.style.color = CATEGORY_COLORS[tx.category] || FALLBACK_COLOR;

        var main = document.createElement('div');
        main.className = 'tx-main';
        var title = document.createElement('div');
        title.className = 'tx-title';
        title.textContent = tx.note || tx.category;
        var meta = document.createElement('div');
        meta.className = 'tx-meta';
        var chip = document.createElement('span');
        chip.className = 'tx-chip';
        chip.textContent = tx.category;
        var when = document.createElement('span');
        when.textContent = formatDate(tx.date);
        meta.appendChild(chip);
        meta.appendChild(when);
        main.appendChild(title);
        main.appendChild(meta);

        var amount = document.createElement('span');
        amount.className = 'tx-amount ' + tx.type;
        amount.textContent = (tx.type === 'income' ? '+ ' : '- ') + formatMoney(tx.amount);

        var actions = document.createElement('div');
        actions.className = 'tx-actions';
        var editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'tx-action';
        editBtn.textContent = 'Edit';
        editBtn.setAttribute('aria-label', 'Edit ' + (tx.note || tx.category));
        editBtn.dataset.action = 'edit';
        editBtn.dataset.id = tx.id;
        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'tx-action danger';
        delBtn.textContent = 'Delete';
        delBtn.setAttribute('aria-label', 'Delete ' + (tx.note || tx.category));
        delBtn.dataset.action = 'delete';
        delBtn.dataset.id = tx.id;
        actions.appendChild(editBtn);
        actions.appendChild(delBtn);

        li.appendChild(avatar);
        li.appendChild(main);
        li.appendChild(amount);
        li.appendChild(actions);
        els.list.appendChild(li);
      });
    }

    function render() {
      buildMonthOptions();
      buildCategoryFilterOptions();
      var visible = filterTransactions(transactions, currentFilters());
      renderStats();
      renderBreakdown(visible);
      renderList(visible);
      return visible;
    }

    function resetForm() {
      editingId = null;
      els.form.reset();
      var expenseRadio = els.form.querySelector('input[name="tx-type"][value="expense"]');
      expenseRadio.checked = true;
      fillCategoryOptions(els.category, 'expense', '');
      els.date.value = todayKey();
      els.formError.hidden = true;
      els.submitBtn.textContent = 'Add transaction';
      els.cancelEdit.hidden = true;
      els.formHeading.textContent = 'Add transaction';
    }

    function startEdit(tx) {
      editingId = tx.id;
      var radio = els.form.querySelector('input[name="tx-type"][value="' + tx.type + '"]');
      radio.checked = true;
      fillCategoryOptions(els.category, tx.type, tx.category);
      els.amount.value = tx.amount;
      els.date.value = tx.date;
      els.note.value = tx.note || '';
      els.formError.hidden = true;
      els.submitBtn.textContent = 'Save changes';
      els.cancelEdit.hidden = false;
      els.formHeading.textContent = 'Edit transaction';
      els.amount.focus();
      els.form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    els.form.addEventListener('submit', function (event) {
      event.preventDefault();
      var result = validateTransaction({
        type: selectedType(),
        amount: els.amount.value,
        category: els.category.value,
        date: els.date.value,
        note: els.note.value
      });
      if (!result.ok) {
        els.formError.textContent = result.error;
        els.formError.hidden = false;
        return;
      }
      if (editingId) {
        transactions = transactions.map(function (tx) {
          if (tx.id !== editingId) return tx;
          var updated = result.value;
          updated.id = tx.id;
          updated.createdAt = tx.createdAt;
          return updated;
        });
        say('Transaction updated.');
      } else {
        var made = makeTransaction(result.value);
        transactions.push(made.value);
        say('Transaction added: ' + (result.value.note || result.value.category) + ' — ' + formatMoney(result.value.amount) + '.');
      }
      saveTransactions(transactions);
      resetForm();
      render();
    });

    els.form.addEventListener('change', function (event) {
      if (event.target.name === 'tx-type') {
        fillCategoryOptions(els.category, event.target.value, editingId ? els.category.value : '');
      }
    });

    els.cancelEdit.addEventListener('click', function () {
      resetForm();
      say('Edit cancelled.');
    });

    els.list.addEventListener('click', function (event) {
      var btn = event.target.closest ? event.target.closest('button[data-action]') : null;
      if (!btn) return;
      var tx = transactions.filter(function (t) { return t.id === btn.dataset.id; })[0];
      if (!tx) return;
      if (btn.dataset.action === 'edit') {
        startEdit(tx);
      } else if (btn.dataset.action === 'delete') {
        var label = tx.note || tx.category;
        if (!window.confirm('Delete "' + label + '" (' + formatMoney(tx.amount) + ')? This cannot be undone.')) return;
        transactions = transactions.filter(function (t) { return t.id !== tx.id; });
        if (editingId === tx.id) resetForm();
        saveTransactions(transactions);
        say('Deleted: ' + label + '.');
        render();
      }
    });

    [els.monthFilter, els.categoryFilter, els.typeFilter, els.searchFilter].forEach(function (el) {
      var evtName = el.tagName === 'INPUT' ? 'input' : 'change';
      el.addEventListener(evtName, render);
    });

    els.sampleBtn.addEventListener('click', function () {
      if (transactions.length > 0 &&
          !window.confirm('Replace all current transactions with sample data?')) return;
      transactions = sampleTransactions();
      saveTransactions(transactions);
      resetForm();
      render();
      say('Sample data loaded — 12 transactions across this month and last month.');
    });

    els.exportBtn.addEventListener('click', function () {
      var visible = filterTransactions(transactions, currentFilters());
      if (visible.length === 0) {
        say('Nothing to export — add a transaction or clear the filters first.');
        return;
      }
      var blob = new Blob([toCSV(visible)], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'pocketledger-transactions.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      say('Exported ' + visible.length + ' transaction(s) to CSV.');
    });

    els.clearBtn.addEventListener('click', function () {
      if (transactions.length === 0) { say('There is no data to clear.'); return; }
      if (!window.confirm('Delete ALL transactions? Export a CSV first if you need a backup.')) return;
      transactions = [];
      saveTransactions(transactions);
      resetForm();
      render();
      say('All transactions deleted.');
    });

    fillCategoryOptions(els.category, 'expense', '');
    els.date.value = todayKey();
    render();
    if (demoMode && transactions.length > 0) {
      say('Sample data loaded for demonstration (open without ?demo=1 to start empty in a fresh browser).');
    }
  }

  if (typeof document !== 'undefined' && document.getElementById('tx-form')) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  /* Exported only for the Node unit tests; harmless in the browser. */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      EXPENSE_CATEGORIES: EXPENSE_CATEGORIES,
      INCOME_CATEGORIES: INCOME_CATEGORIES,
      validateTransaction: validateTransaction,
      makeTransaction: makeTransaction,
      summarize: summarize,
      filterTransactions: filterTransactions,
      categoryTotals: categoryTotals,
      toCSV: toCSV,
      formatMoney: formatMoney,
      formatDate: formatDate,
      monthKeyOf: monthKeyOf,
      todayKey: todayKey,
      isValidDateKey: isValidDateKey,
      sampleTransactions: sampleTransactions
    };
  }
})();
