// Normalized DOM snapshot used for the cross-framework equivalence gate.
// Ignores only what cannot affect rendering cost meaningfully:
//  - comment nodes (framework anchors/markers),
//  - how text is split into Text nodes (adjacent runs are merged),
//  - whitespace differences inside a run (collapsed),
//  - class token order,
//  - the value of HTML boolean attributes (presence is what counts).
// Form state is compared through live DOM properties (value / checked).
export function domSnapshot() {
  const BOOLEAN = new Set(['novalidate', 'disabled', 'readonly', 'required', 'multiple', 'hidden', 'open', 'autofocus']);
  const lines = [];
  const walk = (el, depth) => {
    const pad = '  '.repeat(depth);
    const isControl = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
    const attrs = [...el.attributes]
      .filter((a) => !(isControl && (a.name === 'value' || a.name === 'checked')) && a.name !== 'selected')
      .map((a) =>
        a.name === 'class' ? `class="${[...el.classList].sort().join(' ')}"` : BOOLEAN.has(a.name) ? a.name : `${a.name}="${a.value}"`,
      )
      .filter((a) => a !== 'class=""')
      .sort();
    if (el instanceof HTMLInputElement) {
      attrs.push(el.type === 'checkbox' || el.type === 'radio' ? `:checked=${el.checked}` : `:value="${el.value}"`);
    }
    if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) attrs.push(`:value="${el.value}"`);
    lines.push(`${pad}<${el.tagName.toLowerCase()}${attrs.length ? ' ' + attrs.join(' ') : ''}>`);
    let text = '';
    const flush = () => {
      const t = text.replace(/\s+/g, ' ').trim();
      if (t) lines.push(`${pad}  "${t}"`);
      text = '';
    };
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) text += node.data;
      else if (node.nodeType === Node.ELEMENT_NODE) {
        flush();
        walk(node, depth + 1);
      }
    }
    flush();
  };
  for (const child of document.getElementById('app').children) walk(child, 0);
  return lines.join('\n');
}
