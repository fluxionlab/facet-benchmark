// Table scenario: an admin data grid. See docs/SCENARIOS.md for the contract.

///|
/// A row keeps every displayed, mutable field in its own `@delta.Atom`
/// (facet's unit of reactivity), mirroring the deep reactive rows of the
/// other implementations.
struct Row {
  id : Int32
  name : @delta.Atom[String]
  status : @delta.Atom[String]
  amount : @delta.Atom[Int32]
}

///|
impl Eq for Row with fn equal(self, other) {
  self.id == other.id
}

///|
impl Hash for Row with fn hash_combine(self, hasher) {
  Hash::hash_combine(self.id, hasher)
}

///|
fn Row::new(rt : @delta.Runtime, data : @shared.RowData) -> Row {
  {
    id: data.id,
    name: @delta.atom(rt, data.name),
    status: @delta.atom(rt, data.status),
    amount: @delta.atom(rt, data.amount),
  }
}

///|
/// delta signals live in the runtime's arena, so rows that leave the
/// collection release their atoms explicitly.
fn Row::dispose(self : Row) -> Unit {
  self.name.dispose()
  self.status.dispose()
  self.amount.dispose()
}

///|
fn build_rows(rt : @delta.Runtime, count : Int32) -> Array[Row] {
  @shared.build_rows(count).map(data => Row::new(rt, data))
}

///|
fn compare_rows(key : String, dir : Int32) -> (Row, Row) -> Int32 {
  match key {
    "name" =>
      fn(a, b) {
        let c = @shared.compare_strings(a.name.peek(), b.name.peek())
        if c != 0 {
          c * dir
        } else {
          a.id - b.id
        }
      }
    "amount" =>
      fn(a, b) {
        let c = (a.amount.peek() - b.amount.peek()) * dir
        if c != 0 {
          c
        } else {
          a.id - b.id
        }
      }
    _ => fn(a, b) { (a.id - b.id) * dir }
  }
}

///|
/// The reusable Row unit (one per visible row), the counterpart of
/// `Row.vue` / `Row.svelte` / `Row.jsx`. It is a plain view function, the form
/// facet's README uses for `rx_list` rows: the row needs no `ComponentCtx`
/// (no context, lifecycle hooks or owned derived state), and a single-element
/// row then mounts as a `CompactElementHost`, which owns and disposes its
/// bindings and listeners. (Solid's and Svelte's row components are likewise
/// plain function calls at runtime.)
fn table_row(
  row : Row,
  selected : @delta.Atom[Bool],
  on_select : (Row) -> Unit,
  on_remove : (Row) -> Unit,
) -> @facet.ViewNode {
  @facet.tr()
  ..class("row")
  ..rx_class_toggle("selected", selected)
  ..children([
    @facet.td()..class("c-id")..text(row.id.to_string()) |> @facet.view,
    @facet.td()
    ..class("c-name")
    ..child_el(
      @facet.button()
      ..class("name")
      ..attr("type", "button")
      ..rx_text(row.name)
      ..on_click(_ => on_select(row)),
    )
    |> @facet.view,
    @facet.td()
    ..class("c-status")
    ..child_el(
      @facet.span()
      ..rx_class_fn(() => "badge " + row.status.get())
      ..rx_text(row.status),
    )
    |> @facet.view,
    @facet.td()
    ..class("c-amount")
    ..rx_text_fn(() => @shared.format_amount(row.amount.get()))
    |> @facet.view,
    @facet.td()
    ..class("c-actions")
    ..child_el(
      @facet.button()
      ..class("remove")
      ..attr("type", "button")
      ..text("Remove")
      ..on_click(_ => on_remove(row)),
    )
    |> @facet.view,
  ])
  |> @facet.view
}

///|
fn sort_button(
  id : String,
  label : String,
  key : String,
  sort_key : @delta.Atom[String],
  sort_dir : @delta.Atom[Int32],
  on_sort : (String) -> Unit,
) -> @facet.ViewNode {
  @facet.th()..child_el(
    @facet.button()
    ..id(id)
    ..class("sort")
    ..attr("type", "button")
    ..rx_text_fn(() => {
      let arrow = if sort_key.get() == key {
        if sort_dir.get() == 1 {
          " ▲"
        } else {
          " ▼"
        }
      } else {
        ""
      }
      label + arrow
    })
    ..on_click(_ => on_sort(key)),
  )
  |> @facet.view
}

///|
fn toolbar_button(
  id : String,
  label : String,
  handler : () -> Unit,
) -> @facet.ViewNode {
  @facet.button()
  ..id(id)
  ..attr("type", "button")
  ..text(label)
  ..on_click(_ => handler())
  |> @facet.view
}

///|
fn main {
  let rt = @delta.Runtime::new()
  let rows : @delta.RxList[Row] = @delta.rx_list(rt, [])
  let query = @delta.atom(rt, "")
  let selected : @delta.Atom[Row?] = @delta.atom(rt, None)
  let sort_key = @delta.atom(rt, "")
  let sort_dir = @delta.atom(rt, 1)

  // Derived state, expressed with delta's incremental collection operators.
  let visible = @delta.filter(rows, fn(r) {
    let q = query.get()
    q == "" || r.name.get().contains(q)
  })
  let total = @delta.reduce_to_atom(visible, 0, fn(sum, r, _) {
    sum + r.amount.get()
  })
  let with_selection = @delta.create_single_selection(visible, selected)

  // Event handlers. `@delta.batch` groups multi-signal writes into one
  // propagation (the other frameworks batch implicitly).
  let load = fn() {
    let old = rows.to_array()
    @delta.batch(rt, fn() {
      rows.replace_data(build_rows(rt, 1000))
      selected.set(None)
    })
    old.each(r => r.dispose())
  }
  let append = fn() { rows.push_all(build_rows(rt, 200)) }
  let update = fn() {
    @delta.batch(rt, fn() {
      let n = rows.peek_length()
      for i = 0; i < n; i = i + 10 {
        match rows.peek_at(i) {
          Some(r) => {
            r.name.set(r.name.peek() + " !")
            r.status.set(@shared.next_status(r.status.peek()))
            r.amount.set(r.amount.peek() + 100)
          }
          None => ()
        }
      }
    })
  }
  let clear = fn() {
    let old = rows.to_array()
    @delta.batch(rt, fn() {
      rows.clear()
      selected.set(None)
    })
    old.each(r => r.dispose())
  }
  let sort_by = fn(key : String) {
    let dir = if sort_key.peek() == key { -sort_dir.peek() } else { 1 }
    @delta.batch(rt, fn() {
      sort_key.set(key)
      sort_dir.set(dir)
      rows.sort_self(compare_rows(key, dir))
    })
  }
  let select = fn(row : Row) { selected.set(Some(row)) }
  let remove = fn(row : Row) {
    let items = rows.peek_array()
    for i = 0; i < items.length(); i = i + 1 {
      if items[i].id == row.id {
        ignore(rows.splice(i, 1))
        row.dispose()
        break
      }
    }
  }
  let app = @facet.div()
    ..class("app")
    ..children([
      @facet.div()
      ..class("toolbar")
      ..children([
        toolbar_button("load", "Load 1,000 rows", load),
        toolbar_button("append", "Append 200 rows", append),
        toolbar_button("update", "Update every 10th row", update),
        toolbar_button("clear", "Clear", clear),
        @facet.input()
        ..id("search")
        ..input_type("search")
        ..attr("placeholder", "Filter by name")
        ..rx_value(query)
        ..on_input(ev => query.set(ev.target_value()))
        |> @facet.view,
      ])
      |> @facet.view,
      @facet.table()
      ..class("grid")
      ..children([
        @facet.thead()..child_el(
          @facet.tr()..children([
            sort_button("sort-id", "#", "id", sort_key, sort_dir, sort_by),
            sort_button(
              "sort-name", "Name", "name", sort_key, sort_dir, sort_by,
            ),
            @facet.th()..text("Status") |> @facet.view,
            sort_button(
              "sort-amount", "Amount", "amount", sort_key, sort_dir, sort_by,
            ),
            @facet.th() |> @facet.view,
          ]),
        )
        |> @facet.view,
        @facet.tbody()..rx_list(with_selection, fn(pair) {
          let (row, is_selected) = pair
          table_row(row, is_selected, select, remove)
        })
        |> @facet.view,
      ])
      |> @facet.view,
      @facet.p()
      ..class("summary")
      ..rx_text_fn(() => {
        let shown = visible.length().get()
        let all = rows.length().get()
        "\{shown} of \{all} rows · total \{@shared.format_amount(total.get())}"
      })
      |> @facet.view,
    ])
    |> @facet.view
  match @facet.get_element_by_id("app") {
    Some(el) => @facet.create_root(rt, el).render(app)
    None => ()
  }
}
