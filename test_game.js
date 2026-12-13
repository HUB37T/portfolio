// Run: node test_game.js
const assert = require("node:assert");
const { turn, online, solved, scramble, sites } = require("./site/game.js");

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
console.log("game logic ok");
