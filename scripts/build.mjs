#!/usr/bin/env node
// Production build of every implementation.
//   node scripts/build.mjs                 # all frameworks
//   node scripts/build.mjs vue solid       # a subset
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { SCENARIOS } from '../shared/vite.base.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FRAMEWORKS = ['facet', 'solid', 'svelte', 'vue'];
const ENTRY = {
  facet: (s) => `./entries/${s}.js`,
  solid: (s) => `./src/${s}/main.jsx`,
  svelte: (s) => `./src/${s}/main.js`,
  vue: (s) => `./src/${s}/main.js`,
};

function scenariosOf(fw) {
  // A scenario is built only once its entry exists, so frameworks can be ported incrementally.
  return SCENARIOS.filter((s) => fs.existsSync(path.join(root, 'frameworks', fw, ENTRY[fw](s))));
}

function writeHtml(fw, scenario) {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${scenario} · ${fw}</title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="../../shared/styles.css" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="${ENTRY[fw](scenario)}"></script>
  </body>
</html>
`;
  fs.writeFileSync(path.join(root, 'frameworks', fw, `${scenario}.html`), html);
}

function buildFacet() {
  const moon = process.env.MOON ?? (fs.existsSync(path.join(os.homedir(), '.moon/bin/moon')) ? path.join(os.homedir(), '.moon/bin/moon') : 'moon');
  const cwd = path.join(root, 'frameworks', 'facet');
  for (const s of scenariosOf('facet')) {
    execFileSync(moon, ['build', '--target', 'js', '--release', '--deny-warn', `src/${s}`], { cwd, stdio: 'inherit' });
  }
}

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : FRAMEWORKS;
for (const fw of wanted) {
  if (!FRAMEWORKS.includes(fw)) throw new Error(`unknown framework ${fw}`);
  const scenarios = scenariosOf(fw);
  if (fw === 'facet') buildFacet();
  scenarios.forEach((s) => writeHtml(fw, s));
  const { baseConfig } = await import('../shared/vite.base.js');
  const configFile = path.join(root, 'frameworks', fw, 'vite.config.js');
  const config = (await import(configFile)).default;
  config.build.rolldownOptions.input = Object.fromEntries(
    scenarios.map((s) => [s, path.join(root, 'frameworks', fw, `${s}.html`)]),
  );
  process.env.NODE_ENV = 'production';
  await build({ ...config, configFile: false, mode: 'production' });
  console.log(`built ${fw}: ${scenarios.join(', ')}`);
}
