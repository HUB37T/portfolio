"use strict";
// Emblem map: picking an area shows its text and lights up its connections.
const emblems = [...document.querySelectorAll(".emblem")];
function pick(area) {
  emblems.forEach((e) => e.setAttribute("aria-pressed", String(e.dataset.area === area)));
  document.querySelectorAll(".panel > div").forEach((d) => { d.hidden = d.dataset.area !== area; });
  document.querySelectorAll(".wires line").forEach((l) => l.classList.toggle("on", l.dataset.ends.split(" ").includes(area)));
}
emblems.forEach((e) => {
  e.addEventListener("click", () => pick(e.dataset.area));
  e.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") pick(e.dataset.area); });
});
pick("ai");
