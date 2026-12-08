<script>
  import { getContext } from 'svelte';
  import { formatSize, totalSize } from '../../../../shared/data.js';
  import TreeNode from './TreeNode.svelte';

  let { node } = $props();
  const { ui, toggle, select } = getContext('tree');
  const size = $derived(totalSize(node));
</script>

<li>
  <div class="node" class:folder={node.children} class:selected={ui.selectedId === node.id}>
    {#if node.children}
      <button class="toggle" type="button" onclick={() => toggle(node.id)}>{ui.expanded[node.id] ? '▾' : '▸'}</button>
    {:else}
      <span class="toggle"></span>
    {/if}
    <button class="name" type="button" onclick={() => select(node.id)}>{node.name}</button>
    <span class="size">{formatSize(size, ui.unit)}</span>
  </div>
  {#if node.children && ui.expanded[node.id]}
    <ul class="tree">
      {#each node.children as child (child.id)}
        <TreeNode node={child} />
      {/each}
    </ul>
  {/if}
</li>
