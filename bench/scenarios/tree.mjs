import { click, repeat } from '../actions.mjs';

const W = 5;
const top = (n) => `.app > ul.tree > li:nth-child(${n})`;
const sub = (a, b) => `${top(a)} > ul > li:nth-child(${b})`;
const file = (a, b, c) => `${sub(a, b)} > ul > li:nth-child(${c})`;
const nodeCount = (n) => new Function(`return document.querySelectorAll('.node').length === ${n}`);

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

  memory: {
    neutral: `${top(1)} > .node > .size`,
    checkpoints: [
      { name: 'ready', title: 'Ready (5 root folders)', steps: [], expect: nodeCount(5) },
      { name: 'expanded', title: 'Expanded (1,055 nodes)', mounted: true, steps: [click('#expand-all')], expect: nodeCount(1055) },
      {
        name: 'session',
        title: 'Expanded, after a session (3 selections, 2 unit switches, 10 size syncs, folder-1 closed and reopened)',
        mounted: true,
        steps: [
          ...[2, 4, 6].map((c) => click(`${file(1, 1, c)} > .node > button.name`)),
          click('#unit'),
          click('#unit'),
          ...repeat(10, click('#sync')),
          click(`${top(1)} > .node > button.toggle`),
          click(`${top(1)} > .node > button.toggle`),
        ],
        expect: nodeCount(1055),
      },
      {
        name: 'collapsed',
        title: 'Collapsed, after 10 expand/collapse cycles',
        steps: [click('#collapse-all'), ...repeat(9, click('#expand-all'), click('#collapse-all'))],
        expect: nodeCount(5),
      },
      { name: 'expandedWarm', title: 'Expanded, after 10 cycles', hidden: true, mounted: true, steps: [click('#expand-all')], expect: nodeCount(1055) },
      { name: 'cycled50', title: 'Collapsed, after 50 cycles', hidden: true, steps: [click('#collapse-all'), ...repeat(39, click('#expand-all'), click('#collapse-all'))], expect: nodeCount(5) },
      { name: 'cycled100', title: 'Collapsed, after 100 cycles', hidden: true, steps: repeat(50, click('#expand-all'), click('#collapse-all')), expect: nodeCount(5) },
    ],
    derived: [
      { name: 'perNodeFirst', title: 'JS heap added by the first expand, per node (KB; incl. one-time code)', unit: 'KB', ratio: true, compute: (c) => (c.expanded.js - c.ready.js) / 1050 / 1024 },
      { name: 'perNodeWarm', title: 'JS heap added by expanding again after 10 cycles, per node (KB; excludes pools and slots kept from earlier mounts)', unit: 'KB', compute: (c) => (c.expandedWarm.js - c.collapsed.js) / 1050 / 1024 },
      { name: 'growth', title: 'JS heap growth per expand/collapse cycle, cycles 51–100 (KB; leak upper bound)', unit: 'KB', compute: (c) => (c.cycled100.js - c.cycled50.js) / 50 / 1024 },
    ],
  },
};
