// Memory: what each implementation keeps alive at named application states.
//
// A scenario's `memory` block is a script of checkpoints. One sample walks the
// whole script in a fresh browser context: run the checkpoint's steps (real
// input events, as everywhere else), check its postcondition, force a full GC,
// then read
//   js        = V8 heap in use (Runtime.getHeapUsage.usedSize): the app's
//               state, the framework's data structures, compiled code
//   dom       = Blink's garbage-collected heap (embedderHeapUsedSize): DOM
//               nodes, styles, layout objects
//   nodes, listeners, documents = Blink's live object counters
//               (Memory.getDOMCounters), exact counts after the GC.
// `derived` values (per-row cost, growth per cycle) are computed per sample
// from two checkpoints at the same warm-up level, so JIT code and the
// harness's own heap cancel out.
//
// Heap contents do not depend on CPU speed, so this pass always runs without
// CPU throttling.
import { openPage } from './browser.mjs';
import { runSteps, settle } from './actions.mjs';
import { summarize } from './stats.mjs';

const FIELDS = ['js', 'dom', 'nodes', 'listeners', 'documents'];

export async function snapshotMemory(page, cdp) {
  await settle(page);
  // Two full collections, with a frame in between, so objects released by
  // finalizers or weak callbacks of the first one are gone too.
  for (let i = 0; i < 2; i++) {
    await cdp.send('HeapProfiler.collectGarbage');
    await settle(page);
  }
  const heap = await cdp.send('Runtime.getHeapUsage');
  const dom = await cdp.send('Memory.getDOMCounters');
  return {
    js: heap.usedSize,
    dom: heap.embedderHeapUsedSize ?? null,
    nodes: dom.nodes,
    listeners: dom.jsEventListeners,
    documents: dom.documents,
  };
}

// Load Playwright's injected scripts (used by click / focus / locators) before
// the first reading, with the same kinds of calls the steps use later, so the
// harness's own heap is the same at every checkpoint. The harness's heap
// stops growing after three rounds (it grows ~30 KB on each of the first two).
async function prime(page, neutral, rounds = 3) {
  await page.locator(neutral).first().waitFor();
  for (let i = 0; i < rounds; i++) {
    await page.click(neutral);
    await page.focus(neutral);
    await settle(page);
  }
}

async function waitFor(page, expect) {
  if (!expect) return true;
  for (let t = 0; t < 60; t++) {
    if (await page.evaluate(expect)) return true;
    await page.waitForTimeout(50);
  }
  return false;
}

async function sampleScenario(browser, url, spec) {
  const { context, page, cdp, errors } = await openPage(browser, url);
  try {
    await prime(page, spec.neutral);
    const checkpoints = {};
    let drift = null;
    for (const cp of spec.checkpoints) {
      await runSteps(page, cp.steps);
      if (!(await waitFor(page, cp.expect))) throw new Error(`memory checkpoint '${cp.name}': postcondition failed`);
      checkpoints[cp.name] = await snapshotMemory(page, cdp);
      if (drift === null) {
        // Self-test of the priming: repeating the neutral input must not move
        // the heap, or the harness would leak into every difference below.
        await prime(page, spec.neutral, 1);
        drift = (await snapshotMemory(page, cdp)).js - checkpoints[cp.name].js;
      }
    }
    if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
    const derived = Object.fromEntries(spec.derived.map((d) => [d.name, d.compute(checkpoints)]));
    return { checkpoints, derived, drift };
  } finally {
    await context.close();
  }
}

// The same harness on a page with no app: what every page holds before any
// framework code runs (V8 context and built-ins, Playwright's injected script).
async function sampleFloor(browser, origin) {
  const { context, page, cdp } = await openPage(browser, 'about:blank', { waitForApp: false });
  try {
    await page.route(`${origin}/__empty`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><div id="app"><p class="n">empty</p></div>' }));
    await page.goto(`${origin}/__empty`, { waitUntil: 'load' });
    await prime(page, 'p.n');
    return await snapshotMemory(page, cdp);
  } finally {
    await context.close();
  }
}

function shuffle(a, seed) {
  const r = [...a];
  let s = seed + 7;
  for (let i = r.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export async function measureMemory(browser, origin, frameworks, scenarios, { samples = 5, log = console.log } = {}) {
  const out = { cpuThrottle: 1, samples, floor: null, scenarios: {} };
  const floor = [];
  for (let i = 0; i < samples; i++) floor.push(await sampleFloor(browser, origin));
  out.floor = Object.fromEntries(FIELDS.map((k) => [k, summarize(floor.map((s) => s[k]))]));
  for (const scenario of scenarios) {
    const spec = scenario.memory;
    if (!spec) continue;
    const results = Object.fromEntries(frameworks.map((f) => [f, []]));
    for (let round = 0; round < samples; round++) {
      for (const fw of shuffle(frameworks, round * 13 + scenario.name.length)) {
        let sample;
        for (let attempt = 0; attempt < 3 && !sample; attempt++) {
          try {
            sample = await sampleScenario(browser, `${origin}/${fw}/${scenario.page}`, spec);
          } catch (e) {
            log(`  ! memory ${scenario.name}/${fw} attempt ${attempt + 1}: ${e.message}`);
          }
        }
        if (!sample) throw new Error(`memory ${scenario.name}/${fw} failed 3 times`);
        results[fw].push(sample);
      }
    }
    const summary = {};
    for (const fw of frameworks) {
      const rs = results[fw];
      summary[fw] = {
        checkpoints: Object.fromEntries(
          spec.checkpoints.map((cp) => [cp.name, Object.fromEntries(FIELDS.map((k) => [k, summarize(rs.map((r) => r.checkpoints[cp.name][k] ?? NaN))]))]),
        ),
        derived: Object.fromEntries(spec.derived.map((d) => [d.name, summarize(rs.map((r) => r.derived[d.name]))])),
        drift: summarize(rs.map((r) => r.drift)),
      };
      const maxDrift = Math.max(...rs.map((r) => Math.abs(r.drift)));
      if (maxDrift > 32 * 1024) log(`  ! memory ${scenario.name}/${fw}: harness drift up to ${(maxDrift / 1024).toFixed(1)} KB`);
    }
    out.scenarios[scenario.name] = {
      checkpoints: spec.checkpoints.map(({ name, title, hidden = false, mounted = false }) => ({ name, title, hidden, mounted })),
      derived: spec.derived.map(({ name, title, unit, ratio = false }) => ({ name, title, unit, ratio })),
      results,
      summary,
    };
    log(`  memory ${scenario.name} done`);
  }
  return out;
}
