// Gives pictures the color of their entity, for browsers without WebGL. In the image, the
// parts to color are shades of magenta. Of a pixel, `min(red, blue) - green` is magenta, and
// that much of the entity's color replaces it. webgl.js does the same on the graphics chip.

// Coloring takes long, so the pictures drawn last are kept, up to 32 MB. Keeping all would
// take as much memory as an image for each color.
const KEPT_PIXELS = 8e6;

export function createRecolorer() {
  const kept = new Map();
  let pixels = 0;
  const work = new OffscreenCanvas(1, 1);
  const context = work.getContext("2d", { willReadFrequently: true });

  function recolor(image, [left, top, w, h], color) {
    [work.width, work.height] = [w, h];
    context.drawImage(image, left, top, w, h, 0, 0, w, h);
    const picture = context.getImageData(0, 0, w, h);
    const { data } = picture;
    const [red, green, blue] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
    for (let i = 0; i < data.length; i += 4) {
      const magenta = Math.min(data[i], data[i + 2]) - data[i + 1];
      if (magenta <= 0) continue;
      data[i] += magenta * (red - 1);
      data[i + 1] += magenta * green;
      data[i + 2] += magenta * (blue - 1);
    }
    const result = new OffscreenCanvas(w, h);
    result.getContext("2d").putImageData(picture, 0, 0);
    return result;
  }

  // The part `from` of an image in a color. `key` names the part and the color.
  return (key, image, from, color) => {
    let picture = kept.get(key);
    if (picture) kept.delete(key);
    else {
      picture = recolor(image, from, color);
      pixels += picture.width * picture.height;
    }
    // Now it is the last one, and the first one is the next to go.
    kept.set(key, picture);
    for (const [old, { width, height }] of kept) {
      if (pixels <= KEPT_PIXELS || old === key) break;
      pixels -= width * height;
      kept.delete(old);
    }
    return picture;
  };
}
