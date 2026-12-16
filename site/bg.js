"use strict";
// The emblem background answers the pointer: the nearest emblem lights up and links to it,
// like a device attaching to a node, and emblems can be dragged with a mouse. Without this script the same SVG stays as a still-life CSS background.
const url = new URL("img/bg.svg?v=7", document.currentScript.src);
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

  // Home page only: the mouse is a phone served by the closest 5G tower, and when it is handed over the
  // model's KV cache has to follow. Only the public research topic is drawn: no method, no numbers.
  // Narrow screens stack the page over the network, where the story could not be read.
  const wide = !matchMedia("(max-width: 960px)").matches;
  const towers = wide && document.getElementById("research") ? nodes.filter((n) => "gnb" in n.dataset) : [];
  const story = towers.length > 1 ? handover() : undefined;

  function handover() {
    const add = (name, inner) => {
      const g = document.createElementNS(svg.namespaceURI, "g");
      g.setAttribute("class", name);
      g.innerHTML = inner;
      svg.append(g);
      return g;
    };
    const backhaul = add("bg-backhaul", "<path/>");
    const kv = add("bg-kv", '<rect x="-60" y="-18" width="120" height="36" rx="18"/>' +
      '<path d="M-46-5h10v10h-10zM-43-8v3M-39-8v3M-43 5v3M-39 5v3M-49-2h3M-49 2h3M-36-2h3M-36 2h3"/><text x="12" y="6">KV cache</text>');
    const phone = add("bg-ue", '<rect x="-11" y="-20" width="22" height="40" rx="5"/><path d="M-4 13h8"/>');
    const caption = document.createElement("p");
    caption.className = "story";
    caption.setAttribute("aria-hidden", "true");
    caption.textContent = "Your phone is served by the nearest 5G tower (gNB).";
    document.querySelector(".hero .actions").after(caption);
    const show = (on) => [kv, backhaul].forEach((g) => g.classList.toggle("show", on));
    let serving, flight;
    const hops = nodes.filter((n) => "hop" in n.dataset).sort((a, b) => a.dataset.hop - b.dataset.hop);
    // the cables from one tower to another, through whatever lies between
    const cables = (a, b) => {
      const i = hops.indexOf(a), j = hops.indexOf(b);
      return i < j ? hops.slice(i, j + 1) : hops.slice(j, i + 1).reverse();
    };
    // the point a share t of the way along a line through points
    const along = (points, t) => {
      const lengths = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i][0], q[1] - points[i][1]));
      let left = t * lengths.reduce((a, b) => a + b, 0), i = 0;
      while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
      const k = lengths[i] ? left / lengths[i] : 1;
      return points[i].map((v, axis) => v + (points[i + 1][axis] - v) * k);
    };

    // Where the label sits for a tower: the first spot that is on screen and clear of the menu and the puzzle card,
    // which are drawn over the background.
    function beside([x, y]) {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return [point({ clientX: r.left, clientY: r.top }), point({ clientX: r.right, clientY: r.bottom })];
      };
      const { clientWidth, clientHeight } = document.documentElement;
      const from = point({ clientX: 0, clientY: 0 }), end = point({ clientX: clientWidth, clientY: clientHeight });
      const card = box(document.querySelector(".game"));
      const covers = [card, ...[...document.querySelectorAll("nav a")].map(box)];
      const free = ([u, v]) => u - 60 >= from.x && u + 60 <= end.x && v - 18 >= from.y && v + 18 <= end.y &&
        covers.every(([a, b]) => u + 60 <= a.x || u - 60 >= b.x || v + 18 <= a.y || v - 18 >= b.y);
      const spot = [
        [x, Math.max(from.y + 22, y - 80)], [x, y + 80], [x - 125, y], [x + 125, y], // above, below, left, right
        [card[1].x + 64, y], [Math.min(x, end.x - 64), card[1].y + 24], // beside the card, under it
      ].find(free) ?? [x, y - 80];
      return [spot[0] - x, spot[1] - y];
    }

    function fly(route, start, where) {
      const began = performance.now(), mine = (flight = { at: start });
      const [dx, dy] = beside(where(route.at(-1))); // fixed for the whole flight, so the label does not jump
      show(true);
      requestAnimationFrame(function step(now) {
        if (flight !== mine) return; // handed over again: the newer flight carries on from here
        const t = still.matches ? 1 : Math.min(1, Math.max(0, (now - began) / 2000));
        const points = [start, ...route.slice(1).map(where)];
        mine.at = along(points, t);
        backhaul.firstChild.setAttribute("d", `M${points.join("L")}`);
        kv.setAttribute("transform", `translate(${mine.at[0] + dx} ${mine.at[1] + dy})`);
        if (t < 1) return requestAnimationFrame(step);
        setTimeout(() => {
          if (flight !== mine) return;
          flight = undefined;
          show(false);
          caption.textContent = "The cache arrived. That transfer between gNBs is what I\u2019m looking into.";
        }, 900);
      });
    }

    // p is the phone; where(node) is a tower's position on screen, in drawing units
    return (p, where, mouse) => {
      phone.style.display = mouse ? "none" : "";
      const away = (n) => Math.hypot(where(n)[0] - p.x, where(n)[1] - p.y);
      const best = towers.reduce((a, b) => (away(b) < away(a) ? b : a));
      serving ??= best;
      if (away(best) < away(serving) - 60) { // a margin, as in real handover, so it does not flap
        const route = cables(serving, best);
        const start = flight ? flight.at : where(serving);
        serving = best;
        caption.textContent = "Handover: the AI model\u2019s KV cache has to follow you to the new gNB.";
        fly(route, start, where);
      }
      light(serving);
      phone.setAttribute("transform", `translate(${p.x} ${p.y})`);
      link.setAttribute("d", `M${p.x} ${p.y}L${where(serving).join(" ")}`);
      link.style.visibility = "visible";
    };
  }

  let lit, held, handled; // handled: a mouse has taken over the phone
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
    if (!story) {
      light(near);
      link.setAttribute("d", `M${p.x} ${p.y}L${at(near).join(" ")}`);
      link.style.visibility = "visible";
    } else if (event.pointerType === "mouse") {
      handled = true;
      story(p, at, true);
    }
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
    if (held || story) return;
    light(undefined);
    link.style.visibility = "hidden";
  });

  // Until a mouse moves (and on touch screens) the phone walks by itself, there and back,
  // outside the cables so that the page content does not hide it.
  if (story) {
    const where = (n) => [Number(n.dataset.x), Number(n.dataset.y)];
    const round = [[900, 150], [1150, 55], [1390, 60], [1555, 220], [1565, 400], [1550, 610]];
    let walked = 0, last;
    const walk = (now) => {
      if (handled) return;
      if (scrollY <= innerHeight / 3) {
        walked += Math.min(100, now - (last ?? now));
        const left = point({ clientX: 0, clientY: 0 }).x;
        const way = round.filter(([x]) => x > left + 20);
        const stops = [...way, ...way.slice(1, -1).reverse()];
        const leg = still.matches ? 0 : walked / 1700, i = Math.floor(leg), t = leg - i;
        const a = stops[i % stops.length], b = stops[(i + 1) % stops.length];
        story({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t }, where);
      }
      last = now;
      if (!still.matches) requestAnimationFrame(walk);
    };
    requestAnimationFrame(walk);
  }
}).catch(() => {});
