# Implementation rules

The question this benchmark answers is: *if a competent team builds this screen the way the framework's documentation teaches, how much work does the browser do?* It is not asking how fast someone who knows the benchmark can make it. Every rule below follows from that question.

## Rules for every implementation

1. **Write production code.** Each implementation should pass a code review in a team that uses that framework. Factor the UI into reusable units where an application would: a `Row`, a `Field` and a recursive `TreeNode`. Do not inline everything into one giant template to save overhead.
   - Each unit takes the framework's standard reusable form: an SFC (Vue), a `.svelte` component (Svelte), a function component (Solid), a view function (facet).
   - In facet, wrap a unit in `@facet.component` when it needs a `ComponentCtx`: when it owns derived state (`@delta.computed`) or reads context. `Field` and `TreeNode` do; the table row does not, so it is a plain view function, as in the `rx_list` example of facet's README.
   - At runtime, Solid's `<Row/>` is a plain function call (`untrack(() => Row(props))`), and a Svelte 5 component is a function with a light component context. Neither adds a scope or a DOM marker per row, and neither does facet's view function. A Vue component is a real instance with its own render effect, and Vue 3 has no lighter form (its docs note that functional components no longer give a meaningful speed-up), so `Row.vue` stays an SFC.
2. **Keep state reactive all the way down.** Every displayed field that can change (a row's name, status and amount; a file's size; a field's value) is reactive through the framework's standard mechanism for nested data:
   - deep `ref`/`reactive` (Vue);
   - `$state` (Svelte);
   - `createStore` (Solid);
   - one `@delta.Atom` per mutable field (facet).

   **Not allowed:** opting rows out of reactivity (`shallowRef`, `markRaw`, `$state.raw`, plain objects in a signal, non-reactive snapshots) and then forcing updates by replacing whole objects or arrays. Those are escape hatches that real code reaches for only after profiling, and they would change what is being compared.
3. **Mutate the way the app would.** Updates edit the existing objects in place. Removing a row splices the list. Sorting reorders the list in place.
4. **Derive with the framework's derivation primitives:**
   - `computed` (Vue);
   - `$derived` (Svelte);
   - `createMemo` / `createProjection` (Solid);
   - `@delta.computed`, `@delta.filter` and `@delta.reduce_to_atom` (facet).

   Do not maintain derived values by hand in event handlers.
5. **Key lists by identity.** Use `:key="row.id"`, `{#each … (row.id)}`, `<For>` (which keys by reference), or facet's `RxList` items with `Eq`/`Hash` by id.
6. **Handle events the normal way.** Bind handlers on the elements, as the framework's tutorial does. Do not add hand-written event delegation, such as one `tbody` listener that reads `data-id`. A framework that delegates events internally (Solid, Svelte) keeps that as part of its design.
7. **Never touch the DOM.** No `document.querySelector`, `textContent`, `classList`, `innerHTML` or manual `requestAnimationFrame` batching in application code.
8. **Batch only the way the framework's docs tell you to.**
   - Vue, Svelte and Solid batch automatically.
   - In facet, grouping is explicit: you wrap several writes in `@delta.batch`, as delta's README shows. The facet implementation does this in exactly the handlers that write many signals at once (load, update, clear, expand or collapse all, sync, form load and reset).
9. **Clean up as a long-lived app must.** delta's signals live in a runtime arena. Rows and atoms that leave the application are released with `dispose()`. Skipping that would leak memory in a real app, so it is part of the measured cost.
10. **Share everything that isn't framework code.** All four implementations use:
    - the same data generators, sort comparators and formatters (`shared/data.js`, with an equivalent MoonBit port for facet);
    - the same stylesheet;
    - the same bundler, minifier and build target.

    Only the UI layer differs.
11. **Prove equivalence.** The normalized DOM must match the other implementations after every step of the verify walk-through (`npm run verify`).

## Framework-specific idioms used

| concern | facet | Solid 2 | Svelte 5 | Vue 3.5 |
|---|---|---|---|---|
| list state | `@delta.rx_list` of rows whose fields are `Atom`s | `createStore({ rows })`, draft setters `setState(s => …)` | `$state([])` (deep proxy) | `ref([])` (deep) |
| filtered view / total | `@delta.filter`, `@delta.reduce_to_atom` | `createMemo` | `$derived` | `computed` |
| selection | table: `@delta.create_single_selection`; tree: per-node comparison | `createProjection` selection map (the 2.0 successor of `createSelector`) | table: `selected={row.id === selectedId}` prop; tree: per-node comparison | `:selected="… === selectedId"` prop computed by the parent, in table and tree (Vue's [props stability](https://vuejs.org/guide/best-practices/performance.html#props-stability) guidance) |
| sort | `RxList::sort_self` (keyed move) | `s.rows.sort(...)` in a draft | `rows.sort(...)` | `rows.value.sort(...)` |
| form binding | `rx_value` / `rx_checked` + `on_input` / `on_change` | `value` + `onInput` → store setter | `bind:value` + `$bindable` | `v-model` + `defineModel` |
| per-field validation | `@delta.computed` inside a `@facet.component` | `createMemo` in `Field` | `$derived` in `Field` | `computed` in `Field` |
| conditional section | `@facet.show` | `<Show>` | `{#if}` | `v-if` |
| shared tree state | `@facet.create_context` + `Context::provide` | `createContext` + `<Ctx value>` | `setContext` / `getContext` | `provide` / `inject` |
| row / node units | `table_row` view function; `@facet.component` for `Field` and `TreeNode` | `Row`, `Field`, `TreeNode` function components | `.svelte` components | SFCs |
| recursion | `tree_node` component calls itself | `TreeNode` renders `<TreeNode>` | `TreeNode.svelte` imports itself | `TreeNode.vue` refers to itself |

## Known asymmetries (disclosed, not "fixed")

- **Selection:** Solid's `createProjection` and delta's `create_single_selection` notify only the two rows that change. Svelte and Vue have no selector primitive.
  - Vue follows its props-stability guidance: the parent computes `selected` and passes it down, so only the components whose prop flips re-render.
  - In Svelte 5 a prop is a lazy getter, so passing `selected` down and comparing inside the node cost the same: one cheap effect per row or node.
  - In the tree, facet also compares per node, because `create_single_selection` works on an `RxList` and the tree is recursive.

  These are the frameworks' real costs.
- **The facet row is a view function, not a `@facet.component`** (rule 1). Wrapping it in `@facet.component` costs a lot in today's facet:
  - each component row mounts a `ComponentHost` with its own `OwnerScope` and a comment anchor;
  - removal then goes through `Range.deleteContents` for every row, instead of the `CompactElementHost` path.

  Measured on the reference machine (5 samples each, view function vs component):
  - clear: 4.7 ms vs 15.3 ms;
  - replace: 47.7 ms vs 61.1 ms;
  - search keystroke: 16.0 ms vs 21.2 ms;
  - create: 45.4 ms vs 48.7 ms;
  - the other operations were within noise.

  This cost applies to any facet list row that does need a component (one that reads context or owns a computed). It is a facet issue to fix, not something to hide; see the commit history for the component variant.
- **Expanded state** in the tree is an `expanded[id]` map in shared state for Solid, Svelte and Vue, and an atom per folder for facet. Both forms are fine-grained (one dependency per folder).
- **Reconciliation:** facet's list layer does not do keyed reconciliation when a derived list is *replaced*; a `ReplaceAll` patch remounts every row. That is why sorting is defined as an in-place reorder for everyone (rule 3), which is also the more common behaviour in grids. A "sorted copy" scenario would show the difference, but every implementation would then need a second, different state shape.
- **Memory management:** facet pays for explicit `dispose()` of atoms when rows are replaced, cleared or removed. The garbage-collected frameworks pay later, in GC. GC that happens inside the measured window is counted (see METHODOLOGY).
- **delta's slot arena keeps its high-water mark.** delta stores every signal, effect and scope as a slot object in arrays owned by its `Runtime`. Disposing one clears the slot and drops its closures, so the row data itself is collected. The slot object stays allocated on a free list and is reused later.
  - After content is unmounted, facet's JS heap therefore stays at the level of the most reactive nodes that were ever alive at once. The other three return to roughly where they started.
  - The table's memory script shows this: compare "Cleared" after 1,000-row cycles with "Cleared, after the 2,000-row peak".
  - A reload (load while rows are shown) also raises the peak, because old and new rows are briefly alive together. In a separate check on the reference machine, a single reload after 10 load/clear cycles raised facet's cleared heap from 6.08 to 6.91 MB, while Solid's stayed at 3.1 MB.
  - Slots kept for reuse also make facet's "again after 10 cycles" numbers lower than its first-mount numbers. Those rows therefore carry no ratio, and the table's per-row ratio comes from a step that grows the arena (1,000 → 2,000 live rows).
  - Slots are reused, so the heap does not keep growing across cycles; the growth row in the memory tables shows this.
  - It is a property of delta, measured as is.
- **Event listeners:** Solid and Svelte delegate common events (`click`, `input`) to the document by default, so they register about 30 listeners however many rows there are. facet and Vue attach one listener per element, which comes to 2,000 for 1,000 rows. Each is its framework's default. The listener objects are included in the JS heap numbers, and the counts are in each memory table's DOM details.
- **DOM node counts** differ by framework because of anchors. For example, Svelte's block anchors bring the expanded tree to about 12,900 nodes, against about 8,600 for the others. The correctness gate normalizes anchors away. They still cost Blink heap, and that cost is reported.

If you think an implementation is not idiomatic, or that one of these choices is unfair, please open an issue with a link to the framework's own docs. Implementations that pass `npm run verify` and follow these rules will be merged.
