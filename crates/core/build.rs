//! Builds the vendored Lua with `lua_config.h`, which makes it give the same
//! results on every platform. mlua's own `vendored` feature has no way to
//! configure Lua, so mlua-sys is set to `external` and links to this build.

use std::env;

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=lua_config.h");

    // lua-src has no option for extra flags, but its compiler driver reads CFLAGS.
    // The path is relative to the package root, where build scripts run. MSVC looks there only
    // with `/I.`, otherwise just next to Lua's own files.
    let flags = if env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        "/I. /FIlua_config.h"
    } else {
        // Fused multiply-add would round differently where the CPU has it.
        "-include lua_config.h -ffp-contract=off"
    };
    let user_flags = env::var("CFLAGS").unwrap_or_default();
    // SAFETY: this build script has a single thread.
    unsafe { env::set_var("CFLAGS", format!("{user_flags} {flags}")) };

    let lua = lua_src::Build::new().build(lua_src::Lua54);
    println!("cargo:rustc-link-search=native={}", lua.lib_dir().display());
    // mlua-sys needs Lua but is linked after this crate. Linkers that read
    // libraries once, in order, only find it if all of it is already included.
    let (name, extra) = lua.libs().split_first().expect("Lua is a library");
    println!("cargo:rustc-link-lib=static:+whole-archive={name}");
    for name in extra {
        println!("cargo:rustc-link-lib=static:-bundle={name}");
    }
}
