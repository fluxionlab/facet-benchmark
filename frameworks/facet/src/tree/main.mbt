// Tree scenario: a file explorer built from a recursive component. See docs/SCENARIOS.md.

///|
enum Node {
  File(id~ : Int, name~ : String, size~ : @delta.Atom[Int])
  Folder(
    id~ : Int,
    name~ : String,
    children~ : Array[Node],
    expanded~ : @delta.Atom[Bool]
  )
}

///|
fn Node::from_data(rt : @delta.Runtime, data : @shared.TreeData) -> Node {
  match data {
    FileData(id~, name~, size~) => File(id~, name~, size=@delta.atom(rt, size))
    FolderData(id~, name~, children~) =>
      Folder(
        id~,
        name~,
        children=children.map(c => Node::from_data(rt, c)),
        expanded=@delta.atom(rt, false),
      )
  }
}

///|
fn total_size(node : Node) -> Int {
  match node {
    File(size~, ..) => size.get()
    Folder(children~, ..) => children.fold(init=0, (sum, c) => sum + total_size(c))
  }
}

///|
fn each_file(nodes : Array[Node], f : (@delta.Atom[Int]) -> Unit) -> Unit {
  for node in nodes {
    match node {
      File(size~, ..) => f(size)
      Folder(children~, ..) => each_file(children, f)
    }
  }
}

///|
fn each_folder(nodes : Array[Node], f : (@delta.Atom[Bool]) -> Unit) -> Unit {
  for node in nodes {
    match node {
      File(..) => ()
      Folder(children~, expanded~, ..) => {
        f(expanded)
        each_folder(children, f)
      }
    }
  }
}

///|
/// UI settings shared with every node through context.
struct TreeSettings {
  unit : @delta.Atom[String]
  selected : @delta.Atom[Int]
}

///|
let tree_settings : @facet.Context[TreeSettings] = @facet.create_context({
  unit: @delta.fixed_atom("KB"),
  selected: @delta.fixed_atom(-1),
})

///|
/// The recursive TreeNode component.
fn tree_node(node : Node) -> @facet.ViewNode {
  @facet.component(name="TreeNode", fn(ctx) {
    let settings = ctx.use_context(tree_settings)
    let size = @delta.computed(ctx.runtime(), () => total_size(node))
    let (id, name) = match node {
      File(id~, name~, ..) | Folder(id~, name~, ..) => (id, name)
    }
    let toggle = match node {
      Folder(expanded~, ..) =>
        @facet.button()
        ..class("toggle")
        ..attr("type", "button")
        ..rx_text_fn(() => if expanded.get() { "▾" } else { "▸" })
        ..on_click(_ => expanded.set(!expanded.peek()))
        |> @facet.view
      File(..) => @facet.span()..class("toggle") |> @facet.view
    }
    let row = @facet.div()
      ..class(if node is Folder(..) { "node folder" } else { "node" })
      ..rx_class_toggle_fn("selected", () => settings.selected.get() == id)
      ..children([
        toggle,
        @facet.button()
        ..class("name")
        ..attr("type", "button")
        ..text(name)
        ..on_click(_ => settings.selected.set(id))
        |> @facet.view,
        @facet.span()
        ..class("size")
        ..rx_text_fn(() => @shared.format_size(size.get(), settings.unit.get()))
        |> @facet.view,
      ])
      |> @facet.view
    match node {
      Folder(children~, expanded~, ..) =>
        @facet.li()
        ..children([
          row,
          @facet.show(() => expanded.get(), () => {
            @facet.ul()..class("tree")..children(children.map(tree_node))
            |> @facet.view
          }),
        ])
        |> @facet.view
      File(..) => @facet.li()..child(row) |> @facet.view
    }
  })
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
  let roots = @shared.build_tree().map(d => Node::from_data(rt, d))
  let settings = {
    unit: @delta.atom(rt, "KB"),
    selected: @delta.atom(rt, -1),
  }
  let set_all = fn(value : Bool) {
    @delta.batch(rt, () => each_folder(roots, expanded => expanded.set(value)))
  }
  let sync = fn() {
    @delta.batch(rt, () => {
      let mut i = 0
      each_file(roots, size => {
        if i % 10 == 0 {
          size.set(size.peek() + 1000)
        }
        i += 1
      })
    })
  }
  let toggle_unit = fn() {
    settings.unit.set(if settings.unit.peek() == "KB" { "MB" } else { "KB" })
  }
  let app = tree_settings.provide(
    settings,
    @facet.div()
    ..class("app")
    ..children([
      @facet.div()
      ..class("toolbar")
      ..children([
        toolbar_button("expand-all", "Expand all", () => set_all(true)),
        toolbar_button("collapse-all", "Collapse all", () => set_all(false)),
        @facet.button()
        ..id("unit")
        ..attr("type", "button")
        ..rx_text_fn(() => "Units: " + settings.unit.get())
        ..on_click(_ => toggle_unit())
        |> @facet.view,
        toolbar_button("sync", "Sync sizes", sync),
      ])
      |> @facet.view,
      @facet.ul()..class("tree")..children(roots.map(tree_node)) |> @facet.view,
    ])
    |> @facet.view,
  )
  match @facet.get_element_by_id("app") {
    Some(el) => @facet.create_root(rt, el).render(app)
    None => ()
  }
}
