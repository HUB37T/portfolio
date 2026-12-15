// Run: node test_game.js
const assert = require("node:assert");
const { turn, online, solved, scramble, sites, restore } = require("./site/game.js");

for (let n = 0; n < 2000; n++) {
  const answer = solved();
  assert.strictEqual(online(answer).size, 16, "the generated answer connects every tile");
  assert(answer.every((mask) => mask > 0 && mask < 16));
  assert(sites(answer).length >= 5, "a dead end for every linked page");
  const board = scramble(answer);
  assert(online(board).size < 16, "a new board is never already solved");
  board.forEach((mask, i) => {
    assert([mask, turn(mask), turn(turn(mask)), turn(turn(turn(mask)))].includes(answer[i]), "turning can reach the answer");
  });
}
// a board kept for the tab comes back as it was; anything else is ignored
const kept = { start: scramble(solved()), spins: Array(16).fill(2), turns: 32 };
assert.strictEqual(restore(JSON.parse(JSON.stringify(kept))).turns, 32);
for (const bad of [null, {}, "x", { ...kept, start: kept.start.slice(1) }, { ...kept, spins: Array(16).fill(-1) },
  { ...kept, turns: 1.5 }, { ...kept, start: Array(16).fill(0) }, { ...kept, start: Array(16).fill(15) }]) {
  assert.strictEqual(restore(bad), null);
}
console.log("game logic ok");
