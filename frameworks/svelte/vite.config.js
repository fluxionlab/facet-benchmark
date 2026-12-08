import { svelte } from '@sveltejs/vite-plugin-svelte';
import { baseConfig } from '../../shared/vite.base.js';

export default baseConfig('svelte', [svelte()]);
