<script>
  import { buildRows, compareRows, formatAmount, nextStatus } from '../../../../shared/data.js';
  import Row from './Row.svelte';

  // `$state` is deeply reactive by default: every row is a reactive proxy.
  let rows = $state([]);
  let query = $state('');
  let selectedId = $state(null);
  let sortKey = $state(null);
  let sortDir = $state(1);

  const visible = $derived(query ? rows.filter((r) => r.name.includes(query)) : rows);
  const total = $derived(visible.reduce((sum, r) => sum + r.amount, 0));

  function load() {
    rows = buildRows(1000);
    selectedId = null;
  }
  function append() {
    rows.push(...buildRows(200));
  }
  function update() {
    for (let i = 0; i < rows.length; i += 10) {
      const row = rows[i];
      row.name += ' !';
      row.status = nextStatus(row.status);
      row.amount += 100;
    }
  }
  function clear() {
    rows = [];
    selectedId = null;
  }
  function sortBy(key) {
    sortDir = sortKey === key ? -sortDir : 1;
    sortKey = key;
    rows.sort(compareRows(key, sortDir));
  }
  function select(id) {
    selectedId = id;
  }
  function remove(id) {
    rows.splice(rows.findIndex((r) => r.id === id), 1);
  }
  const arrow = (key) => (sortKey === key ? (sortDir === 1 ? ' ▲' : ' ▼') : '');
</script>

<div class="app">
  <div class="toolbar">
    <button id="load" type="button" onclick={load}>Load 1,000 rows</button>
    <button id="append" type="button" onclick={append}>Append 200 rows</button>
    <button id="update" type="button" onclick={update}>Update every 10th row</button>
    <button id="clear" type="button" onclick={clear}>Clear</button>
    <input id="search" type="search" placeholder="Filter by name" bind:value={query} />
  </div>
  <table class="grid">
    <thead>
      <tr>
        <th><button id="sort-id" class="sort" type="button" onclick={() => sortBy('id')}>#{arrow('id')}</button></th>
        <th><button id="sort-name" class="sort" type="button" onclick={() => sortBy('name')}>Name{arrow('name')}</button></th>
        <th>Status</th>
        <th><button id="sort-amount" class="sort" type="button" onclick={() => sortBy('amount')}>Amount{arrow('amount')}</button></th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      {#each visible as row (row.id)}
        <Row {row} selected={row.id === selectedId} onselect={select} onremove={remove} />
      {/each}
    </tbody>
  </table>
  <p class="summary">{visible.length} of {rows.length} rows · total {formatAmount(total)}</p>
</div>
