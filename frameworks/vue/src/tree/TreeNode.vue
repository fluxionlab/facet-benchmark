<script setup>
import { computed, inject } from 'vue';
import { formatSize, totalSize } from '../../../../shared/data.js';

// `selected` is computed by the parent (Vue's props-stability guidance): on a
// selection change each expanded folder re-renders its child list, but only the
// two TreeNodes whose prop flips re-render themselves.
const props = defineProps({ node: Object, selected: Boolean });
const { ui, toggle, select } = inject('tree');
const size = computed(() => totalSize(props.node));
</script>

<template>
  <li>
    <div class="node" :class="{ folder: node.children, selected }">
      <button v-if="node.children" class="toggle" type="button" @click="toggle(node.id)">{{ ui.expanded[node.id] ? '▾' : '▸' }}</button>
      <span v-else class="toggle"></span>
      <button class="name" type="button" @click="select(node.id)">{{ node.name }}</button>
      <span class="size">{{ formatSize(size, ui.unit) }}</span>
    </div>
    <ul v-if="node.children && ui.expanded[node.id]" class="tree">
      <TreeNode v-for="child in node.children" :key="child.id" :node="child" :selected="ui.selectedId === child.id" />
    </ul>
  </li>
</template>
