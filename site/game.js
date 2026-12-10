"use strict";
// Network puzzle: turn the tiles until every site has a cable path back to the core.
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

// Growing a random spanning tree from the core guarantees every board has a solution.
function solved(random = Math.random) {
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

const ICONS = { // 48x48 line icons
  core: ["Core", '<path d="M24 17v8M10 33v-8h28v8M24 25v8"/><rect x="18" y="7" width="12" height="10" rx="2"/><rect x="5" y="33" width="10" height="9" rx="2"/><rect x="19" y="33" width="10" height="9" rx="2"/><rect x="33" y="33" width="10" height="9" rx="2"/>'],
  radio: ["5G site", '<path d="M16 44 24 20l8 24M19 35h10"/><circle cx="24" cy="16" r="3"/><path d="M17 23a10 10 0 0 1 0-14M31 9a10 10 0 0 1 0 14"/>'],
  ai: ["AI server", '<rect x="12" y="12" width="24" height="24" rx="4"/><path d="M18 12V5M30 12V5M18 43v-7M30 43v-7M12 18H5M12 30H5M43 18h-7M43 30h-7M18 30l4-12 4 12M19.5 26h5M31 18v12"/>'],
  server: ["Server", '<rect x="8" y="7" width="32" height="10" rx="2"/><rect x="8" y="19" width="32" height="10" rx="2"/><rect x="8" y="31" width="32" height="10" rx="2"/><path d="M14 12h.1M14 24h.1M14 36h.1"/>'],
  router: ["Router", '<rect x="6" y="26" width="36" height="14" rx="3"/><path d="M13 33h.1M20 33h.1M32 26V14M25 13a10 10 0 0 1 14 0"/>'],
};

function mount(root) {
  const board = root.querySelector(".board"), status = root.querySelector("[aria-live]");
  let masks, turns;

  function draw() {
    const lit = online(masks), won = lit.size === masks.length;
    [...board.children].forEach((tile, i) => {
      tile.classList.toggle("on", lit.has(i));
      tile.setAttribute("aria-label", `${tile.dataset.name}, row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}, ${lit.has(i) ? "online" : "offline"}`);
      tile.setAttribute("aria-disabled", String(won));
    });
    root.classList.toggle("won", won);
    const count = `${turns} ${turns === 1 ? "turn" : "turns"}`;
    status.textContent = won ? `All sites online in ${count}.` : `${lit.size} of ${masks.length} online, ${count}.`;
  }

  function deal() {
    masks = scramble(solved());
    turns = 0;
    let site = 0;
    board.replaceChildren(...masks.map((mask, i) => {
      const ends = SIDES.filter(([bit]) => mask & bit).length;
      const kind = i === CORE ? "core" : ends === 1 ? ["radio", "ai", "server", "router"][site++ % 4] : null;
      const cables = [[1, "V0"], [2, "H100"], [4, "V100"], [8, "H0"]].filter(([bit]) => mask & bit).map(([, to]) => `M50 50${to}`).join("");
      const hub = kind
        ? `<circle class="disc" cx="50" cy="50" r="27"/><g class="icon" transform="translate(31 31) scale(.8)">${ICONS[kind][1]}</g>`
        : '<circle class="joint" cx="50" cy="50" r="8"/>';
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = kind === "core" ? "tile core" : "tile";
      tile.dataset.name = kind ? ICONS[kind][0] : "Cable";
      tile.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="cable" d="${cables}"/>${hub}</svg>`;
      let spins = 0;
      tile.addEventListener("click", () => {
        if (tile.getAttribute("aria-disabled") === "true") return;
        masks[i] = turn(masks[i]);
        turns++;
        tile.querySelector(".cable").style.rotate = `${++spins * 90}deg`;
        draw();
      });
      return tile;
    }));
    draw();
  }

  root.querySelector(".again").addEventListener("click", deal);
  root.hidden = false;
  deal();
}

if (typeof document !== "undefined") mount(document.querySelector(".game"));
else module.exports = { turn, online, solved, scramble };
