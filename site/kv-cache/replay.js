"use strict";
// Replays the measured time to first token when the request is served at gNB-3 instead of gNB-2.
const sim = document.querySelector(".sim");
const device = sim.querySelector(".device");
const SAY = {
  home: "The request is served at gNB-2, where its KV cache is.",
  recompute: "gNB-3 computes the KV cache again before it can send the first token.",
  offload: "gNB-3 passes the request back to gNB-2, so it pays the backhaul twice (TCP setup and request).",
  copy: "The cache was copied to gNB-3 before the request arrived. This assumes the copy had finished.",
};
function show() {
  const moved = device.value === "1";
  const picked = sim.querySelector("input[name=way]:checked");
  sim.dataset.at = moved ? "3" : "2";
  sim.dataset.way = picked.value;
  device.setAttribute("aria-valuetext", moved ? "at gNB-3" : "at gNB-2");
  sim.querySelector(".say").textContent = SAY[moved ? picked.value : "home"];
  sim.querySelectorAll("label").forEach((l) => l.classList.remove("run"));
  if (moved) {
    void sim.offsetWidth; // restart the bar animation
    picked.parentElement.classList.add("run");
  }
}
device.addEventListener("input", show);
// Picking a strategy also moves the device, so one tap already shows something.
sim.querySelectorAll("input[name=way]").forEach((r) => r.addEventListener("click", () => { device.value = "1"; show(); }));
show();
