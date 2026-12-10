"use strict";
// Renders one walkthrough; the page picks the project with <body data-project="...">.
{
  const p = PROJECTS.find((x) => x.id === document.body.dataset.project);
  const link = (cls, href, textContent) => el("a", { className: cls, href, textContent });
  document.getElementById("title").textContent = p.name;
  document.getElementById("lede").textContent = p.lede;
  document.getElementById("actions").append(
    ...(p.demo ? [link("btn fill", p.demo, "Try the live demo ↗")] : []), link("btn", p.repo, "Source code ↗"));
  document.getElementById("demoNote").textContent = p.demoNote;
  document.getElementById("stack").textContent = "Stack: " + p.stack;

  let at = 0;
  const prev = el("button", { className: "btn", type: "button", textContent: "← Back" });
  const next = el("button", { className: "btn fill", type: "button", textContent: "Next →" });
  const [ol, detail, select] = stepper(p.steps, (s, i) => {
    at = i;
    prev.disabled = i === 0;
    next.disabled = i === p.steps.length - 1;
    const out = [kicker(`STEP ${i + 1} OF ${p.steps.length} · ${s.name.toUpperCase()}`), el("p", { textContent: s.d })];
    if (s.img) {
      const src = `../img/${s.img}.webp`;
      out.push(el("figure", { className: "shot" },
        el("a", { href: src }, el("img", { src, alt: s.cap })), el("figcaption", { textContent: s.cap })));
    }
    return out;
  });
  prev.addEventListener("click", () => select(at - 1));
  next.addEventListener("click", () => select(at + 1));
  document.getElementById("walk").append(ol, detail, el("div", { className: "nav" }, prev, next));
}
