# Scenarios

Each scenario is a small application with a fixed **DOM contract**: element ids, classes and text that every implementation must produce. The contract is enforced by [bench/verify.mjs](../bench/verify.mjs). After every step of the scenario's walk-through (`verify` in `bench/scenarios/<name>.mjs`), the normalized DOM must be identical in all implementations. The normalized snapshots of the reference walk-through are written to `results/snapshots/`.

All data is deterministic. [shared/data.js](../shared/data.js) and its MoonBit port [frameworks/facet/src/shared/data.mbt](../frameworks/facet/src/shared/data.mbt) use the same Park–Miller generator, and a MoonBit test checks the two agree. All pages share one stylesheet, [shared/styles.css](../shared/styles.css).

Every timed operation has three parts:

- `prepare`: untimed state setup, including **5 warm-up repetitions** of the operation so that JIT tiers and framework caches are warm, as they are in a long-lived app;
- `run`: exactly one real input event (a click or a key press), which is the event that gets measured;
- `expect`: a postcondition on the DOM. A sample whose postcondition fails is rejected.

Each scenario also has a **memory script** (`memory` in the same file). It is a sequence of checkpoints reached with the same real inputs, and at each one the runner measures the JS heap, the Blink heap and the DOM counters after a forced GC; see [METHODOLOGY.md](METHODOLOGY.md#memory). States marked † only feed the per-unit and growth values and are not shown as rows of their own.

Why these scenarios: they are the three shapes most front-end work falls into, namely collections (grids and lists), input-heavy forms, and recursive or hierarchical UI with shared state. Within each one, the operations are things a user actually does. They are not artificial stress patterns such as swapping two distant rows or rebuilding 10,000 rows.

---

## table: admin data grid

`#load` · `#append` · `#update` · `#clear` · `input#search` · `table.grid` (sort buttons `#sort-id`, `#sort-name`, `#sort-amount`) · `p.summary`

Each row is:

```html
<tr class="row [selected]">
  <td class="c-id">1</td>
  <td class="c-name"><button class="name" type="button">Frances Perlman</button></td>
  <td class="c-status"><span class="badge active">active</span></td>
  <td class="c-amount">9436.58</td>
  <td class="c-actions"><button class="remove" type="button">Remove</button></td>
</tr>
```

Behaviour:

- **State:** a list of row objects `{id, name, status, amount}`. Name, status and amount are mutable and must be reactive per row.
- **Visible rows** are derived from the list and the search query: case-sensitive substring of `name`.
- **Sorting:** clicking a sort header sorts the underlying list **in place** by that column; clicking it again flips the direction. Ties break by id. The active header shows ` ▲` or ` ▼`. In-place sorting is the order a grid keeps when the user then adds or edits rows. It also means every framework does the same work: move existing rows rather than build a sorted copy.
- **Selection:** clicking a name selects that row (`tr.selected`). At most one row is selected.
- **Remove:** a row's Remove button deletes it from the list.
- **Summary:** `"{visible} of {total} rows · total {sum of visible amounts}"`, derived.
- **`#update`:** every 10th row of the list appends `" !"` to its name, advances its status (active → paused → error → active) and adds 100 to its amount. This stands in for a server push or poll touching 10% of rows.

| op | prepare (untimed) | measured input | postcondition |
|---|---|---|---|
| create | 5 × (load, clear) | click `#load` | 1,000 rows |
| replace | 5 × load | click `#load` | 1,000 new rows (first id 5001) |
| update | load, 5 × update | click `#update` | 100 rows × 3 fields changed |
| select | load, select rows 1–5 | click row 7's name | exactly row 7 selected |
| sort | load, 5 × (sort amount, sort id) | click `#sort-amount` | 1,000 rows ascending by amount |
| filter | load, 5 × (type "h", Backspace), focus search | key `h` | 396 rows |
| unfilter | load, 5 × (type "h", Backspace), type "h" | key Backspace | 1,000 rows |
| remove | load, 5 × remove row 5 | click row 5's Remove | 994 rows |
| append | 5 × (load, append), load | click `#append` | 1,200 rows |
| clear | 5 × (load, clear), load | click `#clear` | 0 rows |

Memory script:

| checkpoint | steps (after the previous checkpoint) | postcondition |
|---|---|---|
| ready | none | 0 rows |
| 1,000 rows | load | 1,000 rows |
| cleared after 11 fill/clear cycles | clear, 9 × (load, clear), 5 × append (from empty), clear | 0 rows |
| 1,000 rows, warm † | load | 1,000 rows |
| 2,000 rows | 5 × append | 2,000 rows |
| cleared after the 2,000-row peak | clear | 0 rows |
| after a session | load, 10 × update, select rows 2, 4 and 6, sort by amount then by id, type "h" then Backspace, 5 × load | 1,000 rows |
| cleared after 50 / 100 more cycles † | clear, 49 × (load, clear) / 50 × (load, clear) | 0 rows |

Up to the 2,000-row state, no more than 1,000 rows are ever alive at once (a load from empty never overlaps old rows), and both ways of adding rows are warm. So the step from 1,000 to 2,000 rows measures what a live row costs, including any pool or arena growth, without one-time code:

- per live row = (2,000 rows − 1,000 rows, warm) / 1,000. This is the row with ratios.
- first load = (1,000 rows − ready) / 1,000, which includes one-time code.
- growth = (after 100 − after 50 more cycles) / 50.

## form: settings / checkout form

- `form.form[novalidate]` contains `#load`, `#reset`, four `<fieldset>` sections of 12 fields each, and `#ship-toggle` (a checkbox).
- When the toggle is on, a `fieldset#shipping` with 12 more fields follows.
- `aside.side` holds `#error-count`, `#dirty-count` and `dl.preview`.

Each field looks like this:

```html
<div class="field [invalid]">
  <label for="f0">Text 1</label>
  <input id="f0" type="text">               <!-- or email / text+inputmode=numeric / select / checkbox -->
  <span class="error">Required</span>        <!-- only while invalid -->
</div>
```

Behaviour:

- **Field kinds** cycle through text, email, numeric, select (5 options) and checkbox. Text, email and select fields are required.
- **State:** one value per field, two-way bound in the framework's usual way (`v-model` / `defineModel`, `bind:value` / `$bindable`, a store plus `onInput`, atoms plus `rx_value`).
- **Validation** is computed **inside each Field component** from its value. The rules are: required, a valid email, a number from 0 to 100, and at least 3 characters for text. This is the common "field owns its validation" structure.
- **Form-level derived state:** the error count and the changed count are computed across the active fields, so shipping fields count only while shown. The preview shows the values of fields 0, 1 and 3 and the shipping flag.
- **`#load`** writes sample values into all 60 fields. **`#reset`** writes the initial values back.

| op | prepare (untimed) | measured input | postcondition |
|---|---|---|---|
| type | 5 × (type "ab", 2 × Backspace), focus `#f0` | key `x` in `#f0` | value and preview are `x` |
| load | 5 × (load, reset) | click `#load` | `0 errors` |
| reset | 5 × (load, reset), load | click `#reset` | `29 errors` |
| show | 5 × (toggle on, off) | click `#ship-toggle` | 12 shipping fields mounted |
| hide | 5 × (toggle on, off), toggle on | click `#ship-toggle` | `#shipping` removed |

Memory script:

| checkpoint | steps (after the previous checkpoint) | postcondition |
|---|---|---|
| ready | none | 48 fields |
| after a session | load, type "abc" into `#f0`, type "x" into `#f1`, tick `#f4`, reset, load | `0 errors` |
| section shown | toggle on | 60 fields |
| hidden after 10 cycles | toggle off, 9 × (on, off) | `#shipping` removed |
| section shown, warm † | toggle on | 60 fields |
| hidden after 50 / 100 cycles † | off, 39 × (on, off) / 50 × (on, off) | `#shipping` removed |

Per shipping field: *first show* = (section shown − after a session) / 12, which includes one-time code; this is the row with ratios. *Again after 10 cycles* = (shown, warm − hidden after 10 cycles) / 12, which leaves out anything kept for reuse and has no ratio. Growth = (after 100 − after 50 cycles) / 50.

## tree: file explorer

`#expand-all` · `#collapse-all` · `#unit` (`Units: KB` ↔ `Units: MB`) · `#sync` · `ul.tree`

There are 5 top-level folders × 10 subfolders × 20 files, which makes 1,055 nodes when everything is expanded.

```html
<li>
  <div class="node folder [selected]">
    <button class="toggle" type="button">▸</button>   <!-- ▾ when expanded; files have an empty <span class="toggle"> -->
    <button class="name" type="button">folder-1</button>
    <span class="size">9237.2 KB</span>
  </div>
  <ul class="tree">…children, only while expanded…</ul>
</li>
```

Behaviour:

- **A recursive `TreeNode` component** renders one node and its children.
- **Shared UI state** reaches every node through the framework's context mechanism (`provide`/`inject`, `setContext`, Solid context, `@facet.create_context`). It holds the selected node and the display unit.
- **Expanded state** is per folder:
  - Solid, Svelte and Vue keep it as a reactive `expanded[id]` map in the shared UI state. Each key is tracked separately, so a toggle only touches that folder.
  - facet keeps an `expanded` atom on each folder node, which is the natural shape for its data model. The granularity is the same.
- **Folder size** is derived from its subtree. Each node computes its own size, so a change to one file updates the size shown on every ancestor.
- **`#unit`** switches the unit, which re-renders every size label (1,055 nodes when fully expanded).
- **`#sync`** adds 1,000 bytes to every 10th file (100 files), which stands in for a background sync. Every affected ancestor's total must update.

| op | prepare (untimed) | measured input | postcondition |
|---|---|---|---|
| expand-all | 5 × (expand all, collapse all) | click `#expand-all` | 1,055 nodes |
| collapse-all | 5 × (expand all, collapse all), expand all | click `#collapse-all` | 5 nodes |
| toggle | 5 × (expand all, collapse all), expand all, collapse folder-1 | click folder-1's toggle | 1,055 nodes (210 mounted) |
| select | expand all, select 5 files | click another file's name | exactly that node selected |
| unit | expand all, 5 × (unit, unit) | click `#unit` | sizes shown in MB |
| sync | expand all, 5 × sync | click `#sync` | third size label is `22.3 KB` |

Memory script:

| checkpoint | steps (after the previous checkpoint) | postcondition |
|---|---|---|
| ready | none | 5 nodes |
| expanded | expand all | 1,055 nodes |
| after a session | select 3 files, 2 × unit, 10 × sync, close and reopen folder-1 | 1,055 nodes |
| collapsed after 10 cycles | collapse all, 9 × (expand all, collapse all) | 5 nodes |
| expanded, warm † | expand all | 1,055 nodes |
| collapsed after 50 / 100 cycles † | collapse all, 39 × (expand, collapse) / 50 × (expand, collapse) | 5 nodes |

Per node: *first expand* = (expanded − ready) / 1,050, which includes one-time code; this is the row with ratios. *Again after 10 cycles* = (expanded, warm − collapsed after 10 cycles) / 1,050, which leaves out anything kept for reuse and has no ratio. Growth = (after 100 − after 50 cycles) / 50.

## Startup

For every scenario page the runner also records:

- **bytes:** raw minified, gzip -9 and brotli -11 sizes of the JS and CSS the page references;
- **cold load:** in a fresh context, first contentful paint and the main-thread busy time and script time from navigation start to FCP.

Note that the initial render of each page is small: an empty grid, a 48-field form, and 5 collapsed folders. The table's create operation and the tree's expand-all operation are the large-mount measurements.
