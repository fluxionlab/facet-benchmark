<script setup>
import { computed, ref } from 'vue';
import { buildRows, compareRows, formatAmount, nextStatus } from '../../../../shared/data.js';
import Row from './Row.vue';

// Deep reactive state (Vue's default `ref`): every row is a reactive object.
const rows = ref([]);
const query = ref('');
const selectedId = ref(null);
const sortKey = ref(null);
const sortDir = ref(1);

const visible = computed(() => {
  const q = query.value;
  return q ? rows.value.filter((r) => r.name.includes(q)) : rows.value;
});
const total = computed(() => visible.value.reduce((sum, r) => sum + r.amount, 0));

function load() {
  rows.value = buildRows(1000);
  selectedId.value = null;
}
function append() {
  rows.value.push(...buildRows(200));
}
function update() {
  const list = rows.value;
  for (let i = 0; i < list.length; i += 10) {
    const row = list[i];
    row.name += ' !';
    row.status = nextStatus(row.status);
    row.amount += 100;
  }
}
function clear() {
  rows.value = [];
  selectedId.value = null;
}
function sortBy(key) {
  sortDir.value = sortKey.value === key ? -sortDir.value : 1;
  sortKey.value = key;
  rows.value.sort(compareRows(key, sortDir.value));
}
function select(id) {
  selectedId.value = id;
}
function remove(id) {
  const list = rows.value;
  list.splice(list.findIndex((r) => r.id === id), 1);
}
const arrow = (key) => (sortKey.value === key ? (sortDir.value === 1 ? ' ▲' : ' ▼') : '');
</script>

<template>
  <div class="app">
    <div class="toolbar">
      <button id="load" type="button" @click="load">Load 1,000 rows</button>
      <button id="append" type="button" @click="append">Append 200 rows</button>
      <button id="update" type="button" @click="update">Update every 10th row</button>
      <button id="clear" type="button" @click="clear">Clear</button>
      <input id="search" type="search" placeholder="Filter by name" v-model="query" />
    </div>
    <table class="grid">
      <thead>
        <tr>
          <th><button id="sort-id" class="sort" type="button" @click="sortBy('id')">#{{ arrow('id') }}</button></th>
          <th><button id="sort-name" class="sort" type="button" @click="sortBy('name')">Name{{ arrow('name') }}</button></th>
          <th>Status</th>
          <th><button id="sort-amount" class="sort" type="button" @click="sortBy('amount')">Amount{{ arrow('amount') }}</button></th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <Row
          v-for="row in visible"
          :key="row.id"
          :row="row"
          :selected="row.id === selectedId"
          @select="select"
          @remove="remove"
        />
      </tbody>
    </table>
    <p class="summary">{{ visible.length }} of {{ rows.length }} rows · total {{ formatAmount(total) }}</p>
  </div>
</template>
