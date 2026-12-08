#!/usr/bin/env node
// Render a results JSON as Markdown.   node bench/report.mjs results/run-....json
import fs from 'node:fs';

const f1 = (x) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
const kb = (b) => (b / 1024).toFixed(1);

export function renderMarkdown(result) {
  const fws = Object.keys(Object.values(result.ops)[0]?.results ?? Object.values(Object.values(result.startup)[0] ?? {})[0] ?? {});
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
    lines.push('', `<details><summary>script / render split (${scenario})</summary>`, '', `| operation | ${fws.map((f) => `${f} script / render`).join(' | ')} |`, `|---|${fws.map(() => '---:').join('|')}|`);
    for (const [, entry] of entries) {
      lines.push(`| ${entry.title} | ${fws.map((fw) => `${f1(entry.summary[fw].script.median)} / ${f1(entry.summary[fw].render.median)}`).join(' | ')} |`);
    }
    lines.push('', '</details>');
  }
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node bench/report.mjs results/<run>.json');
    process.exit(1);
  }
  console.log(renderMarkdown(JSON.parse(fs.readFileSync(file, 'utf8'))));
}
