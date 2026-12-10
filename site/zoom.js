"use strict";
// Links to a picture open it in a pop-up. Without this script they open the image file as before.
const zoom = document.createElement("dialog");
zoom.className = "zoom";
zoom.innerHTML = '<button type="button" aria-label="Close">×</button><img alt="">';
document.body.append(zoom);
const shown = zoom.querySelector("img");
const cross = zoom.querySelector("button");
const still = matchMedia("(prefers-reduced-motion: reduce)");
let thumb; // the picture on the page that the pop-up grows out of
let closing = false;

// moves the centred picture back onto the one on the page
function toThumb() {
  const a = thumb.getBoundingClientRect(), b = shown.getBoundingClientRect();
  const x = a.x + a.width / 2 - b.x - b.width / 2, y = a.y + a.height / 2 - b.y - b.height / 2;
  return `translate(${x}px, ${y}px) scale(${Math.min(a.width / b.width, a.height / b.height)})`;
}

function stop() {
  zoom.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  closing = false;
}

function animate(opening) {
  stop(); // first, so toThumb() measures the picture at rest
  const timing = { duration: opening ? 380 : 240, easing: opening ? "cubic-bezier(.2,.9,.3,1.2)" : "ease-in", fill: opening ? "none" : "forwards" };
  // one keyframe each: the other end is whatever the stylesheet says
  const run = (element, away) => element.animate([{ ...away, offset: opening ? 0 : 1 }], timing);
  run(zoom, { backgroundColor: "transparent" });
  run(cross, { opacity: 0 });
  return run(shown, still.matches ? { opacity: 0 } : { transform: toThumb() }); // reduced motion: fade only
}

function dismiss() {
  if (closing) return;
  if (!shown.naturalWidth) return zoom.close(); // not loaded yet, nothing to animate
  const leaving = animate(false);
  closing = true;
  leaving.onfinish = () => { zoom.close(); stop(); };
}

document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href*=".webp"], a[href^="uploads/"]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return; // keep "open in new tab"
  event.preventDefault();
  stop();
  thumb = link.querySelector("img") ?? link;
  shown.removeAttribute("src"); // never show the previous picture while this one loads
  shown.src = link.href;
  shown.alt = thumb.alt ?? "";
  zoom.showModal();
  shown.style.visibility = "hidden"; // no full-size flash before the animation starts
  shown.decode()
    .then(() => { if (zoom.open) animate(true); })
    .catch(() => {}) // a picture that fails to load still shows its alt text
    .finally(() => { shown.style.visibility = ""; });
});
// anything but the picture itself closes it
zoom.addEventListener("click", (event) => { if (event.target !== shown) dismiss(); });
zoom.addEventListener("cancel", (event) => { event.preventDefault(); dismiss(); }); // Escape
