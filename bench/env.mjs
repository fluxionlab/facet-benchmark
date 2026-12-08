import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkgVersion = (name) => JSON.parse(fs.readFileSync(path.join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
const git = (dir, ...args) => {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
};

export function frameworkVersions() {
  const moon = path.join(os.homedir(), '.moon/bin/moon');
  let moonVersion = null;
  try {
    moonVersion = execFileSync(fs.existsSync(moon) ? moon : 'moon', ['version', '--all'], { encoding: 'utf8' }).trim().split('\n').map((l) => l.split(' ').slice(0, 2).join(' '));
  } catch {}
  const vendor = (n) => ({
    commit: git(path.join(root, 'vendor', n), 'rev-parse', 'HEAD'),
    date: git(path.join(root, 'vendor', n), 'log', '-1', '--format=%cs'),
    dirty: Boolean(git(path.join(root, 'vendor', n), 'status', '--porcelain')),
  });
  return {
    bench: { commit: git(root, 'rev-parse', 'HEAD'), dirty: Boolean(git(root, 'status', '--porcelain', '--', '.', ':!results')) },
    facet: { ...vendor('facet'), delta: vendor('delta'), moon: moonVersion },
    solid: { 'solid-js': pkgVersion('solid-js'), '@solidjs/web': pkgVersion('@solidjs/web'), '@solidjs/vite-plugin': pkgVersion('@solidjs/vite-plugin'), '@solidjs/compiler': pkgVersion('@solidjs/compiler') },
    svelte: { svelte: pkgVersion('svelte'), '@sveltejs/vite-plugin-svelte': pkgVersion('@sveltejs/vite-plugin-svelte') },
    vue: { vue: pkgVersion('vue'), '@vitejs/plugin-vue': pkgVersion('@vitejs/plugin-vue') },
    tooling: { vite: pkgVersion('vite'), playwright: pkgVersion('playwright'), node: process.version },
  };
}

export function machine() {
  const cpus = os.cpus();
  return { os: `${os.type()} ${os.release()} (${os.arch()})`, cpu: cpus[0]?.model, cores: cpus.length, memoryGB: Math.round(os.totalmem() / 2 ** 30) };
}
