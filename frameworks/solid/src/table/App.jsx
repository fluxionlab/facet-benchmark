import { createMemo, createProjection, createSignal, createStore, For } from 'solid-js';
import { buildRows, compareRows, formatAmount, nextStatus } from '../../../../shared/data.js';
import Row from './Row.jsx';

export default function App() {
  // Stores are Solid's tool for nested data: every row is a reactive proxy.
  const [state, setState] = createStore({ rows: [] });
  const [query, setQuery] = createSignal('');
  const [selectedId, setSelectedId] = createSignal(null);
  const [sort, setSort] = createSignal({ key: null, dir: 1 });

  const visible = createMemo(() => {
    const q = query();
    return q ? state.rows.filter((r) => r.name.includes(q)) : state.rows;
  });
  const total = createMemo(() => visible().reduce((sum, r) => sum + r.amount, 0));

  // Selection map (the Solid 2.0 replacement for createSelector): each row
  // reads its own key, so a change only notifies the two rows that flipped.
  const selected = createProjection((s) => {
    const id = selectedId();
    if (s._prev != null && s._prev !== id) delete s[s._prev];
    if (id != null) s[id] = true;
    s._prev = id;
  }, {});

  const load = () => {
    setState((s) => {
      s.rows = buildRows(1000);
    });
    setSelectedId(null);
  };
  const append = () =>
    setState((s) => {
      s.rows.push(...buildRows(200));
    });
  const update = () =>
    setState((s) => {
      for (let i = 0; i < s.rows.length; i += 10) {
        const row = s.rows[i];
        row.name += ' !';
        row.status = nextStatus(row.status);
        row.amount += 100;
      }
    });
  const clear = () => {
    setState((s) => {
      s.rows = [];
    });
    setSelectedId(null);
  };
  const sortBy = (key) => {
    const dir = sort().key === key ? -sort().dir : 1;
    setSort({ key, dir });
    setState((s) => {
      s.rows.sort(compareRows(key, dir));
    });
  };
  const remove = (id) =>
    setState((s) => {
      s.rows.splice(
        s.rows.findIndex((r) => r.id === id),
        1,
      );
    });
  const arrow = (key) => (sort().key === key ? (sort().dir === 1 ? ' ▲' : ' ▼') : '');

  return (
    <div class="app">
      <div class="toolbar">
        <button id="load" type="button" onClick={load}>Load 1,000 rows</button>
        <button id="append" type="button" onClick={append}>Append 200 rows</button>
        <button id="update" type="button" onClick={update}>Update every 10th row</button>
        <button id="clear" type="button" onClick={clear}>Clear</button>
        <input
          id="search"
          type="search"
          placeholder="Filter by name"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
      </div>
      <table class="grid">
        <thead>
          <tr>
            <th><button id="sort-id" class="sort" type="button" onClick={() => sortBy('id')}>#{arrow('id')}</button></th>
            <th><button id="sort-name" class="sort" type="button" onClick={() => sortBy('name')}>Name{arrow('name')}</button></th>
            <th>Status</th>
            <th><button id="sort-amount" class="sort" type="button" onClick={() => sortBy('amount')}>Amount{arrow('amount')}</button></th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <For each={visible()}>
            {(row) => <Row row={row} selected={!!selected[row.id]} onSelect={setSelectedId} onRemove={remove} />}
          </For>
        </tbody>
      </table>
      <p class="summary">
        {visible().length} of {state.rows.length} rows · total {formatAmount(total())}
      </p>
    </div>
  );
}
