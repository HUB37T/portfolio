"use strict";
// The emblem background answers the pointer: the nearest emblem lights up and links to it,
// like a device attaching to a node. Without this script the same SVG stays as a still-life CSS background.
const url = new URL("img/bg.svg?v=2", document.currentScript.src);
fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(r.status))).then((text) => {
  const layer = document.createElement("div");
  layer.className = "bg";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = text;
  document.body.prepend(layer);
  document.body.classList.add("live");
  const svg = layer.firstElementChild;
  const nodes = [...svg.querySelectorAll("[data-x]")];
  const link = svg.querySelector(".bg-pointer");
  let lit;
  function attach(event) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const far = (n) => Math.hypot(n.dataset.x - p.x, n.dataset.y - p.y);
    const near = nodes.reduce((best, n) => (far(n) < far(best) ? n : best));
    if (near !== lit) { lit?.classList.remove("on"); near.classList.add("on"); lit = near; }
    link.setAttribute("d", `M${p.x} ${p.y}L${near.dataset.x} ${near.dataset.y}`);
    link.style.visibility = "visible";
  }
  addEventListener("pointermove", attach, { passive: true });
  addEventListener("pointerdown", attach, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => {
    lit?.classList.remove("on");
    lit = undefined;
    link.style.visibility = "hidden";
  });
}).catch(() => {});
