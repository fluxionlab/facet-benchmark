// Line-by-line MoonBit port of shared/data.js (deterministic data shared by
// every implementation). bench/verify.mjs proves the DOM output is identical.

///|
/// Park–Miller "minimal standard" PRNG (exact in Int64, matching JS doubles).
let seed : Ref[Int64] = Ref(1L)

///|
pub fn reset_random(s? : Int64 = 1L) -> Unit {
  seed.val = s
}

///|
pub fn random(n : Int) -> Int {
  seed.val = seed.val * 16807L % 2147483647L
  (seed.val % n.to_int64()).to_int()
}

///|
let first_names : Array[String] = [
  "Ada", "Alan", "Barbara", "Brian", "Claude", "Donald", "Edsger", "Frances", "Grace",
  "Guido", "Hedy", "Ivan", "James", "Joan", "John", "Ken", "Leslie", "Linus", "Margaret",
  "Niklaus", "Radia", "Robin", "Shafi", "Sophie", "Tim", "Tony", "Vint", "Whitfield",
  "Yukihiro", "Zhang",
]

///|
let last_names : Array[String] = [
  "Allen", "Backus", "Cerf", "Dijkstra", "Diffie", "Engelbart", "Floyd", "Goldwasser",
  "Hamilton", "Hopper", "Hoare", "Kay", "Knuth", "Lamport", "Liskov", "Lovelace",
  "McCarthy", "Milner", "Naur", "Perlman", "Ritchie", "Rossum", "Shannon", "Sutherland",
  "Thompson", "Torvalds", "Turing", "Wilson", "Wirth", "Yao",
]

///|
pub let statuses : Array[String] = ["active", "paused", "error"]

///|
let next_id : Ref[Int] = Ref(1)

///|
pub fn reset_ids() -> Unit {
  next_id.val = 1
}

///|
/// One table row as plain data; the app wraps it in reactive state.
pub struct RowData {
  id : Int
  name : String
  status : String
  amount : Int // cents
}

///|
pub fn build_rows(count : Int) -> Array[RowData] {
  let out : Array[RowData] = Array(capacity=count)
  for i = 0; i < count; i = i + 1 {
    let id = next_id.val
    next_id.val = id + 1
    let first = first_names[random(first_names.length())]
    let name = first + " " + last_names[random(last_names.length())]
    let status = statuses[if random(10) < 7 { 0 } else { random(2) + 1 }]
    let amount = random(1000000)
    out.push({ id, name, status, amount })
  }
  out
}

///|
/// 1234567 cents -> "12345.67"
pub fn format_amount(cents : Int) -> String {
  let whole = cents / 100
  let frac = cents % 100
  whole.to_string() + "." + (if frac < 10 { "0" } else { "" }) + frac.to_string()
}

///|
/// UTF-16 code-unit lexicographic order, identical to JS `<` on strings.
pub fn compare_strings(a : String, b : String) -> Int {
  let n = if a.length() < b.length() { a.length() } else { b.length() }
  for i = 0; i < n; i = i + 1 {
    let ca = a.code_unit_at(i).to_int()
    let cb = b.code_unit_at(i).to_int()
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  a.length() - b.length()
}

///|
pub fn next_status(s : String) -> String {
  match s {
    "active" => "paused"
    "paused" => "error"
    _ => "active"
  }
}

// ---------------------------------------------------------------- form ----

///|
#derive(Eq)
pub(all) enum FieldKind {
  Text
  Email
  Number
  Select
  Checkbox
}

///|
pub struct FieldDef {
  id : String
  index : Int
  label : String
  kind : FieldKind
  required : Bool
}

///|
pub let section_titles : Array[String] = [
  "Account", "Profile", "Billing", "Preferences",
]

///|
pub let select_options : Array[(String, String)] = [
  ("", "Choose…"),
  ("a", "Option A"),
  ("b", "Option B"),
  ("c", "Option C"),
  ("d", "Option D"),
]

///|
fn make_field(i : Int) -> FieldDef {
  let (kind, label) = match i % 5 {
    0 => (Text, "Text")
    1 => (Email, "Email")
    2 => (Number, "Number")
    3 => (Select, "Choice")
    _ => (Checkbox, "Flag")
  }
  {
    id: "f\{i}",
    index: i,
    label: "\{label} \{i + 1}",
    kind,
    required: kind != Number && kind != Checkbox,
  }
}

///|
/// 4 sections x 12 fields, plus a 12-field shipping section shown on demand.
pub fn build_form() -> (Array[(String, Array[FieldDef])], Array[FieldDef]) {
  let mut i = 0
  let sections = section_titles.map(title => {
    let fields = []
    for _ in 0..<12 {
      fields.push(make_field(i))
      i += 1
    }
    (title, fields)
  })
  let shipping = []
  for _ in 0..<12 {
    shipping.push(make_field(i))
    i += 1
  }
  (sections, shipping)
}

///|
/// Text value of the "saved record" (checkbox fields load `true`).
pub fn sample_text(field : FieldDef) -> String {
  let i = field.index
  match field.kind {
    Text => "Sample \{i}"
    Email => "user\{i}@example.com"
    Number => (i % 101).to_string()
    Select => "b"
    Checkbox => ""
  }
}

///|
fn is_small_number(v : String) -> Bool {
  if v.length() < 1 || v.length() > 3 {
    return false
  }
  let mut n = 0
  for k = 0; k < v.length(); k = k + 1 {
    let c = v.code_unit_at(k).to_int()
    if c < 48 || c > 57 {
      return false
    }
    n = n * 10 + (c - 48)
  }
  n <= 100
}

///|
/// Returns an error message, or "" when the value is valid.
pub fn validate(field : FieldDef, value : String) -> String {
  if field.kind == Checkbox {
    return ""
  }
  if value == "" {
    return if field.required { "Required" } else { "" }
  }
  match field.kind {
    Email if !value.contains("@") => "Enter a valid email"
    Number if !is_small_number(value) => "Enter a number from 0 to 100"
    Text if value.length() < 3 => "At least 3 characters"
    _ => ""
  }
}

// ---------------------------------------------------------------- tree ----

///|
pub(all) enum TreeData {
  FileData(id~ : Int, name~ : String, size~ : Int)
  FolderData(id~ : Int, name~ : String, children~ : Array[TreeData])
}

///|
/// 5 top-level folders x 10 sub-folders x 20 files = 1,055 nodes.
pub fn build_tree() -> Array[TreeData] {
  let mut id = 0
  let roots = []
  for a = 1; a <= 5; a = a + 1 {
    id += 1
    let top_id = id
    let subs = []
    for b = 1; b <= 10; b = b + 1 {
      id += 1
      let sub_id = id
      let files = []
      for c = 1; c <= 20; c = c + 1 {
        id += 1
        files.push(
          FileData(
            id~,
            name="file-\{a}-\{b}-\{c}.txt",
            size=random(100000) + 1,
          ),
        )
      }
      subs.push(FolderData(id=sub_id, name="folder-\{a}-\{b}", children=files))
    }
    roots.push(FolderData(id=top_id, name="folder-\{a}", children=subs))
  }
  roots
}

///|
/// 1536 bytes -> "1.5 KB" / "0.00 MB" (integer arithmetic, rounded half up).
pub fn format_size(bytes : Int, unit : String) -> String {
  if unit == "MB" {
    let h = ((bytes.to_int64() * 100L + 524288L) / 1048576L).to_int()
    let f = h % 100
    return "\{h / 100}." + (if f < 10 { "0" } else { "" }) + "\{f} MB"
  }
  let t = (bytes * 10 + 512) / 1024
  "\{t / 10}.\{t % 10} KB"
}
