// Collects the licence notices of everything compiled into smolcade_web.wasm.
// It starts from what the linker says it used, so a new library or crate that
// has no licence text here is reported as a problem and never left out quietly.
import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "../..");
const TARGET = "wasm32-unknown-unknown";
const MAP = join(root, "target", TARGET, "web/smolcade_web.map");

// Crates without a licence file, and the crate of the same repository whose
// file covers them.
const SAME_REPOSITORY = { "mlua-sys": "mlua" };
// C libraries of the WASI SDK. The SDK has no licence texts, so they are kept in
// notices/, one file for each version that the SDK names in its VERSION file.
const SDK_LIBRARIES = { "libc.a": "wasi-libc", "libsetjmp.a": "wasi-libc" };
// Parts of the Rust standard library that live in Rust's own repository.
const RUST_OWN = /^(core|alloc|std|std_detect|panic_abort|panic_unwind|proc_macro|test|unwind|sysroot|rustc_std_workspace_\w+)$/;
// Licences of those parts. BSD-2-Clause covers one file, for Fuchsia only.
const RUST_LICENCES = new Set(["Apache-2.0", "MIT", "Unicode-3.0", "BSD-2-Clause"]);

const run = (command, ...args) =>
  execFileSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 1e9 });
const read = (...path) => readFile(join(...path), "utf8");
const escape = (text) =>
  text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

// The MIT text among `files`, a list of [name, text]. Every part offers MIT,
// which only asks for its notice. Another licence needs a person to look at it.
function mitText(licence, files) {
  if (!licence?.split(/ OR |\//).includes("MIT")) {
    throw new Error(`its licence is ${licence}, and only MIT is handled`);
  }
  const named = files.filter(([name]) => /MIT/i.test(name));
  const found = (named.length ? named : files).find(([, text]) =>
    /Permission is hereby granted, free of charge/.test(text),
  );
  if (!found) throw new Error("it has no licence text");
  return found[1];
}

async function licenceFiles(folder) {
  const names = (await readdir(folder)).filter((name) => /^(licen[cs]e|copying)/i.test(name));
  return Promise.all(names.sort().map(async (name) => [name, await read(folder, name)]));
}

// The crates that smolcade-web is built from, without those that only run
// during the build.
function linkedCrates() {
  const { packages, resolve } = JSON.parse(
    run("cargo", "metadata", "--format-version=1", "--locked", "--offline", `--filter-platform=${TARGET}`),
  );
  const byId = new Map(packages.map((p) => [p.id, p]));
  const nodes = new Map(resolve.nodes.map((n) => [n.id, n]));
  const isMacro = (id) => byId.get(id).targets.some((t) => t.kind.includes("proc-macro"));
  const found = new Set([packages.find((p) => p.name === "smolcade-web").id]);
  for (const id of found) {
    for (const { pkg, dep_kinds } of nodes.get(id).deps) {
      if (!isMacro(pkg) && dep_kinds.some(({ kind }) => kind === null)) found.add(pkg);
    }
  }
  return { packages, linked: [...found].map((id) => byId.get(id)) };
}

// Whether the linker's list has a function of this crate. The names are those
// that rustc writes, in its old and its new form.
function hasCodeOf(map, crate) {
  const word = `${crate.length}${crate}`;
  return new RegExp(`_ZN${word}|(?:\\$LT\\$|\\$u20\\$)${crate}\\.\\.|C(?:s\\w+_)?${word}`).test(map);
}

// Returns the notices page and a list of what is missing from it.
export async function collectNotices() {
  const sections = [];
  const problems = [];
  const add = async (name, licence, text) => {
    try {
      sections.push({ name, licence, text: (await text()).replace(/^\s*\n|\s+$/g, "") });
    } catch (error) {
      problems.push(`${name}: ${error.message}`);
    }
  };

  const map = await read(MAP).catch(() => {
    throw new Error(`${MAP} is missing. Build the engine with crates/web/build.sh first.`);
  });
  const archives = new Set(
    Array.from(map.matchAll(/^[\s\da-f-]+(\/.*?\.(?:a|rlib))\(/gm), ([, path]) => path),
  );
  const { packages, linked } = linkedCrates();
  const sysroot = run("rustc", "--print", "sysroot").trim();
  const inSysroot = (path) => path.startsWith(`${sysroot}/`);

  // Smolcade itself.
  const own = linked.filter((p) => p.source === null);
  await add("Smolcade", own[0].license, () => read(root, "LICENSE-MIT"));

  // C libraries, as the linker used them.
  const sdkLibraries = new Map();
  for (const path of [...archives].filter((path) => !inSysroot(path))) {
    const file = basename(path);
    if (file === "liblua5.4.a") {
      const { version, manifest_path } = packages.find((p) => p.name === "lua-src");
      const folder = dirname(manifest_path);
      await add(`Lua, packaged by lua-src ${version}`, "MIT", async () => {
        const lua = (await readdir(folder)).find((name) => name.startsWith("lua-5.4"));
        const notice = (await read(folder, lua, "lua.h")).match(/\n\*( Copyright \(C\)[^]*?)\n\*{9}/);
        if (!notice) throw new Error(`${lua}/lua.h has no copyright notice`);
        const text = notice[1].replace(/^\*? ?/gm, "");
        return `${lua}\n\n${text}\n\nlua-src\n\n${mitText("MIT", await licenceFiles(folder))}`;
      });
    } else if (SDK_LIBRARIES[file] && path.includes("/share/wasi-sysroot/")) {
      sdkLibraries.set(SDK_LIBRARIES[file], path.split("/share/wasi-sysroot/")[0]);
    } else {
      problems.push(`${path}: a library that crates/web/notices.mjs does not know`);
    }
  }
  for (const [name, sdk] of sdkLibraries) {
    const version = (await read(sdk, "VERSION")).match(new RegExp(`^${name}: (\\w+)$`, "m"))?.[1];
    const file = `crates/web/notices/${name}-${version}.txt`;
    await add(`${name} ${version}`, "see the text", () =>
      read(root, file).catch(() => {
        throw new Error(`the WASI SDK has no licence text for it. Put the project's own into ${file}`);
      }),
    );
  }

  // Rust crates.
  for (const p of linked.filter((p) => p.source !== null)) {
    await add(`${p.name} ${p.version}`, p.license, async () => {
      const files = await licenceFiles(dirname(p.manifest_path));
      const other = packages.find((q) => q.name === SAME_REPOSITORY[p.name]);
      if (files.length || !other || other.repository !== p.repository) return mitText(p.license, files);
      const text = mitText(p.license, await licenceFiles(dirname(other.manifest_path)));
      return `This crate has no licence file. The following is from ${other.name} ${other.version}, in the same repository.\n\n${text}`;
    });
  }

  // The Rust standard library. Its parts are merged before linking, so this
  // covers every part that exists for this target.
  const docs = join(sysroot, "share/doc/rust");
  const [ownParts, ...others] = (await read(docs, "COPYRIGHT-library.html")).split("<h3>📦 ");
  await add(`Rust standard library, ${run("rustc", "--version").trim()}`, "MIT OR Apache-2.0, with parts under Unicode-3.0", async () => {
    const inTree = ownParts.slice(ownParts.indexOf('<h2 id="in-tree-files">'));
    for (const [, licence] of inTree.matchAll(/License:<\/b> ([^<]+)/g)) {
      const unknown = licence.split(/ OR | AND |[()]/).filter((l) => l && !RUST_LICENCES.has(l));
      if (unknown.length) throw new Error(`a part has the licence ${unknown}, which is not handled`);
    }
    const about = plain(ownParts.slice(ownParts.indexOf('<h2 id="longer-version">')))
      .replace(/^[^\S\n]+/gm, "")
      .replace(/Out-of-tree dependencies[^]*/, "")
      .replace(/\n{2,}/g, "\n");
    // Without the first lines, which are a form to fill in.
    const mit = (await read(docs, "licenses/MIT.txt")).replace(/^[^]*?(?=Permission is hereby)/, "");
    return `${about}\n${mit}\n${await read(docs, "licenses/Unicode-3.0.txt")}`;
  });
  const parts = (await readdir(join(sysroot, "lib/rustlib", TARGET, "lib")))
    .map((name) => name.match(/^lib(\w+)-[\da-f]+\.rlib$/)?.[1])
    .filter((name) => name && !RUST_OWN.test(name));
  for (const part of parts) {
    if (part === "compiler_builtins") {
      await add("compiler-builtins, part of Rust", "MIT AND Apache-2.0 WITH LLVM-exception", () =>
        read(sysroot, "lib/rustlib/src/rust/library/compiler-builtins/LICENSE.txt").catch(() => {
          throw new Error("no licence text. Run: rustup component add rust-src");
        }),
      );
      continue;
    }
    const section = others.find((s) => s.match(/^(.+?)-\d/)[1].replaceAll("-", "_") === part);
    // Rust builds a few crates for every target but only uses them on some, and
    // its notices leave those out. They matter once the engine has code of them.
    if (!section && !hasCodeOf(map, part)) continue;
    const name = section?.slice(0, section.indexOf("<")) ?? part;
    const licence = section && plain(section.match(/License:<\/b> ([^<]+)/)[1]);
    await add(`${name}, part of the Rust standard library`, licence, () => {
      if (!section) throw new Error("Rust's COPYRIGHT-library.html does not list it");
      const files = [...section.matchAll(/<code>([^<]+)<\/code><\/summary>\s*<pre>([^]*?)<\/pre>/g)];
      return mitText(licence, files.map(([, file, text]) => [file, plain(text)]));
    });
  }

  return { html: page(sections, problems), problems };
}

function page(sections, problems) {
  const draft = problems.length
    ? `    <p><strong>Draft, not for publishing.</strong> These notices are missing:</p>
    <ul>
${problems.map((p) => `      <li>${escape(p)}</li>`).join("\n")}
    </ul>\n`
    : "";
  const body = sections.map(
    ({ name, licence, text }) =>
      `    <section>\n      <h2>${escape(name)}</h2>\n      <p>Licence: ${escape(licence)}</p>\n      <pre>${escape(text)}</pre>\n    </section>`,
  );
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Licence notices - Smolcade</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="style.css">
</head>
<body class="start notices">
  <main>
    <p><a href="index.html">All games</a></p>
    <h1>Licence notices</h1>
${draft}    <p>The games run on an engine that contains the software below. Where a part offers a choice of licences, it is used under the MIT licence.</p>
${body.join("\n")}
  </main>
</body>
</html>
`;
}
