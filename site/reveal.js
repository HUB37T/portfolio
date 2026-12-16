// Page blocks fade up the first time they scroll into view. Without this script, or with reduced motion, they are just there.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !window.IntersectionObserver) return;
  const seen = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting).forEach(({ target }, i) => {
      seen.unobserve(target);
      target.style.animationDelay = `${Math.min(i, 6) * 90}ms`; // one after another when several arrive together
      target.classList.add("in");
      // Drop the classes afterwards: a lingering translate would trap fixed tooltips inside the block.
      target.addEventListener("animationend", function done(event) {
        if (event.target !== target) return;
        target.removeEventListener("animationend", done);
        target.classList.remove("reveal", "in");
        target.style.animationDelay = "";
      });
    });
  }, { rootMargin: "0px 0px -40px 0px" });
  document.querySelectorAll("main > section > h2, main > section > p, .intro > *, .steps > li, .clips > figure, .project, .more > article, .timeline > li, .certs h3, .certs li, .skills > div, .contact > li")
    .forEach((block) => { block.classList.add("reveal"); seen.observe(block); });
})();
