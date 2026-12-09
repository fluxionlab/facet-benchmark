import { click, press, repeat, typeText } from '../actions.mjs';

const W = 5;

export default {
  name: 'form',
  page: 'form.html',
  description: 'Settings/checkout form: 48 controlled fields in 4 sections (text, email, numeric, select, checkbox), per-field validation computed inside each Field component, form-level error/changed counts, a live preview, and a 12-field section shown on demand.',

  verify: [
    ['initial', []],
    ['type into text field', [typeText('#f0', 'Ad')]],
    ['third char makes it valid', [typeText('#f0', 'a')]],
    ['type into email', [typeText('#f1', 'ada')]],
    ['type into numeric', [typeText('#f2', '1234')]],
    ['tick a checkbox', [click('#f4')]],
    ['choose an option', [async (p) => p.selectOption('#f3', 'c')]],
    ['show shipping section', [click('#ship-toggle')]],
    ['type into shipping field', [typeText('#f50', 'x')]],
    ['load record', [click('#load')]],
    ['edit after load', [press('#f0', 'Backspace'), typeText('#f1', '!')]],
    ['hide shipping section', [click('#ship-toggle')]],
    ['reset', [click('#reset')]],
    ['show shipping again', [click('#ship-toggle')]],
    ['load with shipping shown', [click('#load')]],
  ],

  ops: [
    {
      name: 'type',
      title: 'Keystroke in a text field',
      prepare: [...repeat(W, typeText('#f0', 'ab'), press('#f0', 'Backspace'), press('#f0', 'Backspace')), async (p) => p.focus('#f0')],
      run: press(null, 'x'),
      expect: () => document.getElementById('f0').value === 'x' && document.querySelector('.preview dd').textContent === 'x',
    },
    {
      name: 'load',
      title: 'Load a record into 60 fields',
      prepare: repeat(W, click('#load'), click('#reset')),
      run: click('#load'),
      expect: () => document.getElementById('error-count').textContent.trim() === '0 errors',
    },
    {
      name: 'reset',
      title: 'Reset 60 fields (29 errors appear)',
      prepare: [...repeat(W, click('#load'), click('#reset')), click('#load')],
      run: click('#reset'),
      expect: () => document.getElementById('error-count').textContent.trim() === '29 errors',
    },
    {
      name: 'show',
      title: 'Show a 12-field section',
      prepare: repeat(W, click('#ship-toggle'), click('#ship-toggle')),
      run: click('#ship-toggle'),
      expect: () => document.querySelectorAll('#shipping .field').length === 12,
    },
    {
      name: 'hide',
      title: 'Hide a 12-field section',
      prepare: [...repeat(W, click('#ship-toggle'), click('#ship-toggle')), click('#ship-toggle')],
      run: click('#ship-toggle'),
      expect: () => document.getElementById('shipping') === null,
    },
  ],

  memory: {
    neutral: '#error-count',
    checkpoints: [
      { name: 'ready', title: 'Ready (48 fields)', mounted: true, steps: [], expect: () => document.querySelectorAll('.field').length === 48 },
      {
        name: 'session',
        title: '48 fields after a session (load, edit 3 fields, reset, load)',
        mounted: true,
        steps: [click('#load'), typeText('#f0', 'abc'), typeText('#f1', 'x'), click('#f4'), click('#reset'), click('#load')],
        expect: () => document.getElementById('error-count').textContent.trim() === '0 errors',
      },
      { name: 'shown', title: 'Shipping section shown (60 fields)', mounted: true, steps: [click('#ship-toggle')], expect: () => document.querySelectorAll('.field').length === 60 },
      {
        name: 'hidden',
        title: 'Section hidden, after 10 show/hide cycles',
        mounted: true,
        steps: [click('#ship-toggle'), ...repeat(9, click('#ship-toggle'), click('#ship-toggle'))],
        expect: () => document.getElementById('shipping') === null,
      },
      { name: 'shownWarm', title: 'Section shown, after 10 cycles', hidden: true, mounted: true, steps: [click('#ship-toggle')], expect: () => document.querySelectorAll('.field').length === 60 },
      {
        name: 'cycled50',
        title: 'Section hidden, after 50 cycles',
        hidden: true,
        mounted: true,
        steps: [click('#ship-toggle'), ...repeat(39, click('#ship-toggle'), click('#ship-toggle'))],
        expect: () => document.getElementById('shipping') === null,
      },
      {
        name: 'cycled100',
        title: 'Section hidden, after 100 cycles',
        hidden: true,
        mounted: true,
        steps: repeat(50, click('#ship-toggle'), click('#ship-toggle')),
        expect: () => document.getElementById('shipping') === null,
      },
    ],
    derived: [
      { name: 'perFieldFirst', title: 'JS heap added by the first show, per shipping field (KB; incl. one-time code)', unit: 'KB', ratio: true, compute: (c) => (c.shown.js - c.session.js) / 12 / 1024 },
      { name: 'perFieldWarm', title: 'JS heap added by showing again after 10 cycles, per field (KB; excludes pools and slots kept from earlier mounts)', unit: 'KB', compute: (c) => (c.shownWarm.js - c.hidden.js) / 12 / 1024 },
      { name: 'growth', title: 'JS heap growth per show/hide cycle, cycles 51–100 (KB; leak upper bound)', unit: 'KB', compute: (c) => (c.cycled100.js - c.cycled50.js) / 50 / 1024 },
    ],
  },
};
