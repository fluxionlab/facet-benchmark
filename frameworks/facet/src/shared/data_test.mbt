///|
test "data matches shared/data.js" {
  @shared.reset_random()
  @shared.reset_ids()
  let rows = @shared.build_rows(3)
  assert_eq(rows[0].name, "Frances Perlman")
  assert_eq(rows[0].amount, 943658)
  assert_eq(rows[1].name, "Hedy Cerf")
  assert_eq(rows[2].name, "Sophie Perlman")
  assert_eq(@shared.format_amount(943658), "9436.58")
  assert_eq(@shared.format_amount(5), "0.05")
  assert_true(@shared.compare_strings("Ada Kay", "Ada Knuth") < 0)
  assert_true(@shared.compare_strings("Zhang", "Ada") > 0)
  assert_true(@shared.compare_strings("Ada", "Ada Kay") < 0)
}

///|
test "form and tree data match shared/data.js" {
  let (sections, shipping) = @shared.build_form()
  assert_eq(sections[0].1[0].label, "Text 1")
  assert_eq(sections[0].1[3].label, "Choice 4")
  assert_eq(shipping.length(), 12)
  assert_eq(
    @shared.validate(sections[0].1[2], "101"),
    "Enter a number from 0 to 100",
  )
  assert_eq(@shared.validate(sections[0].1[2], "100"), "")
  @shared.reset_random()
  let tree = @shared.build_tree()
  match tree[0] {
    FolderData(children~, ..) =>
      match children[0] {
        FolderData(children~, ..) =>
          match children[0] {
            FileData(id~, name~, size~) => {
              assert_eq(id, 3)
              assert_eq(name, "file-1-1-1.txt")
              assert_eq(size, 16808)
            }
            _ => fail("expected file")
          }
        _ => fail("expected folder")
      }
    _ => fail("expected folder")
  }
  assert_eq(@shared.format_size(1536, "KB"), "1.5 KB")
  assert_eq(@shared.format_size(1536, "MB"), "0.00 MB")
  assert_eq(@shared.format_size(5000000, "MB"), "4.77 MB")
}
