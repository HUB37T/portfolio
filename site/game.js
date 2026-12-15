"use strict";
// Network puzzle: turn the tiles until every site has a cable path back to the core.
// While a site is online it shows a link to a part of the portfolio.
const SIZE = 4, CORE = 5;
// A tile is a bit mask of the sides its cables reach: [bit, dx, dy, bit of the facing side]
const SIDES = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]];
const turn = (mask) => ((mask << 1) | (mask >> 3)) & 15; // a quarter turn clockwise

function neighbour(i, dx, dy) {
  const x = (i % SIZE) + dx, y = Math.floor(i / SIZE) + dy;
  return x < 0 || y < 0 || x >= SIZE || y >= SIZE ? -1 : y * SIZE + x;
}

function online(masks) {
  const seen = new Set([CORE]); // a Set grows while it is iterated, so this is a breadth-first search
  for (const i of seen) {
    for (const [bit, dx, dy, back] of SIDES) {
      const j = neighbour(i, dx, dy);
      if (j >= 0 && masks[i] & bit && masks[j] & back) seen.add(j);
    }
  }
  return seen;
}

// The dead ends are the sites; a turn never changes how many sides a tile has.
const sites = (masks) => masks.flatMap((m, i) => (i !== CORE && (m & (m - 1)) === 0 ? [i] : []));

// Every board has room for each project: regrow the rare tree with too few dead ends.
function solved(random = Math.random) {
  let masks;
  do masks = grow(random); while (sites(masks).length < SITES.length);
  return masks;
}

// Growing a random spanning tree from the core guarantees every board has a solution.
function grow(random) {
  const masks = Array(SIZE * SIZE).fill(0), done = new Set([CORE]);
  while (done.size < masks.length) {
    const edges = [...done].flatMap((i) => SIDES.map(([bit, dx, dy, back]) => [i, neighbour(i, dx, dy), bit, back])
      .filter(([, j]) => j >= 0 && !done.has(j)));
    const [i, j, bit, back] = edges[Math.floor(random() * edges.length)];
    masks[i] |= bit;
    masks[j] |= back;
    done.add(j);
  }
  return masks;
}

function scramble(masks, random = Math.random) {
  let out;
  do {
    out = masks.map((m) => {
      for (let k = Math.floor(random() * 4); k > 0; k--) m = turn(m);
      return m;
    });
  } while (online(out).size === out.length);
  return out;
}

// shortcut: the links are written here, not read from the editor's content; change both if a page moves
const ICONS = { // name, 48x48 line icon, link, link text
  core: ["Core", '<path d="M24 17v8M10 33v-8h28v8M24 25v8"/><rect x="18" y="7" width="12" height="10" rx="2"/><rect x="5" y="33" width="10" height="9" rx="2"/><rect x="19" y="33" width="10" height="9" rx="2"/><rect x="33" y="33" width="10" height="9" rx="2"/>'],
  radio: ["5G site", '<path d="M16 44 24 20l8 24M19 35h10"/><circle cx="24" cy="16" r="3"/><path d="M17 23a10 10 0 0 1 0-14M31 9a10 10 0 0 1 0 14"/>', "kv-cache/", "5G research"],
  ai: ["AI server", '<rect x="12" y="12" width="24" height="24" rx="4"/><path d="M18 12V5M30 12V5M18 43v-7M30 43v-7M12 18H5M12 30H5M43 18h-7M43 30h-7M18 30l4-12 4 12M19.5 26h5M31 18v12"/>', "rain/", "Rain prediction"],
  server: ["Server", '<rect x="8" y="7" width="32" height="10" rx="2"/><rect x="8" y="19" width="32" height="10" rx="2"/><rect x="8" y="31" width="32" height="10" rx="2"/><path d="M14 12h.1M14 24h.1M14 36h.1"/>', "wastenot/", "WasteNot AI"],
  router: ["Router", '<rect x="6" y="26" width="36" height="14" rx="3"/><path d="M13 33h.1M20 33h.1M32 26V14M25 13a10 10 0 0 1 14 0"/>', "network/", "Network walkthrough"],
  camera: ["Camera", '<rect x="6" y="15" width="36" height="25" rx="4"/><path d="M16 15l4-7h8l4 7"/><circle cx="24" cy="27" r="7"/>', "traq/", "Vehicle tracking"],
};
const SITES = ["ai", "router", "camera", "server", "radio"];
// where each side of a tile ends, in the 100x100 drawing
const EDGE = { 1: "50 0", 2: "100 50", 4: "50 100", 8: "0 50" };

// The board is kept for this tab, so coming back from a page you opened carries on where you left off.
// shortcut: only the shape is checked, not that the saved board can be solved; a tab only ever holds its own boards
const KEY = "porto-puzzle";
function restore(saved) {
  const all = (list, ok) => Array.isArray(list) && list.length === SIZE * SIZE && list.every(ok);
  const good = saved && all(saved.start, (m) => Number.isInteger(m) && m > 0 && m < 16)
    && all(saved.spins, (n) => Number.isInteger(n) && n >= 0 && n < 1e6)
    && Number.isInteger(saved.turns) && saved.turns >= 0 && sites(saved.start).length >= SITES.length;
  return good ? saved : null;
}

function mount(root) {
  const board = root.querySelector(".board"), status = root.querySelector("[aria-live]");
  let masks, turns, start, spins;
  const found = document.createElement("ul"); // a link for each kind of site that is online right now
  found.className = "found";
  found.setAttribute("aria-label", "Unlocked pages");
  root.append(found);

  function unlock(kind) {
    if (found.querySelector(`[data-kind="${kind}"]`)) return;
    const [, , href, label] = ICONS[kind];
    const item = document.createElement("li");
    item.dataset.kind = kind;
    item.innerHTML = `<a class="btn" href="${href}">${label}</a>`;
    found.append(item);
  }

  // Once won, dashes travel outwards from the core: in by the side nearer the core, out by the rest.
  function send() {
    const toCore = { [CORE]: 0 };
    for (const i of online(masks)) {
      for (const [bit, dx, dy, back] of SIDES) {
        const j = neighbour(i, dx, dy);
        if (j >= 0 && masks[i] & bit && masks[j] & back && j !== CORE && !(j in toCore)) toCore[j] = back;
      }
    }
    [...board.children].forEach((tile, i) => {
      const paths = SIDES.filter(([bit]) => masks[i] & bit)
        .map(([bit]) => (bit === toCore[i] ? `M${EDGE[bit]}L50 50` : `M50 50L${EDGE[bit]}`));
      tile.querySelector(".packets").setAttribute("d", paths.join(""));
    });
  }

  function draw() {
    const lit = online(masks), won = lit.size === masks.length;
    [...board.children].forEach((tile, i) => {
      tile.classList.toggle("on", lit.has(i));
      tile.setAttribute("aria-label", `${tile.dataset.name}, row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}, ${lit.has(i) ? "online" : "offline"}`);
      tile.setAttribute("aria-disabled", String(won));
    });
    const live = new Set([...board.children].filter((tile, i) => lit.has(i) && tile.dataset.kind).map((tile) => tile.dataset.kind));
    for (const item of [...found.children]) if (!live.has(item.dataset.kind)) item.remove();
    live.forEach(unlock);
    if (won) send();
    root.classList.toggle("won", won);
    const count = `${turns} ${turns === 1 ? "turn" : "turns"}`;
    status.textContent = won ? `All sites online in ${count}.` : `${lit.size} of ${masks.length} online, ${count}.`;
  }

  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ start, spins, turns })); } catch { /* storage may be blocked */ }
  }

  // The cables are drawn as dealt and rotated by the turns made, so a saved board is the start plus the turns.
  function deal(saved) {
    start = saved ? saved.start : scramble(solved());
    spins = saved ? saved.spins : Array(start.length).fill(0);
    turns = saved ? saved.turns : 0;
    masks = start.map((m, i) => {
      for (let k = spins[i] % 4; k > 0; k--) m = turn(m);
      return m;
    });
    let site = 0;
    board.replaceChildren(...start.map((mask, i) => {
      const ends = SIDES.filter(([bit]) => mask & bit).length;
      const kind = i === CORE ? "core" : ends === 1 ? SITES[site++ % SITES.length] : null;
      const cables = [[1, "V0"], [2, "H100"], [4, "V100"], [8, "H0"]].filter(([bit]) => mask & bit).map(([, to]) => `M50 50${to}`).join("");
      const hub = kind
        ? `<circle class="disc" cx="50" cy="50" r="27"/><g class="icon" transform="translate(31 31) scale(.8)">${ICONS[kind][1]}</g>`
        : '<circle class="joint" cx="50" cy="50" r="8"/>';
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = kind === "core" ? "tile core" : "tile";
      tile.dataset.name = kind ? ICONS[kind][0] : "Cable";
      if (kind && kind !== "core") tile.dataset.kind = kind;
      tile.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="cable" d="${cables}"/><path class="packets"/>${hub}</svg>`;
      const cable = tile.querySelector(".cable");
      if (spins[i]) cable.style.rotate = `${spins[i] * 90}deg`; // set before it is on the page, so it does not animate
      tile.addEventListener("click", () => {
        if (tile.getAttribute("aria-disabled") === "true") return;
        masks[i] = turn(masks[i]);
        turns++;
        cable.style.rotate = `${++spins[i] * 90}deg`;
        draw();
        save();
      });
      return tile;
    }));
    draw();
    save();
  }

  root.querySelector(".again").addEventListener("click", () => deal());
  root.hidden = false;
  let saved = null;
  try { saved = restore(JSON.parse(sessionStorage.getItem(KEY))); } catch { /* nothing saved, or storage is blocked */ }
  deal(saved);
}

if (typeof document !== "undefined") mount(document.querySelector(".game"));
else module.exports = { turn, online, solved, scramble, sites, restore };
