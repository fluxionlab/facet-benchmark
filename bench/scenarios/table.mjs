import { click, press, repeat, typeText } from '../actions.mjs';

const W = 5; // warm-up repetitions before every measured operation

export default {
  name: 'table',
  page: 'table.html',
  description: 'Admin data grid: 5 columns, reactive rows, search filter, sortable headers, live updates, selection, row actions and a derived footer total.',

  // Untimed correctness walk-through: the normalized DOM after every step must be
  // identical across all implementations (bench/verify.mjs).
  verify: [
    ['initial', []],
    ['load', [click('#load')]],
    ['update', [click('#update')]],
    ['update again', [click('#update')]],
    ['select row 5', [click('tbody > tr:nth-child(5) button.name')]],
    ['select row 9', [click('tbody > tr:nth-child(9) button.name')]],
    ['sort amount asc', [click('#sort-amount')]],
    ['sort amount desc', [click('#sort-amount')]],
    ['sort name', [click('#sort-name')]],
    ['sort id', [click('#sort-id')]],
    ['filter "h"', [typeText('#search', 'h')]],
    ['filter "ha"', [typeText('#search', 'a')]],
    ['update while filtered', [click('#update')]],
    ['remove row 2 while filtered', [click('tbody > tr:nth-child(2) button.remove')]],
    ['clear filter', [press('#search', 'Backspace'), press('#search', 'Backspace')]],
    ['remove row 3', [click('tbody > tr:nth-child(3) button.remove')]],
    ['append', [click('#append')]],
    ['sort name after append', [click('#sort-name')]],
    ['replace', [click('#load')]],
    ['clear', [click('#clear')]],
    ['load after clear', [click('#load')]],
  ],

  // Timed operations. `prepare` runs untimed (including warm-up), then `run`
  // is the single measured interaction and `expect` must hold afterwards.
  ops: [
    {
      name: 'create',
      title: 'Create 1,000 rows',
      prepare: repeat(W, click('#load'), click('#clear')),
      run: click('#load'),
      expect: () => document.querySelectorAll('tbody > tr').length === 1000,
    },
    {
      name: 'replace',
      title: 'Replace all 1,000 rows',
      prepare: repeat(W, click('#load')),
      run: click('#load'),
      expect: () =>
        document.querySelectorAll('tbody > tr').length === 1000 &&
        document.querySelector('tbody > tr > td').textContent === '5001',
    },
    {
      name: 'update',
      title: 'Live update: every 10th row (3 fields)',
      prepare: [click('#load'), ...repeat(W, click('#update'))],
      run: click('#update'),
      expect: () => document.querySelector('tbody > tr button.name').textContent.endsWith(' ! ! ! ! ! !'),
    },
    {
      name: 'select',
      title: 'Select a row',
      prepare: [click('#load'), ...[1, 2, 3, 4, 5].map((i) => click(`tbody > tr:nth-child(${i}) button.name`))],
      run: click('tbody > tr:nth-child(7) button.name'),
      expect: () =>
        document.querySelectorAll('tr.selected').length === 1 &&
        document.querySelector('tbody > tr:nth-child(7)').classList.contains('selected'),
    },
    {
      name: 'sort',
      title: 'Sort 1,000 rows by a column',
      prepare: [click('#load'), ...repeat(W, click('#sort-amount'), click('#sort-id'))],
      run: click('#sort-amount'),
      expect: () => {
        const cells = [...document.querySelectorAll('tbody td.c-amount')].map((td) => parseFloat(td.textContent));
        return cells.length === 1000 && cells.every((v, i) => i === 0 || cells[i - 1] <= v);
      },
    },
    {
      name: 'filter',
      title: 'Search keystroke (1,000 → 396 rows)',
      prepare: [click('#load'), ...repeat(W, typeText('#search', 'h'), press('#search', 'Backspace')), async (p) => p.focus('#search')],
      run: press(null, 'h'),
      expect: () => document.querySelectorAll('tbody > tr').length === 396,
    },
    {
      name: 'unfilter',
      title: 'Clear search (396 → 1,000 rows)',
      prepare: [click('#load'), ...repeat(W, typeText('#search', 'h'), press('#search', 'Backspace')), typeText('#search', 'h')],
      run: press(null, 'Backspace'),
      expect: () => document.querySelectorAll('tbody > tr').length === 1000,
    },
    {
      name: 'remove',
      title: 'Remove one row',
      prepare: [click('#load'), ...repeat(W, click('tbody > tr:nth-child(5) button.remove'))],
      run: click('tbody > tr:nth-child(5) button.remove'),
      expect: () => document.querySelectorAll('tbody > tr').length === 994,
    },
    {
      name: 'append',
      title: 'Append 200 rows to 1,000',
      prepare: [...repeat(W, click('#load'), click('#append')), click('#load')],
      run: click('#append'),
      expect: () => document.querySelectorAll('tbody > tr').length === 1200,
    },
    {
      name: 'clear',
      title: 'Clear 1,000 rows',
      prepare: [...repeat(W, click('#load'), click('#clear')), click('#load')],
      run: click('#clear'),
      expect: () => document.querySelectorAll('tbody > tr').length === 0,
    },
  ],
};
