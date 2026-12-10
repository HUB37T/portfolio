"use strict";
// Links to a picture open it in a pop-up. Without this script they open the image file as before.
const zoom = document.createElement("dialog");
zoom.className = "zoom";
zoom.innerHTML = '<button type="button" aria-label="Close">×</button><img alt="">';
document.body.append(zoom);
const shown = zoom.querySelector("img");

document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href*=".webp"]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return; // keep "open in new tab"
  event.preventDefault();
  shown.removeAttribute("src"); // never show the previous picture while this one loads
  shown.src = link.href;
  shown.alt = link.querySelector("img")?.alt ?? "";
  zoom.showModal();
});
// anything but the picture itself closes it; Escape is built into <dialog>
zoom.addEventListener("click", (event) => { if (event.target !== shown) zoom.close(); });
