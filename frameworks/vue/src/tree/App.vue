<script setup>
import { provide, reactive, ref } from 'vue';
import { buildTree, forEachFile, forEachFolder } from '../../../../shared/data.js';
import TreeNode from './TreeNode.vue';

const roots = ref(buildTree()); // deep reactive tree data
// UI state shared with every node through provide/inject.
const ui = reactive({ unit: 'KB', selectedId: null, expanded: {} });
provide('tree', {
  ui,
  toggle: (id) => (ui.expanded[id] = !ui.expanded[id]),
  select: (id) => (ui.selectedId = id),
});

const setAll = (value) => forEachFolder(roots.value, (folder) => (ui.expanded[folder.id] = value));
function sync() {
  let i = 0;
  forEachFile(roots.value, (file) => {
    if (i++ % 10 === 0) file.size += 1000;
  });
}
</script>

<template>
  <div class="app">
    <div class="toolbar">
      <button id="expand-all" type="button" @click="setAll(true)">Expand all</button>
      <button id="collapse-all" type="button" @click="setAll(false)">Collapse all</button>
      <button id="unit" type="button" @click="ui.unit = ui.unit === 'KB' ? 'MB' : 'KB'">Units: {{ ui.unit }}</button>
      <button id="sync" type="button" @click="sync">Sync sizes</button>
    </div>
    <ul class="tree">
      <TreeNode v-for="node in roots" :key="node.id" :node="node" :selected="ui.selectedId === node.id" />
    </ul>
  </div>
</template>
