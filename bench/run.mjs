#!/usr/bin/env node
// Timed benchmark runner.
//
//   node bench/run.mjs [--samples 10] [--cpu 1] [--only table:create,table:sort]
//                      [--frameworks facet,vue] [--scenarios table] [--skip-verify]
//                      [--memory-samples 5] [--skip-memory] [--skip-startup]
//
// Method (see docs/METHODOLOGY.md):
//  * every sample runs in a fresh browser context (fresh page, cold caches),
//  * frameworks are interleaved round-robin in a shuffled order per round,
//  * `prepare` (state setup + warm-up) is untimed; then a forced GC, then
//    a Chrome trace is recorded around the single measured real input event,
//  * the op's postcondition must hold afterwards or the sample is rejected.
// Memory (retained heap at named app states) is a separate pass, see
// bench/memory.mjs; `--only table:memory` selects it alone.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage } from './browser.mjs';
import { startServer } from './server.mjs';
import { runSteps, settle } from './actions.mjs';
import { analyzeTrace } from './trace.mjs';
import { loadScenarios, FRAMEWORKS } from './registry.mjs';
import { verify } from './verify.mjs';
import { frameworkVersions, machine } from './env.mjs';
import { summarize } from './stats.mjs';
import { measureStartup } from './startup.mjs';
import { measureMemory } from './memory.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const o = { samples: 10, memorySamples: 5, cpu: 1, frameworks: FRAMEWORKS, scenarios: undefined, only: null, verify: true, startup: true, memory: true, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--samples') o.samples = Number(next());
    else if (a === '--cpu') o.cpu = Number(next());
    else if (a === '--frameworks') o.frameworks = next().split(',');
    else if (a === '--scenarios') o.scenarios = next().split(',');
    else if (a === '--only') o.only = new Set(next().split(','));
    else if (a === '--skip-verify') o.verify = false;
    else if (a === '--skip-startup') o.startup = false;
    else if (a === '--memory-samples') o.memorySamples = Number(next());
    else if (a === '--skip-memory') o.memory = false;
    else if (a === '--out') o.out = next();
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

function shuffle(a, seed) {
  const r = [...a];
  let s = seed + 1;
  for (let i = r.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

const TRACE_CATEGORIES = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'toplevel'];

async function measureOp(browser, origin, fw, scenario, op, cpu) {
  const { context, page, cdp, errors } = await openPage(browser, `${origin}/${fw}/${scenario.page}`, { cpuThrottle: cpu });
  try {
    await runSteps(page, op.prepare);
    await cdp.send('HeapProfiler.collectGarbage');
    await settle(page);
    await page.waitForTimeout(50);
    await browser.startTracing(page, { categories: TRACE_CATEGORIES });
    await op.run(page);
    let ok = false;
    for (let t = 0; t < 100 && !ok; t++) {
      await page.waitForTimeout(t === 0 ? 150 : 50);
      ok = await page.evaluate(op.expect);
    }
    await settle(page);
    const trace = JSON.parse((await browser.stopTracing()).toString());
    if (!ok) throw new Error('postcondition failed');
    if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
    return analyzeTrace(trace, op.run.anchor);
  } finally {
    await context.close();
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const scenarios = await loadScenarios(opts.scenarios);
  const frameworks = opts.frameworks.filter((fw) => fs.existsSync(path.join(root, 'dist', fw)));
  if (opts.verify) {
    console.log('== correctness gate (identical DOM across implementations)');
    const failures = await verify({ frameworks, scenarios: scenarios.map((s) => s.name) });
    if (failures) {
      console.error('verification failed: refusing to time non-equivalent implementations');
      process.exit(1);
    }
  }
  const server = await startServer(path.join(root, 'dist'));
  const browser = await launch();
  const result = {
    date: new Date().toISOString(),
    machine: machine(),
    browser: `Chromium ${browser.version()}`,
    cpuThrottle: opts.cpu,
    samples: opts.samples,
    versions: frameworkVersions(),
    ops: {},
    memory: null,
    startup: {},
  };
  const jobs = [];
  for (const scenario of scenarios) {
    for (const op of scenario.ops) {
      const id = `${scenario.name}:${op.name}`;
      if (opts.only && !opts.only.has(id) && !opts.only.has(scenario.name)) continue;
      result.ops[id] = { title: op.title, scenario: scenario.name, results: Object.fromEntries(frameworks.map((f) => [f, []])) };
      jobs.push({ scenario, op, id });
    }
  }
  const total = jobs.length * frameworks.length * opts.samples;
  let done = 0;
  const t0 = Date.now();
  try {
    for (let round = 0; round < opts.samples && jobs.length; round++) {
      for (const { scenario, op, id } of jobs) {
        for (const fw of shuffle(frameworks, round * 31 + id.length)) {
          let sample;
          for (let attempt = 0; attempt < 3 && !sample; attempt++) {
            try {
              sample = await measureOp(browser, server.origin, fw, scenario, op, opts.cpu);
            } catch (e) {
              console.warn(`  ! ${id}/${fw} attempt ${attempt + 1}: ${e.message}`);
            }
          }
          if (!sample) throw new Error(`${id}/${fw} failed 3 times`);
          result.ops[id].results[fw].push(sample);
          done++;
        }
      }
      const eta = ((Date.now() - t0) / done) * (total - done);
      console.log(`round ${round + 1}/${opts.samples} done (${done}/${total} samples, ~${Math.round(eta / 1000)}s left)`);
    }
    const memoryScenarios = scenarios.filter((s) => s.memory && (!opts.only || opts.only.has(s.name) || opts.only.has(`${s.name}:memory`)));
    if (opts.memory && memoryScenarios.length) {
      console.log('== memory');
      result.memory = await measureMemory(browser, server.origin, frameworks, memoryScenarios, { samples: opts.memorySamples });
    }
    if (opts.startup) {
      console.log('== startup & bundle size');
      result.startup = await measureStartup(browser, server.origin, frameworks, scenarios, opts);
    }
  } finally {
    await browser.close();
    server.close();
  }
  for (const entry of Object.values(result.ops)) {
    entry.summary = {};
    for (const [fw, samples] of Object.entries(entry.results)) {
      entry.summary[fw] = Object.fromEntries(['total', 'script', 'render', 'gc'].map((k) => [k, summarize(samples.map((s) => s[k]))]));
    }
  }
  const outDir = path.join(root, 'results');
  fs.mkdirSync(outDir, { recursive: true });
  const file = opts.out ?? path.join(outDir, `run-${result.date.replace(/[:.]/g, '-')}${opts.cpu > 1 ? `-cpu${opts.cpu}x` : ''}.json`);
  fs.writeFileSync(file, JSON.stringify(result, null, 2));
  const { renderMarkdown } = await import('./report.mjs');
  const md = renderMarkdown(result);
  fs.writeFileSync(file.replace(/\.json$/, '') + '.md', md + '\n');
  console.log(`\nwrote ${path.relative(root, file)} (+ .md)\n`);
  console.log(md);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
