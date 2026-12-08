// Shared Vite configuration: every implementation goes through the exact same
// production pipeline (Vite 8 / Rolldown, Oxc minifier, same target), so bundle
// size and parse/compile cost are comparable.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const SCENARIOS = ['table', 'form', 'tree'];
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function baseConfig(framework, plugins = [], scenarios = SCENARIOS) {
  const root = path.join(repoRoot, 'frameworks', framework);
  return {
    root,
    base: './',
    logLevel: 'warn',
    plugins,
    build: {
      outDir: path.join(repoRoot, 'dist', framework),
      emptyOutDir: true,
      target: 'es2022',
      minify: 'oxc',
      sourcemap: false,
      modulePreload: { polyfill: false },
      reportCompressedSize: false,
      rolldownOptions: {
        input: Object.fromEntries(scenarios.map((s) => [s, path.join(root, `${s}.html`)])),
      },
    },
  };
}
