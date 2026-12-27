//! Still pictures below the entities, which `place` puts there.

use smolcade_core::{Game, Input};

const JSON: &str = include_str!("landscape/game.json");
const MAIN: &str = include_str!("landscape/main.lua");

fn game(lua: &str) -> Game {
    Game::new(JSON, &format!("function update() end\n{lua}"), 1).unwrap()
}

fn error(lua: &str) -> String {
    let lua = format!("function update() end\n{lua}");
    Game::new(JSON, &lua, 1).err().expect("must fail").0
}

/// The sprites in the order in which they are drawn, with their x.
fn drawn(game: &Game) -> Vec<(String, f64)> {
    let world = game.world();
    let list = world.landscape.drawn();
    list.iter().map(|p| (p.sprite.clone(), p.x)).collect()
}

#[test]
fn pictures_are_drawn_by_layer_and_then_as_they_were_placed() {
    let game = game(
        "local function put(x, layer) return place('tree', { x = x, y = 0, w = 9, h = 9, layer = layer }) end
         put(1, 2) put(2, 0) local gone = put(3, 1) put(4) put(5, -1) put(6, 2)
         remove(gone) remove(gone) put(7, -0.0)",
    );
    let order: Vec<_> = drawn(&game).into_iter().map(|(_, x)| x).collect();
    assert_eq!(order, [5.0, 2.0, 4.0, 7.0, 1.0, 6.0]);
    // They are not entities.
    assert_eq!(game.world().entities.len(), 1);
    assert_eq!(game.world().drawn().len(), 0);
}

#[test]
fn the_revision_changes_with_each_change() {
    let revision = |lua: &str| game(lua).world().landscape.revision();
    let tree = "local a = place('tree', { x = 1, y = 0, w = 9, h = 9 })\n";
    assert_eq!(revision(""), 0);
    assert_eq!(revision(tree), 1);
    assert_eq!(revision(&format!("{tree} remove(a)")), 2);
    assert_eq!(revision(&format!("{tree} remove(a) remove(a)")), 2);
}

#[test]
fn the_hash_covers_everything_about_a_picture() {
    let hash = |lua: &str| game(lua).hash().unwrap();
    let tree = "{ x = 1, y = 2, w = 9, h = 8, frame = 0, layer = 3, color = '#112233' }";
    let mut hashes = vec![
        hash(""),
        hash(&format!("place('flag', {tree})")),
        hash(&format!("place('man', {tree})")),
        hash(&format!("remove(place('flag', {tree}))")),
        hash(&format!("place('flag', {tree}) place('flag', {tree})")),
        hash(&format!(
            "remove(place('flag', {tree})) place('flag', {tree})"
        )),
    ];
    for (from, to) in [
        ("x = 1", "x = 2"),
        ("y = 2", "y = 1"),
        ("w = 9", "w = 7"),
        ("h = 8", "h = 7"),
        ("frame = 0", "frame = 1"),
        ("layer = 3", "layer = 4"),
        ("#112233", "#112234"),
    ] {
        assert!(tree.contains(from));
        hashes.push(hash(&format!("place('flag', {})", tree.replace(from, to))));
    }
    let count = hashes.len();
    hashes.sort_unstable();
    hashes.dedup();
    assert_eq!(hashes.len(), count);
}

#[test]
fn mistakes_with_pictures_are_explained() {
    for (lua, want) in [
        (
            "place('tree')",
            "place(sprite, fields) needs the name of a sprite and a table, like place(\"tree\", { x = 10, y = 20, w = 16, h = 16 }), got a string and a nil",
        ),
        ("place({ x = 1 })", "got a table and a nil"),
        (
            "place('tre', { x = 1, y = 1, w = 1, h = 1 })",
            "Unknown sprite `tre`. Did you mean `tree`?",
        ),
        ("place('', {})", "Unknown sprite ``"),
        (
            "place('tree', { x = 1, y = 1, w = 1 })",
            "place(\"tree\", ...) needs `h`. A picture needs x, y, w and h.",
        ),
        (
            "place('tree', { x = 1, y = 1, w = 1, h = -1 })",
            "place(\"tree\", ...): `w` and `h` cannot be negative, got 1 and -1",
        ),
        (
            "place('tree', { x = 0/0, y = 1, w = 1, h = 1 })",
            "place(\"tree\", ...).x must be",
        ),
        (
            "place('tree', { x = 1, y = 1, w = 1, h = 1, frame = 1 })",
            "Sprite `tree` has no frame 1.",
        ),
        (
            "place('tree', { x = 1, y = 1, w = 1, h = 1, color = 'red' })",
            "color must look like \"#ff8800\", got \"red\"",
        ),
        (
            "place('tree', { x = 1, y = 1, w = 1, h = 1, vx = 1 })",
            "Unknown field `vx` in place(\"tree\", ...).",
        ),
        (
            "place('tree', { x = 1, y = 1, w = 1, h = 1, layr = 1 })",
            "Did you mean `layer`? Valid names: x, y, w, h, frame, layer, color. What moves, changes or has a text must be an entity.",
        ),
        (
            "remove(1)",
            "remove(1): place() never returned this number.",
        ),
        ("remove(-1)", "remove(-1): place() never returned"),
        ("remove(0)", "remove(0): place() never returned"),
        ("remove(1.5)", "remove(1.5): place() never returned"),
        ("remove(1/0)", "remove(inf): place() never returned"),
        (
            "for i = 1, 10001 do place('tree', { x = i, y = 1, w = 1, h = 1 }) end",
            "Cannot place another picture: there are already 10000, which is the limit.",
        ),
        ("plac('tree', {})", "Did you mean `place`?"),
    ] {
        let got = error(lua);
        assert!(
            got.starts_with("main.lua:2: ") && got.contains(want),
            "\nwanted: {want}\ngot:    {got}"
        );
    }
}

#[test]
fn removed_pictures_make_room_for_new_ones() {
    let game = game(
        "for i = 1, 25000 do
           local p = place('tree', { x = i, y = 1, w = 1, h = 1 })
           if i > 10 then remove(p) end
         end",
    );
    assert_eq!(game.world().landscape.len(), 10);
}

#[test]
fn the_text_picture_shows_the_landscape_below_the_entities() {
    let lua = "local m = entities.man m.x, m.y, m.w, m.h = 40, 0, 40, 90
        place('tree', { x = 20, y = 0, w = 40, h = 90, layer = 1000 })
        place('flag', { x = 20, y = 0, w = 200, h = 90 })";
    let lua = format!("{lua}\ncamera.x = 20");
    let picture = game(&lua).world().ascii(16);
    assert_eq!(picture.lines().next(), Some("ttmmmmffffffffff"));
}

#[test]
fn the_landscape_game_matches_the_pinned_hash() {
    let mut game = Game::new(JSON, MAIN, 7).unwrap();
    for i in 0..1200 {
        let held = ["right", "down", "left", "left+up"][i / 40 % 4];
        game.tick(Input::parse(held).unwrap()).unwrap();
    }
    assert!(!game.world().events.is_empty());
    assert!(game.world().landscape.len() > 300);
    assert_eq!(
        game.hash().unwrap(),
        0x249b_17bc_4779_f5f6,
        "got {:#x}",
        game.hash().unwrap()
    );
}
