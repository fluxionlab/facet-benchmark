// Form scenario: a large settings/checkout form. See docs/SCENARIOS.md.

///|
/// Per-field state: text-like controls bind `text`, checkboxes bind `checked`.
struct FieldState {
  def : @shared.FieldDef
  text : @delta.Atom[String]
  checked : @delta.Atom[Bool]
}

///|
fn FieldState::is_dirty(self : FieldState) -> Bool {
  match self.def.kind {
    Checkbox => self.checked.get()
    _ => self.text.get() != ""
  }
}

///|
fn FieldState::load(self : FieldState) -> Unit {
  match self.def.kind {
    Checkbox => self.checked.set(true)
    _ => self.text.set(@shared.sample_text(self.def))
  }
}

///|
fn FieldState::reset(self : FieldState) -> Unit {
  self.checked.set(false)
  self.text.set("")
}

///|
fn text_input(
  fs : FieldState,
  input_type : String,
  inputmode? : String,
) -> @facet.ViewNode {
  @facet.input()
  ..id(fs.def.id)
  ..input_type(input_type)
  ..attr_opt("inputmode", inputmode)
  ..rx_value(fs.text)
  ..on_input(ev => fs.text.set(ev.target_value()))
  |> @facet.view
}

///|
/// The Field component: label + control + its own derived validation error.
fn field_view(fs : FieldState) -> @facet.ViewNode {
  @facet.component(name="Field", fn(ctx) {
    let f = fs.def
    let error = @delta.computed(ctx.runtime(), () => {
      @shared.validate(f, fs.text.get())
    })
    let control = match f.kind {
      Select =>
        @facet.select()
        ..id(f.id)
        ..rx_value(fs.text)
        ..on_change(ev => fs.text.set(ev.target_value()))
        ..children(
          @shared.select_options.map(o => {
            @facet.option()..value(o.0)..text(o.1) |> @facet.view
          }),
        )
        |> @facet.view
      Checkbox =>
        @facet.input()
        ..id(f.id)
        ..input_type("checkbox")
        ..rx_checked(fs.checked)
        ..on_change(ev => fs.checked.set(ev.target_checked()))
        |> @facet.view
      Email => text_input(fs, "email")
      Number => text_input(fs, "text", inputmode="numeric")
      Text => text_input(fs, "text")
    }
    @facet.div()
    ..class("field")
    ..rx_class_toggle_fn("invalid", () => error.get() != "")
    ..children([
      @facet.label()..attr("for", f.id)..text(f.label) |> @facet.view,
      control,
      @facet.show(() => error.get() != "", () => {
        @facet.span()..class("error")..rx_text_computed(error) |> @facet.view
      }),
    ])
    |> @facet.view
  })
}

///|
fn main {
  let rt = @delta.Runtime::new()
  let (sections, shipping_defs) = @shared.build_form()
  let make = fn(def : @shared.FieldDef) -> FieldState {
    { def, text: @delta.atom(rt, ""), checked: @delta.atom(rt, false), }
  }
  let section_states = sections.map(s => (s.0, s.1.map(make)))
  let shipping = shipping_defs.map(make)
  let main_fields = section_states.map(s => s.1).flatten()
  let all_fields = main_fields + shipping
  let by_id : Map[String, FieldState] = Map::from_array(
    all_fields.map(fs => (fs.def.id, fs)),
  )
  let ship_to_other = @delta.atom(rt, false)
  let active = fn() {
    if ship_to_other.get() {
      all_fields
    } else {
      main_fields
    }
  }
  let error_count = @delta.computed(rt, () => {
    active()
    .filter(fs => @shared.validate(fs.def, fs.text.get()) != "")
    .length()
  })
  let dirty_count = @delta.computed(rt, () => {
    active().filter(fs => fs.is_dirty()).length()
  })
  let load = fn() { @delta.batch(rt, () => all_fields.each(fs => fs.load())) }
  let reset = fn() { @delta.batch(rt, () => all_fields.each(fs => fs.reset())) }
  let value_of = fn(id : String) { by_id.get(id).unwrap().text }
  let fieldset = fn(title : String, fields : Array[FieldState], id : String?) {
    @facet.el("fieldset")
    ..attr_opt("id", id)
    ..children(
      [@facet.el("legend")..text(title) |> @facet.view] + fields.map(field_view),
    )
    |> @facet.view
  }
  let preview_row = fn(label : String, value : () -> String) {
    [
      @facet.el("dt")..text(label) |> @facet.view,
      @facet.el("dd")..rx_text_fn(value) |> @facet.view,
    ]
  }
  let app = @facet.div()
    ..class("app")
    ..child_el(
      @facet.form()
      ..class("form")
      ..bool_attr("novalidate", true)
      ..on_submit(ev => ev.prevent_default())
      ..children([
        @facet.div()
        ..class("main")
        ..children(
          [
            @facet.div()
            ..class("toolbar")
            ..children([
              @facet.button()
              ..id("load")
              ..attr("type", "button")
              ..text("Load record")
              ..on_click(_ => load())
              |> @facet.view,
              @facet.button()
              ..id("reset")
              ..attr("type", "button")
              ..text("Reset")
              ..on_click(_ => reset())
              |> @facet.view,
            ])
            |> @facet.view,
          ] +
          section_states.map(s => fieldset(s.0, s.1, None)) +
          [
            @facet.label()
            ..class("toggle")
            ..children([
              @facet.input()
              ..id("ship-toggle")
              ..input_type("checkbox")
              ..rx_checked(ship_to_other)
              ..on_change(ev => ship_to_other.set(ev.target_checked()))
              |> @facet.view,
              @facet.text(" Ship to a different address"),
            ])
            |> @facet.view,
            @facet.show(() => ship_to_other.get(), () => {
              fieldset("Shipping", shipping, Some("shipping"))
            }),
          ],
        )
        |> @facet.view,
        @facet.aside()
        ..class("side")
        ..children([
          @facet.p()
          ..id("error-count")
          ..rx_text_fn(() => "\{error_count.get()} errors")
          |> @facet.view,
          @facet.p()
          ..id("dirty-count")
          ..rx_text_fn(() => "\{dirty_count.get()} changed")
          |> @facet.view,
          @facet.el("dl")
          ..class("preview")
          ..children(
            preview_row("Name", () => value_of("f0").get()) +
            preview_row("Email", () => value_of("f1").get()) +
            preview_row("Choice", () => value_of("f3").get()) +
            preview_row("Shipping", () => {
              if ship_to_other.get() {
                "yes"
              } else {
                "no"
              }
            }),
          )
          |> @facet.view,
        ])
        |> @facet.view,
      ]),
    )
    |> @facet.view
  match @facet.get_element_by_id("app") {
    Some(el) => @facet.create_root(rt, el).render(app)
    None => ()
  }
}
