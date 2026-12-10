"use strict";
// Shared by the home page and the project walkthroughs.
// All step text comes from the READMEs of the three repositories; captions describe the owner's own screenshots.
const PROJECTS = [
  { id: "rain", fig: "FIG. 01", name: "MLOps Rain Prediction", repo: "https://github.com/HUB37T/MLOps-Rain-Prediction",
    cover: ["rain-dashboard", "Rain risk dashboard showing a 62.9% chance of rain in the next three hours"],
    lede: "An experimental system that estimates the chance of rain over the next three hours in the city of Malang. It is not an official weather warning.",
    stack: "Python · scikit-learn · MLflow · DVC · FastAPI · React · TypeScript · Vite · Docker Compose · GitHub Actions",
    demoNote: "The screenshots are from the running dashboard, whose interface is in Indonesian.",
    steps: [
      { name: "Open‑Meteo", sub: "hourly weather", d: "Hourly forecast data for Malang (latitude -7.9666, longitude 112.6326) from the Open-Meteo API: temperature, humidity, precipitation, rain, cloud cover, wind speed and direction, and sea-level pressure." },
      { name: "Ingestion", sub: "timestamped", d: "An ingestion script pulls the data, either run by hand or by an hourly systemd timer. Every fetch is saved under a timestamped file name, so earlier data is never overwritten when the script runs again." },
      { name: "Validation", sub: "+ quarantine", d: "A preprocessing script cleans and validates the raw data. Data that fails validation is set aside in a quarantine folder instead of reaching training." },
      { name: "Training", sub: "MLflow · DVC", d: "Experiments and model versions are tracked in the MLflow Model Registry. Datasets are versioned with DVC. A GitHub Actions workflow runs pytest, pulls the data, retrains, validates metrics, smoke-tests inference, and registers the candidate as Staging. It never changes Production." },
      { name: "FastAPI", sub: "predictions", d: "A FastAPI backend serves the predictions. Today it reads them from SQLite, written by an hourly pipeline on the host VM. The API does not yet load the model from the Registry itself: the hourly unit in the repository runs a local logistic regression artifact, rain-baseline-v1.",
        img: "rain-history", cap: "24-hour prediction history, one row per hourly run." },
      { name: "Dashboard", sub: "React · Vite", d: "A React, TypeScript and Vite dashboard shows the predictions. The whole stack runs through Docker Compose, with MLflow, backend and frontend started in a health-checked order.",
        img: "rain-dashboard", cap: "Snapshot from 8 December 2026: 62.9% against a 43.3% decision threshold. One reading, not an accuracy measure, from a model other than rain-baseline-v1." },
    ] },
  { id: "waste", slug: "wastenot", fig: "FIG. 02", name: "WasteNot AI", repo: "https://github.com/waste-not-app/waste-not-ai",
    cover: ["wastenot-detect", "A bottle held up to the camera, boxed and labelled by the detector"],
    lede: "The AI component of the WasteNot platform, in the waste-not-app organization. My contribution: 25 commits, mostly YOLO tuning experiments, dataset audits, and preparing the model bundle.",
    stack: "Python · FastAPI · YOLO11 (Ultralytics) · Gemini · Docker",
    demoNote: "The camera demo is local-only by design, so this page walks through screenshots of it.",
    steps: [
      { name: "Photo", sub: "object image", d: "Images up to 5 MiB, 12 megapixels and 4096 px per side. Orientation is corrected, EXIF is stripped, and images never touch the disk.",
        img: "wastenot-flow", cap: "The whole flow in the local browser demo: photo, confirmation, advice." },
      { name: "YOLO11", sub: "candidate objects", d: "A YOLO11 waste model with a COCO11s companion (88 labels, 640 px input) finds candidate objects on the CPU. Checkpoints are verified by SHA-256 at startup. Low scores and unknown classes fall back to manual selection.",
        img: "wastenot-detect", cap: "Two candidates: bottle (89%) and person (78%). Both still need a human check." },
      { name: "Confirmation", sub: "by the user", d: "Every candidate still needs the user's confirmation before the system recommends anything.",
        img: "wastenot-confirm", cap: "The user states the material, cleanliness and condition." },
      { name: "Guides + Gemini", sub: "evidence-checked", d: "Allowed methods come from published, unexpired guides. Gemini only sees object metadata and guide evidence, never photos or account data. Without a key, the worker falls back to the reviewed rules.",
        img: "wastenot-advice", cap: "In this run Gemini could not be reached, so the guide rules answered. The demo uses draft guides." },
      { name: "One method", sub: "reason + steps", d: "Exactly one of Reduce, Reuse, Recycle or Trash, with a reason, steps, cautions and sources. The text is rendered from validated evidence, not free-form LLM prose.",
        img: "wastenot-advice", cap: "Result: Recycle, marked provisional, with its source." },
    ] },
  { id: "traq", fig: "FIG. 03", name: "TRAQ / Vehicle Tracking", repo: "https://github.com/HUB37T/Vehicle-Tracking",
    cover: ["traq-congestion", "Traffic camera frame with boxed vehicles, a counting line and a congestion indication"],
    lede: "Counts cars, motorcycles, buses and trucks crossing a virtual line in fixed-camera footage, and shows a congestion indication. Built as the final project for a Digital Image Processing and Computer Vision course.",
    stack: "Python · YOLO · ByteTrack · Streamlit",
    demo: "https://pred-autoscaler.bccdev.id/vehicle-tracking/demo/",
    demoNote: "The live demo runs on a separate shared server. Its interface is in Indonesian. Pick one of the built-in sample clips (“Sumber video”); if you upload your own, keep it short, about 720p, and know that the server stores it. Faces and plates in these screenshots are blurred.",
    steps: [
      { name: "Video", sub: "fixed camera", d: "Footage from a fixed camera. Each frame can go through optional preprocessing first, for example CLAHE.",
        img: "traq-setup", cap: "Uploading a 15-second clip in the app." },
      { name: "YOLO", sub: "detection", d: "YOLO detects the vehicles. YOLO11n is the default for local use, and YOLO26n is available as an edge candidate.",
        img: "traq-results", cap: "Each box carries a class and a confidence score." },
      { name: "ByteTrack", sub: "track IDs", d: "ByteTrack links detections across frames, so each vehicle keeps one ID.",
        img: "traq-results", cap: "The number after the class is the track ID; the thin lines are the paths." },
      { name: "Counting line", sub: "A→B · B→A", d: "A crossing is recorded once when a vehicle's track crosses the virtual line under the counting rules. Counts are kept per vehicle type and per direction, A→B and B→A.",
        img: "traq-setup", cap: "Dragging points P1 and P2 places the line." },
      { name: "Congestion indicator", sub: "zone + motion", d: "Congestion is judged from how full a chosen zone is and from slow movement that persists for a set duration.",
        img: "traq-congestion", cap: "“INDIKASI MACET” (congestion indicated): 6 tracks, 60% of the zone." },
      { name: "Streamlit", sub: "interface", d: "The interface lets you set the line and zones, run a short test, and read the results: recap, per-lane counts, annotated video, traffic status, and downloads (video and CSV).",
        img: "traq-results", cap: "One run on the 15-second clip: 24 crossings (14 A→B, 10 B→A), 3 events flagged for review." },
    ] },
];
PROJECTS.forEach((p) => { p.url = (p.slug || p.id) + "/"; });

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const kicker = (txt) => el("p", { className: "kicker", textContent: txt });

// Theme toggle: follows the system until the visitor picks one; the choice is remembered.
{
  const root = document.documentElement, mq = matchMedia("(prefers-color-scheme: dark)"), btn = document.getElementById("themeBtn");
  const current = () => root.dataset.theme || (mq.matches ? "dark" : "light");
  const paint = () => { const next = current() === "dark" ? "light" : "dark"; btn.textContent = next === "dark" ? "Dark" : "Light"; btn.setAttribute("aria-label", `Switch to ${next} theme`); };
  btn.addEventListener("click", () => {
    const next = current() === "dark" ? "light" : "dark";
    root.dataset.theme = next; root.style.colorScheme = next;
    try { localStorage.setItem("theme", next); } catch (e) { /* storage blocked: the choice just lasts for this visit */ }
    paint();
  });
  mq.addEventListener("change", paint);
  paint();
}

function stepper(items, onShow) {
  const ol = el("ol", { className: "steps" });
  ol.style.setProperty("--n", items.length);
  const detail = el("div", { className: "detail" });
  detail.setAttribute("aria-live", "polite");
  const buttons = items.map((it, i) => {
    const b = el("button", { className: "step", type: "button" },
      el("span", { className: "num", textContent: String(i + 1).padStart(2, "0") }),
      el("span", { className: "dot" }),
      el("span", { className: "txt" }, el("span", { className: "name", textContent: it.name }), el("br"), el("span", { className: "small", textContent: it.sub })));
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => select(i));
    ol.append(el("li", { className: it.dashed ? "dashed" : "" }, b));
    return b;
  });
  function select(i) {
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    detail.replaceChildren(...onShow(items[i], i));
  }
  select(0);
  return [ol, detail, select];
}
