// Startup cost and bundle size per scenario page.
//  * bytes: every JS / CSS asset the page loads, raw + gzip(9) + brotli(11)
//  * cold load (fresh context, no cache, no CPU warm-up), traced:
//      fcp    = navigation start -> first contentful paint (the app renders
//               client-side, so this is "time until the app is visible")
//      script = JS compile + evaluate + run time before FCP
//      busy   = all renderer main-thread work before FCP
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { openPage } from './browser.mjs';
import { summarize } from './stats.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = new Set(['EvaluateScript', 'v8.evaluateModule', 'v8.compile', 'v8.compileModule', 'FunctionCall', 'RunMicrotasks', 'EventDispatch', 'TimerFire', 'v8.parseOnBackground']);

function union(iv) {
  iv.sort((a, b) => a[0] - b[0]);
  let t = 0;
  let c = null;
  for (const [s, e] of iv) {
    if (!c || s > c[1]) {
      if (c) t += c[1] - c[0];
      c = [s, e];
    } else if (e > c[1]) c[1] = e;
  }
  return c ? t + c[1] - c[0] : t;
}

export function bundleBytes(fw, scenario) {
  const html = fs.readFileSync(path.join(root, 'dist', fw, scenario.page), 'utf8');
  const assets = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  const out = { js: { raw: 0, gzip: 0, brotli: 0 }, css: { raw: 0, gzip: 0, brotli: 0 } };
  for (const a of new Set(assets)) {
    const buf = fs.readFileSync(path.join(root, 'dist', fw, a));
    const kind = a.endsWith('.js') ? 'js' : 'css';
    out[kind].raw += buf.length;
    out[kind].gzip += zlib.gzipSync(buf, { level: 9 }).length;
    out[kind].brotli += zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  }
  return out;
}

async function coldLoad(browser, url, cpu) {
  const { context, page } = await openPage(browser, 'about:blank', { cpuThrottle: cpu, waitForApp: false });
  try {
    await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'loading', 'blink.user_timing', 'toplevel'] });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('#app')?.firstElementChild != null);
    await page.waitForTimeout(300);
    const trace = JSON.parse((await browser.stopTracing()).toString()).traceEvents;
    const fcpEvent = trace.find((e) => e.name === 'firstContentfulPaint');
    const nav = trace.find((e) => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL?.startsWith('http'));
    if (!fcpEvent || !nav) throw new Error('missing navigationStart/firstContentfulPaint');
    const main = `${fcpEvent.pid}:${fcpEvent.tid}`;
    const events = trace.filter((e) => e.ph === 'X' && `${e.pid}:${e.tid}` === main && e.ts >= nav.ts && e.ts < fcpEvent.ts);
    const clip = (es) => es.map((e) => [e.ts, Math.min(e.ts + e.dur, fcpEvent.ts)]);
    return {
      fcp: (fcpEvent.ts - nav.ts) / 1000,
      script: union(clip(events.filter((e) => SCRIPT.has(e.name)))) / 1000,
      busy: union(clip(events.filter((e) => e.name === 'RunTask'))) / 1000,
    };
  } finally {
    await context.close();
  }
}

export async function measureStartup(browser, origin, frameworks, scenarios, opts) {
  const out = {};
  for (const scenario of scenarios) {
    out[scenario.name] = {};
    const samples = Object.fromEntries(frameworks.map((f) => [f, []]));
    for (let i = 0; i < opts.samples; i++) {
      // Rotate the order each round so no framework always loads first.
      const order = frameworks.map((_, k) => frameworks[(k + i) % frameworks.length]);
      for (const fw of order) samples[fw].push(await coldLoad(browser, `${origin}/${fw}/${scenario.page}`, opts.cpu));
    }
    for (const fw of frameworks) {
      out[scenario.name][fw] = {
        bytes: bundleBytes(fw, scenario),
        fcp: summarize(samples[fw].map((s) => s.fcp)),
        script: summarize(samples[fw].map((s) => s.script)),
        busy: summarize(samples[fw].map((s) => s.busy)),
        raw: samples[fw],
      };
    }
    console.log(`  startup ${scenario.name} done`);
  }
  return out;
}
