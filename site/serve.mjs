// Shows the built website on this computer. The site is static files, and any web server will do.
// This one sends the headers and the packed texts that a good host sends.
//
//     node site/serve.mjs [folder]     default: target/site. PORT, default 5000
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync } from "node:zlib";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", ".lua": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml", ".wasm": "application/wasm", ".webp": "image/webp", ".avif": "image/avif",
  ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml",
};
const PACKED = new Set([".html", ".css", ".js", ".wasm", ".json", ".lua", ".txt", ".xml"]);
const folder = process.argv[2] ?? fileURLToPath(new URL("../target/site", import.meta.url));
const port = Number(process.env.PORT ?? 5000);

const files = new Map();
for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  const content = await readFile(path);
  files.set(`/${relative(folder, path).split(sep).join("/")}`, {
    content, tag: `W/"${createHash("sha256").update(content).digest("base64url").slice(0, 20)}"`,
  });
}

createServer((request, response) => {
  const send = (status, headers = {}, body = "") => {
    response.writeHead(status, { "X-Content-Type-Options": "nosniff", "Content-Length": body.length, ...headers });
    response.end(request.method === "HEAD" ? undefined : body);
  };
  if (request.method !== "GET" && request.method !== "HEAD") return send(405, { Allow: "GET, HEAD" });
  let path;
  try {
    path = decodeURIComponent(request.url.split("?")[0]);
  } catch {
    return send(400);
  }
  const name = files.has(path) ? path : `${path.replace(/\/+$/, "")}/index.html`;
  const found = files.has(name);
  const file = files.get(name) ?? files.get("/404.html");
  if (!file) return send(404);
  const type = extname(found ? name : "/404.html");
  const headers = {
    "Content-Type": TYPES[type] ?? "application/octet-stream",
    // Addresses under static/ change with their content. All others are asked for again.
    "Cache-Control": found && name.startsWith("/static/") ? "public, max-age=31536000, immutable" : "no-cache",
    ETag: file.tag,
    Vary: "Accept-Encoding",
  };
  if (found && request.headers["if-none-match"]?.includes(file.tag)) {
    response.writeHead(304, headers);
    return response.end();
  }
  const brotli = PACKED.has(type) && /\bbr\b/.test(request.headers["accept-encoding"] ?? "");
  if (brotli) file.packed ??= brotliCompressSync(file.content);
  if (brotli) headers["Content-Encoding"] = "br";
  send(found ? 200 : 404, headers, brotli ? file.packed : file.content);
}).listen(port, "127.0.0.1", () => console.log(`${files.size} files on port ${port}`));
