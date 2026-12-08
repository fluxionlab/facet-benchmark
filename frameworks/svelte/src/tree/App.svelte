<script>
  import { setContext } from 'svelte';
  import { buildTree, forEachFile, forEachFolder } from '../../../../shared/data.js';
  import TreeNode from './TreeNode.svelte';

  let roots = $state(buildTree()); // deep reactive tree data
  // UI state shared with every node through context.
  const ui = $state({ unit: 'KB', selectedId: null, expanded: {} });
  setContext('tree', {
    ui,
    toggle: (id) => (ui.expanded[id] = !ui.expanded[id]),
    select: (id) => (ui.selectedId = id),
  });

  const setAll = (value) => forEachFolder(roots, (folder) => (ui.expanded[folder.id] = value));
  function sync() {
    let i = 0;
    forEachFile(roots, (file) => {
      if (i++ % 10 === 0) file.size += 1000;
    });
  }
</script>

<div class="app">
  <div class="toolbar">
    <button id="expand-all" type="button" onclick={() => setAll(true)}>Expand all</button>
    <button id="collapse-all" type="button" onclick={() => setAll(false)}>Collapse all</button>
    <button id="unit" type="button" onclick={() => (ui.unit = ui.unit === 'KB' ? 'MB' : 'KB')}>Units: {ui.unit}</button>
    <button id="sync" type="button" onclick={sync}>Sync sizes</button>
  </div>
  <ul class="tree">
    {#each roots as node (node.id)}
      <TreeNode {node} />
    {/each}
  </ul>
</div>
