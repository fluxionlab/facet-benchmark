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
};
