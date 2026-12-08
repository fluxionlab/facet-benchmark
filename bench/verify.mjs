#!/usr/bin/env node
// Correctness gate: drive every implementation through the same scripted
// session with real input events and require identical normalized DOM after
// every step. Run this before any timing (bench/run.mjs runs it too).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage } from './browser.mjs';
import { startServer } from './server.mjs';
import { domSnapshot } from './snapshot.mjs';
import { runSteps } from './actions.mjs';
import { loadScenarios, FRAMEWORKS } from './registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function verify({ frameworks = FRAMEWORKS, scenarios, log = console.log } = {}) {
  const server = await startServer(path.join(root, 'dist'));
  const browser = await launch();
  let failures = 0;
  try {
    for (const scenario of await loadScenarios(scenarios)) {
      const traces = {};
      for (const fw of frameworks) {
        if (!fs.existsSync(path.join(root, 'dist', fw, scenario.page))) {
          log(`  ${scenario.name}/${fw}: not built, skipped`);
          continue;
        }
        const { context, page, errors } = await openPage(browser, `${server.origin}/${fw}/${scenario.page}`);
        traces[fw] = [];
        for (const [label, steps] of scenario.verify) {
          await runSteps(page, steps);
          traces[fw].push([label, await page.evaluate(domSnapshot)]);
        }
        if (errors.length) {
          failures++;
          log(`  ✗ ${scenario.name}/${fw}: page errors:\n    ${errors.join('\n    ')}`);
        }
        await context.close();
      }
      const fws = Object.keys(traces);
      const ref = fws[0];
      for (const fw of fws.slice(1)) {
        const a = traces[ref];
        const b = traces[fw];
        const bad = a.findIndex(([, snap], i) => snap !== b[i][1]);
        if (bad === -1) {
          log(`  ✓ ${scenario.name}: ${fw} ≡ ${ref} (${a.length} steps)`);
        } else {
          failures++;
          const la = a[bad][1].split('\n');
          const lb = b[bad][1].split('\n');
          const line = la.findIndex((l, i) => l !== lb[i]);
          log(`  ✗ ${scenario.name}: ${fw} differs from ${ref} after step "${a[bad][0]}" at line ${line + 1}:`);
          for (let i = Math.max(0, line - 3); i < Math.min(Math.max(la.length, lb.length), line + 4); i++) {
            log(`      ${ref.padEnd(7)}| ${la[i] ?? '<missing>'}`);
            log(`      ${fw.padEnd(7)}| ${lb[i] ?? '<missing>'}`);
          }
        }
      }
      const out = path.join(root, 'results', 'snapshots');
      fs.mkdirSync(out, { recursive: true });
      if (ref) {
        fs.writeFileSync(
          path.join(out, `${scenario.name}.txt`),
          traces[ref].map(([label, snap]) => `### ${label}\n${snap}`).join('\n\n') + '\n',
        );
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const fws = args.filter((a) => FRAMEWORKS.includes(a));
  const scs = args.filter((a) => !FRAMEWORKS.includes(a));
  const failures = await verify({ frameworks: fws.length ? fws : FRAMEWORKS, scenarios: scs.length ? scs : undefined });
  process.exit(failures ? 1 : 0);
}
