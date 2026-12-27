// Writes the text of an entity, for both ways to draw.

const FONTS = {
  mono: ["", "ui-monospace, Menlo, Consolas, monospace"],
  sans: ["600 ", "system-ui, sans-serif"],
  serif: ["bold ", 'Palatino, "Palatino Linotype", "Book Antiqua", Georgia, serif'],
};

// Sets the font so that `text` is `h` tall, or smaller to fit `w`. Returns how wide it is.
export function fitText(context, font, { w, h, text }) {
  const [weight, family] = FONTS[font];
  context.font = `${weight}${h}px ${family}`;
  const width = context.measureText(text).width;
  if (width <= w) return width;
  context.font = `${weight}${(h * w) / width}px ${family}`;
  return w;
}

export function drawText(context, font, { x, y, w, h, text }) {
  fitText(context, font, { w, h, text });
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, x + w / 2, y + h / 2);
}
