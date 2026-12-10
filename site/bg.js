"use strict";
// The emblem background answers the pointer: the nearest emblem lights up and links to it,
// like a device attaching to a node, and emblems can be dragged with a mouse. Without this script the same SVG stays as a still-life CSS background.
const url = new URL("img/bg.svg?v=4", document.currentScript.src);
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
  // Each cable and packet path starts and ends on an emblem's centre, so match them up to move them together.
  const wires = [...svg.querySelectorAll(".bg-link, animateMotion")].map((el) => {
    const attr = el.hasAttribute("path") ? "path" : "d";
    const [x1, y1, x2, y2] = el.getAttribute(attr).match(/-?[\d.]+/g).map(Number);
    const end = (x, y) => nodes.find((n) => n.parentNode === el.closest("[data-depth]") && +n.dataset.x === x && +n.dataset.y === y);
    return { el, attr, from: end(x1, y1), to: end(x2, y2) };
  });
  const home = new Map(nodes.map((n) => [n, [+n.dataset.x, +n.dataset.y]]));
  function move(node, x, y) {
    node.dataset.x = x;
    node.dataset.y = y;
    node.setAttribute("transform", `translate(${x - home.get(node)[0]} ${y - home.get(node)[1]})`);
    for (const { el, attr, from, to } of wires) {
      if (from === node || to === node) el.setAttribute(attr, `M${from.dataset.x} ${from.dataset.y}L${to.dataset.x} ${to.dataset.y}`);
    }
  }

  let lit, held;
  const point = (event) => new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  function light(node) {
    if (node === lit) return;
    lit?.classList.remove("on");
    node?.classList.add("on");
    lit = node;
  }
  // Lights the nearest emblem and returns it if the mouse is on it and not on page content.
  function attach(event) {
    const p = point(event);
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
    light(near);
    link.setAttribute("d", `M${p.x} ${p.y}L${at(near).join(" ")}`);
    link.style.visibility = "visible";
    // touch is left alone so that swiping over the network still scrolls the page
    const free = event.pointerType !== "touch" && !event.target.closest("dialog,a,button,img,figure,p,h1,h2,h3,li,dt,dd,.game");
    return free && away(near) <= near.querySelector(".bg-disc").r.baseVal.value * 1.2 ? near : undefined;
  }
  const cursor = (value) => { document.documentElement.style.cursor = value; };
  const drop = () => { held = undefined; cursor(""); };

  addEventListener("pointerdown", (event) => {
    const node = attach(event);
    if (!node || event.button !== 0) return;
    event.preventDefault(); // no text selection while dragging
    const p = point(event);
    held = { node, dx: node.dataset.x - p.x, dy: node.dataset.y - p.y };
    link.style.visibility = "hidden";
    cursor("grabbing");
  });
  addEventListener("pointermove", (event) => {
    if (held && !(event.buttons & 1)) drop(); // the button was released outside the window
    if (!held) return cursor(attach(event) ? "grab" : "");
    const p = point(event);
    move(held.node, Math.round(p.x + held.dx), Math.round(p.y + held.dy));
  }, { passive: true });
  addEventListener("pointerup", drop);
  addEventListener("pointercancel", drop);
  document.documentElement.addEventListener("pointerleave", () => {
    if (held) return;
    light(undefined);
    link.style.visibility = "hidden";
  });
}).catch(() => {});
