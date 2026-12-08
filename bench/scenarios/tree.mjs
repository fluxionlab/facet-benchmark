import { click, repeat } from '../actions.mjs';

const W = 5;
const top = (n) => `.app > ul.tree > li:nth-child(${n})`;
const sub = (a, b) => `${top(a)} > ul > li:nth-child(${b})`;
const file = (a, b, c) => `${sub(a, b)} > ul > li:nth-child(${c})`;

export default {
  name: 'tree',
  page: 'tree.html',
  description: 'File explorer: recursive TreeNode component (1,055 nodes when fully expanded), expanded/selected/unit UI state shared through context, folder sizes derived from their subtree.',

  verify: [
    ['initial', []],
    ['expand folder 1', [click(`${top(1)} > .node > button.toggle`)]],
    ['expand folder 1-2', [click(`${sub(1, 2)} > .node > button.toggle`)]],
    ['select a file', [click(`${file(1, 2, 3)} > .node > button.name`)]],
    ['switch units', [click('#unit')]],
    ['sync sizes', [click('#sync')]],
    ['expand all', [click('#expand-all')]],
    ['select a folder', [click(`${sub(4, 7)} > .node > button.name`)]],
    ['collapse folder 4', [click(`${top(4)} > .node > button.toggle`)]],
    ['switch units back', [click('#unit')]],
    ['sync while partly collapsed', [click('#sync')]],
    ['collapse all', [click('#collapse-all')]],
    ['expand all again', [click('#expand-all')]],
  ],

  ops: [
    {
      name: 'expand-all',
      title: 'Expand all (mount 1,050 nodes)',
      prepare: repeat(W, click('#expand-all'), click('#collapse-all')),
      run: click('#expand-all'),
      expect: () => document.querySelectorAll('.node').length === 1055,
    },
    {
      name: 'collapse-all',
      title: 'Collapse all (unmount 1,050 nodes)',
      prepare: [...repeat(W, click('#expand-all'), click('#collapse-all')), click('#expand-all')],
      run: click('#collapse-all'),
      expect: () => document.querySelectorAll('.node').length === 5,
    },
    {
      name: 'toggle',
      title: 'Expand one folder (210 nodes)',
      prepare: [...repeat(W, click('#expand-all'), click('#collapse-all')), click('#expand-all'), click(`${top(1)} > .node > button.toggle`)],
      run: click(`${top(1)} > .node > button.toggle`),
      expect: () => document.querySelectorAll('.node').length === 1055,
    },
    {
      name: 'select',
      title: 'Select a node',
      prepare: [click('#expand-all'), ...[1, 2, 3, 4, 5].map((c) => click(`${file(1, 1, c)} > .node > button.name`))],
      run: click(`${file(1, 1, 7)} > .node > button.name`),
      expect: () =>
        document.querySelectorAll('.node.selected').length === 1 &&
        document.querySelector('.node.selected .name').textContent === 'file-1-1-7.txt',
    },
    {
      name: 'unit',
      title: 'Change a context setting (1,055 nodes)',
      prepare: [click('#expand-all'), ...repeat(W, click('#unit'), click('#unit'))],
      run: click('#unit'),
      expect: () => document.querySelector('.node .size').textContent.endsWith(' MB'),
    },
    {
      name: 'sync',
      title: 'Live size sync (100 files + folder totals)',
      prepare: [click('#expand-all'), ...repeat(W, click('#sync'))],
      run: click('#sync'),
      expect: () => document.querySelectorAll('.node .size')[2].textContent === '22.3 KB',
    },
  ],
};
