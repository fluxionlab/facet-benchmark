export const FRAMEWORKS = ['facet', 'solid', 'svelte', 'vue'];
export const SCENARIO_NAMES = ['table', 'form', 'tree'];

export async function loadScenarios(names = SCENARIO_NAMES) {
  const out = [];
  for (const name of names) {
    try {
      out.push((await import(`./scenarios/${name}.mjs`)).default);
    } catch (e) {
      if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
    }
  }
  return out;
}
