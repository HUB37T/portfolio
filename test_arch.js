"use strict";
// node test_arch.js: every hotspot on the diagram has a note, and every highlight stays inside it.
const assert = require("node:assert");
const { readFileSync } = require("node:fs");
const { STAGES, NOTES, PARTICIPANTS, MESSAGES } = require("./site/kv-cache/arch.js");
const page = readFileSync("site/kv-cache/index.html", "utf8");
const inside = (x, y) => x >= 0 && x <= 1600 && y >= 0 && y <= 890;
const keys = [...page.matchAll(/data-architecture-note="([^"]+)"/g)].map((m) => m[1]);
assert.strictEqual(keys.length, 29);
for (const key of keys) assert.ok(NOTES[key], "no note for " + key);
assert.strictEqual(STAGES.length, 12);
for (const stage of STAGES) {
  assert.ok(stage.label && stage.detail && /^#[0-9A-F]{6}$/i.test(stage.color), stage.id);
  for (const [x, y, w, h] of stage.boxes) assert.ok(inside(x, y) && inside(x + w, y + h), stage.id);
  for (const path of stage.paths) for (const [x, y] of path) assert.ok(inside(x, y), stage.id);
}
const sequence = readFileSync("site/kv-cache/sequence.html", "utf8");
for (const stage of STAGES) {
  assert.ok(sequence.includes('data-edge-id="' + stage.id + '"'), "no message " + stage.id);
  assert.ok(MESSAGES[stage.id], "no note for message " + stage.id);
  for (const name of [stage.from, stage.to]) assert.ok(PARTICIPANTS[name] && sequence.includes('data-node-id="' + name + '"'), "participant " + name);
}
console.log("architecture and sequence data ok");
