// Draws a game with WebGL. Games with sprites that take the color of their entity use this:
// coloring takes no time and no memory on the graphics chip.
//
// Everything is a box that shows a part of a texture, or one color. Boxes are collected in
// order and drawn together, up to the point where one needs a texture too many.

import { drawText, fitText } from "./text.js";

// Textures in one drawing call. Every browser with WebGL 2 has at least 16.
const SLOTS = 8;
// Place and size on the screen, place and size in the texture, color and kind, and then the
// size of one copy and the slot of the texture.
const NUMBERS = 16;
// Boxes in one drawing call, a little more than a game can have entities.
const MOST = 1100;
const [SOLID, PICTURE, RECOLOR, TILE] = [0, 1, 2, 3];
// Height of the texture that holds all texts. It is as wide as the screen.
const TEXT_HEIGHT = 1024;

const VERTEX = `#version 300 es
in vec4 place;
in vec4 source;
in vec4 color;
in vec4 more;
uniform vec2 size;
out vec2 at;
flat out vec4 box;
flat out vec4 part;
flat out vec4 paint;
flat out vec4 extra;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  // One pixel larger on each side, for edges that lie between two pixels.
  at = place.xy - 1.0 + corner * (place.zw + 2.0);
  box = place;
  part = source;
  paint = color;
  extra = more;
  vec2 position = at / size * 2.0 - 1.0;
  gl_Position = vec4(position.x, -position.y, 0, 1);
}`;

const pick = (call) =>
  Array.from({ length: SLOTS - 1 }, (_, i) => `if (slot == ${i}) return ${call(i)};`).join("\n  ") +
  `\n  return ${call(SLOTS - 1)};`;
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 at;
flat in vec4 box;
flat in vec4 part;
flat in vec4 paint;
flat in vec4 extra;
uniform sampler2D images[${SLOTS}];
uniform bool sharp;
uniform float nudge;
out vec4 result;

vec4 smoothly(int slot, vec2 p) {
  ${pick((i) => `textureLod(images[${i}], p / vec2(textureSize(images[${i}], 0)), 0.0)`)}
}
vec4 exactly(int slot, ivec2 p) {
  ${pick((i) => `texelFetch(images[${i}], p, 0)`)}
}

// The place p in the part of the texture, without its neighbours at the edges.
vec4 picture(int slot, vec2 p) {
  return smoothly(slot, part.xy + clamp(p, vec2(0.5), part.zw - 0.5));
}

void main() {
  int kind = int(paint.a);
  int slot = int(extra.z);
  vec4 color = vec4(paint.rgb, 1);
  if (kind == ${TILE}) {
    vec2 p = (at + nudge - box.xy) / extra.xy * part.zw;
    if (sharp) color = exactly(slot, ivec2(part.xy + mod(floor(p), part.zw)));
    else {
      vec2 low = floor(p - 0.5);
      vec2 share = p - 0.5 - low;
      vec4 near[4];
      for (int i = 0; i < 4; i++)
        near[i] = exactly(slot, ivec2(part.xy + mod(low + vec2(i & 1, i >> 1), part.zw)));
      color = mix(mix(near[0], near[1], share.x), mix(near[2], near[3], share.x), share.y);
    }
  } else if (kind != ${SOLID}) {
    vec2 step = part.zw / box.zw;
    vec2 p = (at - box.xy) * step;
    if (sharp) color = exactly(slot, ivec2(part.xy + clamp(floor(p + nudge), vec2(0), part.zw - 1.0)));
    else if (max(step.x, step.y) <= 1.2) color = picture(slot, p);
    else {
      // Shown smaller than it is, so one point would miss some of it.
      vec2 a = step * 0.25;
      vec2 b = vec2(a.x, -a.y);
      color = (picture(slot, p + a) + picture(slot, p - a) + picture(slot, p + b) + picture(slot, p - b)) / 4.0;
    }
    if (kind == ${RECOLOR}) {
      float magenta = max(0.0, min(color.r, color.b) - color.g);
      color.rgb += magenta * (paint.rgb - vec3(1, 0, 1));
    }
  }
  // How much of this pixel the box covers.
  vec2 cover = max(vec2(0), min(at + 0.5, box.xy + box.zw) - max(at - 0.5, box.xy));
  result = color * cover.x * cover.y;
}`;

const colors = new Map();
function toRgb(color) {
  if (!colors.has(color)) {
    if (colors.size > 1000) colors.clear();
    colors.set(color, [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255));
  }
  return colors.get(color);
}

// The size of the largest texture, or 0 without WebGL or where it would run without a
// graphics chip, which is slower than drawing in 2D. Asked of another canvas, because the
// real one could not be drawn on in any other way after that.
export function largestTexture() {
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return 0;
  const largest = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return largest;
}

// Returns { draw }, or null without WebGL. Nothing is drawn until the images are ready.
// `takeSheets` returns them, as a map from file to ImageBitmap, or a promise of that. They are closed as soon as the chip has them. If the chip loses them, which
// can happen while a phone sleeps, it is called again.
export function createRenderer(canvas, { font, pixelated }, takeSheets) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const textures = new Map();
  const writer = new OffscreenCanvas(1, 1);
  const pen = writer.getContext("2d", { willReadFrequently: true });
  let uniforms, texts, written, numbers, count, used;
  let ready = false;

  function newTexture(filter) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  function start() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      const shaders = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
      throw new Error(`WebGL: ${gl.getProgramInfoLog(program)} ${shaders.join(" ")}`);
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    ["place", "source", "color", "more"].forEach((name, i) => {
      const index = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, 4, gl.FLOAT, false, NUMBERS * 4, i * 16);
      gl.vertexAttribDivisor(index, 1);
    });
    uniforms = Object.fromEntries(["size", "sharp", "nudge", "images"].map((name) => [name, gl.getUniformLocation(program, name)]));
    gl.uniform1iv(uniforms.images, Array.from({ length: SLOTS }, (_, i) => i));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    [texts, written, numbers, count, used] = [null, new Map(), new Float32Array(NUMBERS * MOST), 0, []];
  }

  async function takeImages() {
    textures.clear();
    for (const [file, sheet] of await takeSheets()) {
      const texture = newTexture(gl.LINEAR);
      // Their colors are already multiplied with their opacity.
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
      sheet.close();
      textures.set(file, texture);
    }
    ready = !gl.isContextLost();
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    ready = false;
    // Only then does the browser give it back.
    event.preventDefault();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    start();
    takeImages();
  });

  function flush() {
    used.forEach((texture, slot) => {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.bufferData(gl.ARRAY_BUFFER, numbers.subarray(0, count * NUMBERS), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    [count, used] = [0, []];
  }

  function add(kind, place, [red, green, blue], texture, source = [0, 0, 1, 1], tile = [1, 1]) {
    const another = texture && !used.includes(texture);
    if (count === MOST || (another && used.length === SLOTS)) flush();
    if (texture && !used.includes(texture)) used.push(texture);
    const slot = texture ? used.indexOf(texture) : 0;
    numbers.set([...place, ...source, red, green, blue, kind, ...tile, slot, 0], count++ * NUMBERS);
  }

  // Texts are written once and kept in a texture until it is full.
  function addText(e, [x, y, w, h]) {
    const width = Math.min(canvas.width, 4096);
    if (texts?.width !== width) {
      flush();
      if (texts) gl.deleteTexture(texts.texture);
      texts = { texture: newTexture(gl.LINEAR), width, x: 0, y: 0, row: 0 };
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, TEXT_HEIGHT);
      written.clear();
    }
    const key = `${e.color} ${w.toFixed(2)} ${e.h} ${h.toFixed(2)} ${e.text}`;
    let box = written.get(key);
    if (!box) {
      // In game pixels and scaled up, because fonts space small letters differently.
      const scale = h / e.h;
      const long = fitText(pen, font, { w: w / scale, h: e.h, text: e.text }) * scale;
      // Letters may reach a little out of their box. Even, so that the middle is a whole pixel.
      const full = [long + h, h * 1.6].map((length) => 2 * Math.ceil(length / 2) + 2);
      const shrink = Math.min(1, width / full[0], TEXT_HEIGHT / full[1]);
      const [boxW, boxH] = full.map((length) => Math.max(1, Math.floor(length * shrink)));
      if (texts.x + boxW > width) Object.assign(texts, { x: 0, y: texts.y + texts.row, row: 0 });
      if (texts.y + boxH > TEXT_HEIGHT) {
        // What is not drawn yet still needs the old texts.
        flush();
        written.clear();
        Object.assign(texts, { x: 0, y: 0, row: 0 });
      }
      [writer.width, writer.height] = [boxW, boxH];
      pen.scale(shrink * scale, shrink * scale);
      pen.fillStyle = e.color;
      drawText(pen, font, { ...e, x: (full[0] - w) / 2 / scale, y: (full[1] - h) / 2 / scale, w: w / scale });
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texts.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, texts.x, texts.y, gl.RGBA, gl.UNSIGNED_BYTE, writer);
      box = { source: [texts.x, texts.y, boxW, boxH], full };
      written.set(key, box);
      texts.x += boxW;
      texts.row = Math.max(texts.row, boxH);
    }
    const left = Math.round(x + w / 2) - box.full[0] / 2;
    const top = Math.round(y + h / 2) - box.full[1] / 2;
    add(PICTURE, [left, top, ...box.full], [0, 0, 0], texts.texture, box.source);
  }

  // `pictures` are entities and what the landscape has, in the order in which to draw them.
  // `world` and `screen` are { scale, left, top }: how the canvas shows the world, and what is
  // fixed. `source` returns where a frame of a sprite is in its image.
  function draw(background, pictures, sprites, source, { world, screen, nudge }) {
    if (!ready) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.size, canvas.width, canvas.height);
    gl.uniform1i(uniforms.sharp, pixelated);
    gl.uniform1f(uniforms.nudge, nudge);
    gl.clearColor(...toRgb(background), 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const e of pictures) {
      const { scale, left, top } = e.fixed ? screen : world;
      const place = [e.x * scale[0] - left, e.y * scale[1] - top, e.w * scale[0], e.h * scale[1]];
      if (e.text) {
        if (place[2] > 0 && place[3] > 0) addText(e, place);
        continue;
      }
      const sprite = e.sprite && sprites[e.sprite];
      const texture = sprite && textures.get(sprite.image);
      const color = toRgb(e.color);
      if (!texture) add(SOLID, place, color);
      else if (sprite.tile) {
        const tile = [sprite.tile[0] * scale[0], sprite.tile[1] * scale[1]];
        add(TILE, place, color, texture, source(sprite, e.frame ?? 0), tile);
      } else if (e.w > 0 && e.h > 0) {
        const at = pixelated ? place.map(Math.round) : place;
        add(sprite.recolor ? RECOLOR : PICTURE, at, color, texture, source(sprite, e.frame ?? 0));
      }
    }
    flush();
  }

  start();
  takeImages();
  return { draw };
}
