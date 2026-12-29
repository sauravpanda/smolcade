// Runs in play.html before the page's own scripts, and only in the app. It makes the player
// stop and go on, turns the link back to the list into a pause button, and tells the app
// when a button on the screen goes down.
(() => {
  const tell = (message) => window.webkit.messageHandlers.app.postMessage(message);
  const nextFrame = window.requestAnimationFrame.bind(window);
  let paused = false;
  let waiting = [];
  const app = {
    frames: 0,
    pause(on) {
      if (paused === on) return;
      paused = on;
      // The page lets go of all buttons when it loses the focus.
      if (on) window.dispatchEvent(new Event("blur"));
      const callbacks = waiting;
      waiting = [];
      callbacks.forEach((callback) => window.requestAnimationFrame(callback));
    },
  };
  window.smolcadeApp = app;
  // After a pause of more than a quarter of a second the player does not make up the time.
  window.requestAnimationFrame = (callback) => {
    if (paused) return waiting.push(callback);
    return nextFrame((now) => {
      // Paused between the request and the frame.
      if (paused) return waiting.push(callback);
      app.frames += 1;
      callback(now);
      if (app.frames === 1) tell("started");
    });
  };

  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = `
      #back a {
        display: grid; grid-auto-flow: column; place-content: center; gap: 5px;
        width: 44px; height: 44px; margin: 4px; padding: 0;
      }
      #back a::before, #back a::after { content: ""; width: 5px; height: 18px; border-radius: 1px; background: #b6c2cf; }
      #back a:active::before, #back a:active::after { background: #fff; }`;
    document.head.append(style);
    const back = document.querySelector("#back a");
    back.textContent = "";
    back.setAttribute("aria-label", "Pause");
    back.setAttribute("role", "button");
    back.addEventListener("click", (event) => {
      event.preventDefault();
      tell("pause");
    });

    const held = new Set();
    const watch = new MutationObserver((changes) => {
      let pressed = false;
      for (const { target } of changes) {
        if (!target.matches("button")) continue;
        if (!target.classList.contains("held")) held.delete(target);
        else if (!held.has(target)) {
          held.add(target);
          pressed = true;
        }
      }
      if (pressed) tell("press");
    });
    for (const id of ["pad", "actions"]) {
      watch.observe(document.getElementById(id), { subtree: true, attributeFilter: ["class"] });
    }
  });
})();
