// Lists the games on the start page.

import { GAMES } from "./games.js";
import { NOTICES } from "./paths.js";

const make = (tag, ...children) => {
  const element = document.createElement(tag);
  element.append(...children);
  return element;
};

const heading = (text, scope) => {
  const cell = make("th", text);
  cell.scope = scope;
  return cell;
};

const controlsTable = (title, controls) =>
  make(
    "table",
    make("caption", `${title} controls`),
    make("thead", make("tr", ...["Action", "Keys and mouse", "Touch"].map((t) => heading(t, "col")))),
    make(
      "tbody",
      ...controls.map(([action, ...ways]) =>
        make("tr", heading(action, "row"), ...ways.map((way) => make("td", way))),
      ),
    ),
  );

for (const [folder, { title, about, controls }] of Object.entries(GAMES)) {
  const link = make("a", `Play ${title}`);
  link.href = `play.html?game=${folder}`;
  document
    .getElementById("games")
    .append(make("li", make("h2", title), make("p", about), link, controlsTable(title, controls)));
}

if (NOTICES) {
  const link = make("a", "Licence notices");
  link.href = NOTICES;
  document.querySelector("main").append(make("footer", link));
}
