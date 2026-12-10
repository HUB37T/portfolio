"use strict";
// The emblem background answers the pointer: the nearest emblem lights up and links to it,
// like a device attaching to a node. Without this script the same SVG stays as a still-life CSS background.
const url = new URL("img/bg.svg?v=3", document.currentScript.src);
fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(r.status))).then((text) => {
  const layer = document.createElement("div");
  layer.className = "bg";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = text;
  document.body.prepend(layer);
  document.body.classList.add("live");
  // Below the first screen the text spans the whole width, so the network steps back.
  const dim = () => document.body.classList.toggle("scrolled", scrollY > innerHeight / 3);
  addEventListener("scroll", dim, { passive: true });
  dim();
  const svg = layer.firstElementChild;
  const layers = [...svg.querySelectorAll("[data-depth]")];
  const nodes = [...svg.querySelectorAll("[data-x]")];
  const link = svg.querySelector(".bg-pointer");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let lit;
  function attach(event) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    // With a mouse the two layers slide by different amounts, which reads as depth.
    const slide = event.pointerType === "mouse" && !still.matches;
    const ox = slide ? event.clientX / innerWidth - 0.5 : 0;
    const oy = slide ? event.clientY / innerHeight - 0.5 : 0;
    layers.forEach((l) => { l.style.transform = `translate(${-ox * l.dataset.depth}px, ${-oy * l.dataset.depth}px)`; });
    const at = (n) => {
      const depth = n.parentNode.dataset.depth;
      return [Number(n.dataset.x) - ox * depth, Number(n.dataset.y) - oy * depth];
    };
    const away = (n) => Math.hypot(at(n)[0] - p.x, at(n)[1] - p.y);
    const near = nodes.reduce((best, n) => (away(n) < away(best) ? n : best));
    if (near !== lit) { lit?.classList.remove("on"); near.classList.add("on"); lit = near; }
    link.setAttribute("d", `M${p.x} ${p.y}L${at(near).join(" ")}`);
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
