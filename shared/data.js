// Deterministic data shared by every JavaScript implementation.
// frameworks/facet/src/shared/data.mbt is a line-by-line MoonBit port; the
// verify step (bench/verify.mjs) proves both produce identical DOM.

// Park–Miller "minimal standard" PRNG. 16807 * (2^31 - 1) < 2^53, so the
// product is exact in a JS double and in a MoonBit Int64.
let seed = 1;
export function resetRandom(s = 1) {
  seed = s;
}
export function random(n) {
  seed = (seed * 16807) % 2147483647;
  return seed % n;
}

const FIRST = [
  'Ada', 'Alan', 'Barbara', 'Brian', 'Claude', 'Donald', 'Edsger', 'Frances',
  'Grace', 'Guido', 'Hedy', 'Ivan', 'James', 'Joan', 'John', 'Ken',
  'Leslie', 'Linus', 'Margaret', 'Niklaus', 'Radia', 'Robin', 'Shafi', 'Sophie',
  'Tim', 'Tony', 'Vint', 'Whitfield', 'Yukihiro', 'Zhang',
];
const LAST = [
  'Allen', 'Backus', 'Cerf', 'Dijkstra', 'Diffie', 'Engelbart', 'Floyd', 'Goldwasser',
  'Hamilton', 'Hopper', 'Hoare', 'Kay', 'Knuth', 'Lamport', 'Liskov', 'Lovelace',
  'McCarthy', 'Milner', 'Naur', 'Perlman', 'Ritchie', 'Rossum', 'Shannon', 'Sutherland',
  'Thompson', 'Torvalds', 'Turing', 'Wilson', 'Wirth', 'Yao',
];
export const STATUSES = ['active', 'paused', 'error'];

let nextId = 1;
export function resetIds() {
  nextId = 1;
}

/** One table row as plain data. Frameworks wrap it in their own reactive state. */
export function buildRows(count) {
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = {
      id: nextId++,
      name: FIRST[random(FIRST.length)] + ' ' + LAST[random(LAST.length)],
      status: STATUSES[random(10) < 7 ? 0 : random(2) + 1],
      amount: random(1000000), // cents
    };
  }
  return out;
}

/** 1234567 cents -> "12345.67". Hand-written so every implementation does the same work. */
export function formatAmount(cents) {
  const whole = Math.floor(cents / 100);
  const frac = cents % 100;
  return whole + '.' + (frac < 10 ? '0' : '') + frac;
}

export function compareRows(key, dir) {
  // dir: 1 ascending, -1 descending; ties fall back to id so the order is total.
  if (key === 'name') {
    return (a, b) => (a.name < b.name ? -dir : a.name > b.name ? dir : a.id - b.id);
  }
  if (key === 'amount') {
    return (a, b) => (a.amount - b.amount) * dir || a.id - b.id;
  }
  return (a, b) => (a.id - b.id) * dir;
}

export function nextStatus(s) {
  return s === 'active' ? 'paused' : s === 'paused' ? 'error' : 'active';
}

// ---------------------------------------------------------------- form ----
const FIELD_KINDS = ['text', 'email', 'number', 'select', 'checkbox'];
const KIND_LABEL = { text: 'Text', email: 'Email', number: 'Number', select: 'Choice', checkbox: 'Flag' };
export const SECTION_TITLES = ['Account', 'Profile', 'Billing', 'Preferences'];
export const SELECT_OPTIONS = [
  ['', 'Choose…'],
  ['a', 'Option A'],
  ['b', 'Option B'],
  ['c', 'Option C'],
  ['d', 'Option D'],
];

function makeField(i) {
  const kind = FIELD_KINDS[i % 5];
  return { id: `f${i}`, index: i, label: `${KIND_LABEL[kind]} ${i + 1}`, kind, required: kind !== 'number' && kind !== 'checkbox' };
}

/** 4 sections x 12 fields, plus a 12-field shipping section shown on demand. */
export function buildForm() {
  let i = 0;
  const sections = SECTION_TITLES.map((title) => {
    const fields = [];
    for (let k = 0; k < 12; k++) fields.push(makeField(i++));
    return { title, fields };
  });
  const shipping = [];
  for (let k = 0; k < 12; k++) shipping.push(makeField(i++));
  return { sections, shipping };
}

export function initialValue(field) {
  return field.kind === 'checkbox' ? false : '';
}

/** The "saved record" loaded by the Load button. */
export function sampleValue(field) {
  const i = field.index;
  switch (field.kind) {
    case 'text': return `Sample ${i}`;
    case 'email': return `user${i}@example.com`;
    case 'number': return String(i % 101);
    case 'select': return 'b';
    default: return true;
  }
}

function isSmallNumber(v) {
  if (v.length < 1 || v.length > 3) return false;
  let n = 0;
  for (let k = 0; k < v.length; k++) {
    const c = v.charCodeAt(k);
    if (c < 48 || c > 57) return false;
    n = n * 10 + (c - 48);
  }
  return n <= 100;
}

/** Returns an error message, or '' when the value is valid. */
export function validate(field, value) {
  if (field.kind === 'checkbox') return '';
  if (value === '') return field.required ? 'Required' : '';
  if (field.kind === 'email' && !value.includes('@')) return 'Enter a valid email';
  if (field.kind === 'number' && !isSmallNumber(value)) return 'Enter a number from 0 to 100';
  if (field.kind === 'text' && value.length < 3) return 'At least 3 characters';
  return '';
}

// ---------------------------------------------------------------- tree ----
/** 5 top-level folders x 10 sub-folders x 20 files = 1,055 nodes. */
export function buildTree() {
  let id = 0;
  const roots = [];
  for (let a = 1; a <= 5; a++) {
    const top = { id: ++id, name: `folder-${a}`, expanded: false, children: [] };
    for (let b = 1; b <= 10; b++) {
      const sub = { id: ++id, name: `folder-${a}-${b}`, expanded: false, children: [] };
      for (let c = 1; c <= 20; c++) {
        sub.children.push({ id: ++id, name: `file-${a}-${b}-${c}.txt`, size: random(100000) + 1, children: null });
      }
      top.children.push(sub);
    }
    roots.push(top);
  }
  return roots;
}

/** 1536 bytes -> "1.5 KB" / "0.00 MB" (integer arithmetic, rounded half up). */
export function formatSize(bytes, unit) {
  if (unit === 'MB') {
    const h = Math.floor((bytes * 100 + 524288) / 1048576);
    const f = h % 100;
    return Math.floor(h / 100) + '.' + (f < 10 ? '0' : '') + f + ' MB';
  }
  const t = Math.floor((bytes * 10 + 512) / 1024);
  return Math.floor(t / 10) + '.' + (t % 10) + ' KB';
}

export function totalSize(node) {
  if (!node.children) return node.size;
  let sum = 0;
  for (const child of node.children) sum += totalSize(child);
  return sum;
}

/** Depth-first visit of every file. */
export function forEachFile(nodes, fn) {
  for (const node of nodes) {
    if (node.children) forEachFile(node.children, fn);
    else fn(node);
  }
}

export function forEachFolder(nodes, fn) {
  for (const node of nodes) {
    if (node.children) {
      fn(node);
      forEachFolder(node.children, fn);
    }
  }
}
