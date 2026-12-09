#!/usr/bin/env node
// Render a results JSON as Markdown.   node bench/report.mjs results/run-....json
import fs from 'node:fs';

const f1 = (x) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
const kb = (b) => (b / 1024).toFixed(1);
const mb = (b) => (b / 1048576).toFixed(2);
const k2 = (x) => (Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));

export function renderMarkdown(result) {
  const fws = Object.keys(
    Object.values(result.ops)[0]?.results ??
      Object.values(result.memory?.scenarios ?? {})[0]?.summary ??
      Object.values(result.startup ?? {})[0] ??
      {},
  );
  const lines = [];
  lines.push(`Chromium ${result.browser.replace('Chromium ', '')} · ${result.machine.cpu} · ${result.machine.os} · CPU throttle ${result.cpuThrottle}x · ${result.samples} samples per cell`);
  const v = result.versions ?? {};
  const short = (c) => (c ? c.slice(0, 7) : '?');
  const parts = [];
  if (v.facet) parts.push(`facet ${short(v.facet.commit)}${v.facet.dirty ? '+patch' : ''} (delta ${short(v.facet.delta?.commit)})`);
  if (v.solid) parts.push(`solid-js ${v.solid['solid-js']}`);
  if (v.svelte) parts.push(`svelte ${v.svelte.svelte}`);
  if (v.vue) parts.push(`vue ${v.vue.vue}`);
  if (v.tooling) parts.push(`vite ${v.tooling.vite}`);
  if (parts.length) lines.push('', `Versions: ${parts.join(' · ')}${v.bench?.commit ? ` · bench ${short(v.bench.commit)}${v.bench.dirty ? ' (dirty)' : ''}` : ''}`);
  lines.push('');
  lines.push('Cells: median main-thread time in ms (input event → next paint), with the interquartile range and the ratio to the fastest median.');
  const byScenario = {};
  for (const [id, entry] of Object.entries(result.ops)) (byScenario[entry.scenario] ??= []).push([id, entry]);
  for (const [scenario, entries] of Object.entries(byScenario)) {
    lines.push('', `### ${scenario}`, '', `| operation | ${fws.join(' | ')} |`, `|---|${fws.map(() => '---:').join('|')}|`);
    for (const [, entry] of entries) {
      const meds = fws.map((fw) => entry.summary[fw].total.median);
      const best = Math.min(...meds);
      const cells = fws.map((fw, i) => {
        const s = entry.summary[fw].total;
        const ratio = meds[i] / best;
        const txt = `${f1(s.median)} <sub>±${f1((s.p75 - s.p25) / 2)}</sub> (${ratio.toFixed(2)})`;
        return meds[i] === best ? `**${txt}**` : txt;
      });
      lines.push(`| ${entry.title} | ${cells.join(' | ')} |`);
    }
    lines.push('', `<details><summary>script / render / GC split (${scenario})</summary>`, '', 'GC is the part of the total spent in V8 garbage collection during the interaction (it overlaps script).', '', `| operation | ${fws.map((f) => `${f} script / render / GC`).join(' | ')} |`, `|---|${fws.map(() => '---:').join('|')}|`);
    for (const [, entry] of entries) {
      lines.push(`| ${entry.title} | ${fws.map((fw) => `${f1(entry.summary[fw].script.median)} / ${f1(entry.summary[fw].render.median)} / ${f1(entry.summary[fw].gc.median)}`).join(' | ')} |`);
    }
    lines.push('', '</details>');
  }
  if (result.memory && Object.keys(result.memory.scenarios).length) renderMemory(result.memory, fws, lines);
  if (result.startup && Object.keys(result.startup).length) {
    lines.push('', '### startup & size', '', '| page | metric | ' + fws.join(' | ') + ' |', `|---|---|${fws.map(() => '---:').join('|')}|`);
    for (const [scenario, per] of Object.entries(result.startup)) {
      lines.push(`| ${scenario} | JS min+brotli (KB) | ${fws.map((fw) => kb(per[fw].bytes.js.brotli)).join(' | ')} |`);
      lines.push(`| ${scenario} | JS min+gzip (KB) | ${fws.map((fw) => kb(per[fw].bytes.js.gzip)).join(' | ')} |`);
      lines.push(`| ${scenario} | JS minified (KB) | ${fws.map((fw) => kb(per[fw].bytes.js.raw)).join(' | ')} |`);
      lines.push(`| ${scenario} | first contentful paint (ms) | ${fws.map((fw) => f1(per[fw].fcp.median)).join(' | ')} |`);
      lines.push(`| ${scenario} | main-thread busy before FCP (ms) | ${fws.map((fw) => f1(per[fw].busy.median)).join(' | ')} |`);
      lines.push(`| ${scenario} | script before FCP (ms) | ${fws.map((fw) => f1(per[fw].script.median)).join(' | ')} |`);
    }
  }
  return lines.join('\n');
}

function renderMemory(memory, fws, lines) {
  lines.push(
    '',
    '### memory',
    '',
    `JS heap (V8) in MB after a forced full GC, at each application state; lower is better. Median of ${memory.samples} samples <sub>±IQR/2</sub>, no CPU throttling (heap contents do not depend on CPU speed). ` +
      `Every page, even an empty one, carries about ${mb(memory.floor.js.median)} MB that is not the app's (V8's context and built-ins, Playwright's injected script), so compare differences between columns rather than ratios of these totals.`,
    '',
    'Per-unit rows are differences between two states of the same page, so that floor cancels out. The row with ratios is each scenario\'s all-inclusive cost per unit. ' +
      'For the table that is the heap added per live row going from 1,000 to 2,000 rows once warm: it includes any pool or arena growth and no one-time code. ' +
      'For the form and the tree it is what the first mount added, which includes one-time compiled code for every framework. ' +
      'Rows measured "again after 10 cycles" leave out whatever earlier mounts kept allocated for reuse (delta\'s slot arena, for example), so they carry no ratio. ' +
      'The growth row is measured late in a run of load/clear or mount/unmount cycles and is an upper bound on any leak (see METHODOLOGY).',
  );
  for (const [scenario, m] of Object.entries(memory.scenarios)) {
    const shown = m.checkpoints.filter((c) => !c.hidden);
    lines.push('', `#### ${scenario}`, '', `| state | ${fws.join(' | ')} |`, `|---|${fws.map(() => '---:').join('|')}|`);
    for (const cp of shown) {
      const meds = fws.map((fw) => m.summary[fw].checkpoints[cp.name].js.median);
      const best = Math.min(...meds);
      const cells = fws.map((fw, i) => {
        const s = m.summary[fw].checkpoints[cp.name].js;
        const txt = `${mb(s.median)} <sub>±${mb((s.p75 - s.p25) / 2)}</sub>`;
        return meds[i] === best ? `**${txt}**` : txt;
      });
      lines.push(`| ${cp.title} | ${cells.join(' | ')} |`);
    }
    for (const d of m.derived) {
      const meds = fws.map((fw) => m.summary[fw].derived[d.name].median);
      const best = Math.min(...meds);
      const cells = fws.map((fw, i) => {
        const s = m.summary[fw].derived[d.name];
        const txt = `${k2(s.median)} <sub>±${k2((s.p75 - s.p25) / 2)}</sub>${d.ratio ? ` (${(meds[i] / best).toFixed(2)})` : ''}`;
        return d.ratio && meds[i] === best ? `**${txt}**` : txt;
      });
      lines.push(`| ${d.title} | ${cells.join(' | ')} |`);
    }
    lines.push('', `<details><summary>DOM side (${scenario})</summary>`, '');
    lines.push('Live DOM nodes / JS event listeners (exact counts after GC), for every state the script visits:', '', `| state | ${fws.join(' | ')} |`, `|---|${fws.map(() => '---:').join('|')}|`);
    for (const cp of m.checkpoints) {
      lines.push(`| ${cp.title} | ${fws.map((fw) => `${m.summary[fw].checkpoints[cp.name].nodes.median} / ${m.summary[fw].checkpoints[cp.name].listeners.median}`).join(' | ')} |`);
    }
    const mounted = shown.filter((c) => c.mounted);
    if (mounted.length && fws.every((fw) => Number.isFinite(m.summary[fw].checkpoints[mounted[0].name].dom.median))) {
      lines.push('', 'Blink (DOM, style, layout) heap in MB, for states with the content mounted:', '', `| state | ${fws.join(' | ')} |`, `|---|${fws.map(() => '---:').join('|')}|`);
      for (const cp of mounted) lines.push(`| ${cp.title} | ${fws.map((fw) => mb(m.summary[fw].checkpoints[cp.name].dom.median)).join(' | ')} |`);
    }
    lines.push('', '</details>');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node bench/report.mjs results/<run>.json');
    process.exit(1);
  }
  console.log(renderMarkdown(JSON.parse(fs.readFileSync(file, 'utf8'))));
}
