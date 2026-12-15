"use strict";
// Architecture walkthrough, ported from the kv-cache-transfer-flow reference page.
const STAGES = [{"id":"first","from":"ue","to":"source-engine","label":"Send first request","detail":"The first request reaches vLLM through gNB-2, its local UPF, and N6.","paths":[[[188,488],[258,488]],[[404,488],[503,488]],[[672,488],[938,488]]],"boxes":[[80,449,108,78],[258,449,146,78],[503,449,169,78],[938,449,220,78]],"variant":"default","traffic":"user","color":"#ff9ec0"},{"id":"store","from":"source-engine","to":"source-peer","label":"Store prefix KV","detail":"vLLM builds KV during prefill and stores reusable prefix chunks in the local LMCache peer.","paths":[[[1158,488],[1222,488]]],"boxes":[[938,449,220,78],[1222,449,234,97]],"variant":"default","traffic":"kv","color":"#a3e6c6"},{"id":"report","from":"source-peer","to":"coord","label":"Report cached keys","detail":"The source peer reports cache keys. The Coordinator records where the chunks are stored.","paths":[[[1456,475],[1512,475],[1512,356],[1057,356],[1057,308]]],"boxes":[[1222,449,234,97],[936,225,248,83]],"variant":"dashed","traffic":"metadata","color":"#cfbcff"},{"id":"first-response","from":"source-engine","to":"ue","label":"Return first response","detail":"gNB-2 returns the first inference response to the UE.","paths":[[[938,488],[672,488]],[[503,488],[404,488]],[[258,488],[188,488]]],"boxes":[[938,449,220,78],[503,449,169,78],[258,449,146,78],[80,449,108,78]],"variant":"return","traffic":"user","color":"#ff9ec0"},{"id":"followup","from":"ue","to":"target-engine","label":"Send follow-up with matching prefix","detail":"In this scenario the follow-up request reaches gNB-3 with the same token prefix and new input.","paths":[[[188,730],[258,730]],[[404,730],[503,730]],[[672,730],[938,730]]],"boxes":[[80,691,108,78],[258,691,146,78],[503,691,169,78],[938,691,220,78]],"variant":"default","traffic":"user","color":"#ff9ec0"},{"id":"check","from":"target-engine","to":"target-peer","label":"Check reusable prefix","detail":"vLLM checks whether its LMCache peer can reuse the matching prefix.","paths":[[[1158,750],[1222,750]]],"boxes":[[938,691,220,78],[1222,691,234,97]],"variant":"default","traffic":"kv","color":"#a3e6c6"},{"id":"lookup","from":"target-peer","to":"coord","label":"Look up prefix","detail":"On the remote-reuse path, the destination peer asks the Coordinator for the matching prefix.","paths":[[[1456,704],[1512,704],[1512,356],[1057,356],[1057,308]]],"boxes":[[1222,691,234,97],[936,225,248,83]],"variant":"dashed","traffic":"metadata","color":"#cfbcff"},{"id":"placement","from":"coord","to":"target-peer","label":"Return gNB-2 peer location","detail":"The Coordinator returns gNB-2 as the source peer. This message carries metadata.","paths":[[[1057,308],[1057,356],[1512,356],[1512,704],[1456,704]]],"boxes":[[936,225,248,83],[1222,691,234,97]],"variant":"dashed","traffic":"metadata","color":"#cfbcff"},{"id":"fetch","from":"target-peer","to":"source-peer","label":"Request matching KV chunks","detail":"The gNB-3 peer contacts the gNB-2 peer and requests the matching chunks.","paths":[[[1359,691],[1359,546]]],"boxes":[[1222,691,234,97],[1222,449,234,97]],"variant":"default","traffic":"kv","color":"#a3e6c6"},{"id":"transfer","from":"source-peer","to":"target-peer","label":"Transfer tensors via Mooncake P2P","detail":"Mooncake transfers the KV tensors directly from gNB-2 to gNB-3 over the Kubernetes/Calico pod network.","paths":[[[1339,546],[1339,691]]],"boxes":[[1222,449,234,97],[1222,691,234,97]],"variant":"emphasis","traffic":"kv","color":"#a3e6c6"},{"id":"load","from":"target-peer","to":"target-engine","label":"Load KV into GPU","detail":"The destination peer loads matching KV into the gNB-3 GPU. vLLM prefills any remaining input tokens.","paths":[[[1222,730],[1158,730]]],"boxes":[[1222,691,234,97],[938,691,220,78]],"variant":"default","traffic":"kv","color":"#a3e6c6"},{"id":"response","from":"target-engine","to":"ue","label":"Decode and return response","detail":"vLLM decodes the follow-up response and returns it to the UE.","paths":[[[938,730],[672,730]],[[503,730],[404,730]],[[258,730],[188,730]]],"boxes":[[938,691,220,78],[503,691,169,78],[258,691,146,78],[80,691,108,78]],"variant":"return","traffic":"user","color":"#ff9ec0"}];
const NOTES = {"source-ue":{"title":"UE at gNB-2","description":"The client submits an inference request. In this teaching scenario, the follow-up is served through gNB-3; a radio handover was not demonstrated.","calculations":[]},"target-ue":{"title":"UE at gNB-3","description":"The client submits an inference request. In this teaching scenario, the follow-up is served through gNB-3; a radio handover was not demonstrated.","calculations":[]},"source-gnb":{"title":"gNB-2","description":"The 5G access node connects the UE to its local UPF over N3. The KV lookup and transfer happen in the MEC applications.","calculations":[]},"target-gnb":{"title":"gNB-3","description":"The 5G access node connects the UE to its local UPF over N3. The KV lookup and transfer happen in the MEC applications.","calculations":[]},"source-upf":{"title":"Local UPF at gNB-2","description":"The PDU session anchor forwards user traffic between N3 and the MEC data network over N6. The two sites use separate anchors.","calculations":[]},"target-upf":{"title":"Local UPF at gNB-3","description":"The PDU session anchor forwards user traffic between N3 and the MEC data network over N6. The two sites use separate anchors.","calculations":[]},"source-engine":{"title":"vLLM at gNB-2","description":"Runs inference. Prefill builds KV for incoming tokens, and decode uses those tensors to generate the response.","calculations":[{"formula":"Prefill time (s) ≈ (input tokens − reused prefix tokens) ÷ prefill rate (tokens/s)","units":"Use a prefill rate measured on the destination GPU for a comparable workload. A full recompute reuses zero tokens.","example":"2,048 input tokens − 1,024 reused = 1,024 tokens to process. At 4,000 tokens/s, estimated prefill is 256 ms."}]},"target-engine":{"title":"vLLM at gNB-3","description":"Runs inference. Prefill builds KV for incoming tokens, and decode uses those tensors to generate the response.","calculations":[{"formula":"Prefill time (s) ≈ (input tokens − reused prefix tokens) ÷ prefill rate (tokens/s)","units":"Use a prefill rate measured on the destination GPU for a comparable workload. A full recompute reuses zero tokens.","example":"2,048 input tokens − 1,024 reused = 1,024 tokens to process. At 4,000 tokens/s, estimated prefill is 256 ms."}]},"source-peer":{"title":"LMCache peer at gNB-2","description":"Stores reusable prefix KV chunks in L1 and can exchange matching chunks with another peer.","calculations":[{"formula":"KV bytes = 2 × L × N × Hₖᵥ × dₕ × b","units":"L = layers, N = cached tokens, Hₖᵥ = KV heads, dₕ = head dimension, b = bytes per element. The factor 2 counts keys and values.","example":"Testbed example: 36 layers × 8 KV heads × 128 dimensions × 2 bytes × 2 = 144 KiB/token. A 1,024-token prefix is 144 MiB of KV tensors."}]},"target-peer":{"title":"LMCache peer at gNB-3","description":"Stores reusable prefix KV chunks in L1 and can exchange matching chunks with another peer.","calculations":[{"formula":"KV bytes = 2 × L × N × Hₖᵥ × dₕ × b","units":"L = layers, N = cached tokens, Hₖᵥ = KV heads, dₕ = head dimension, b = bytes per element. The factor 2 counts keys and values.","example":"Testbed example: 36 layers × 8 KV heads × 128 dimensions × 2 bytes × 2 = 144 KiB/token. A 1,024-token prefix is 144 MiB of KV tensors."}]},"coord":{"title":"LMCache Coordinator","description":"Keeps the directory of reported cache keys and their peer locations. Prefix lookups use the matching token prefix and cache identity; the peers carry the tensors.","calculations":[]},"core":{"title":"core-5g replica","description":"An additional vLLM and LMCache deployment on the core-5g Kubernetes node. Its peer can participate in the Mooncake mesh.","calculations":[]},"amf":{"title":"Access and Mobility Management Function (AMF)","description":"Handles UE registration and mobility-related signaling, using N1 for NAS and N2 to communicate with the gNB.","calculations":[]},"smf":{"title":"Session Management Function (SMF)","description":"Manages PDU sessions and configures the UPF over N4.","calculations":[]},"5g-domain":{"title":"5G access and core","description":"The RAN and 5G core establish the UE session and forward its application traffic toward the MEC.","calculations":[]},"control-plane":{"title":"Central 5G control plane","description":"AMF and SMF manage signaling. User traffic flows through the gNB and UPF.","calculations":[]},"dn-mec":{"title":"Data Network / MEC","description":"Hosts inference and the KV cache system. The UE reaches the application via its UPF and N6; the peer transfer uses the pod network.","calculations":[]},"n1":{"title":"N1","description":"Logical UE-to-AMF interface for NAS signaling.","calculations":[]},"n2":{"title":"N2","description":"Carries control-plane signaling between the gNB and AMF.","calculations":[]},"n3":{"title":"N3","description":"Carries GTP-U user traffic between the gNB and the UPF.","calculations":[]},"n4":{"title":"N4","description":"Carries PFCP control signaling between SMF and UPF.","calculations":[]},"n6":{"title":"N6","description":"Connects the UPF to the data network that hosts the MEC application.","calculations":[]},"n9":{"title":"N9","description":"A 5G reference interface between UPFs. The KV transfer depicted in this testbed uses Kubernetes/Calico pod networking.","calculations":[]},"metadata":{"title":"Cache metadata","description":"Cache events and lookup responses carry cache keys and the associated peer location. A reported key says where the matching KV can be requested.","calculations":[]},"mooncake":{"title":"Mooncake P2P","description":"Transfers matching KV tensors directly between LMCache peers on the Kubernetes/Calico pod network.","calculations":[{"formula":"Transfer time (s) ≈ payload bytes × 8 ÷ effective link rate (bit/s)","units":"Use decimal units for the link rate and 2²⁰ bytes per MiB. The estimate excludes lookup, setup, and GPU loading.","example":"144 MiB at an effective 1 Gbit/s is approximately 1.21 s for the payload."}]},"store-kv":{"title":"Store prefix KV","description":"The source vLLM connector writes reusable prefill chunks to its local LMCache peer.","calculations":[{"formula":"KV bytes = 2 × L × N × Hₖᵥ × dₕ × b","units":"L = layers, N = cached tokens, Hₖᵥ = KV heads, dₕ = head dimension, b = bytes per element. The factor 2 counts keys and values.","example":"Testbed example: 36 layers × 8 KV heads × 128 dimensions × 2 bytes × 2 = 144 KiB/token. A 1,024-token prefix is 144 MiB of KV tensors."}]},"load-kv":{"title":"Load KV into GPU","description":"The destination vLLM loads the reusable KV prefix, then computes any remaining input tokens.","calculations":[{"formula":"GPU load time (s) ≈ KV bytes ÷ effective memory-copy rate (bytes/s)","units":"Use measured host-to-GPU throughput and account for synchronization or staging separately. This rate differs from the inter-site link rate."},{"formula":"Prefill time (s) ≈ (input tokens − reused prefix tokens) ÷ prefill rate (tokens/s)","units":"Use a prefill rate measured on the destination GPU for a comparable workload. A full recompute reuses zero tokens.","example":"2,048 input tokens − 1,024 reused = 1,024 tokens to process. At 4,000 tokens/s, estimated prefill is 256 ms."}]}};

const PARTICIPANTS = {"ue":{"title":"UE / client","description":"Sends the initial request and a follow-up with a matching token prefix in the same session.","calculations":[]},"source-engine":{"title":"vLLM at gNB-2","description":"Runs inference. Prefill builds KV for incoming tokens, and decode uses those tensors to generate the response.","calculations":[{"formula":"Prefill time (s) ≈ (input tokens − reused prefix tokens) ÷ prefill rate (tokens/s)","units":"Use a prefill rate measured on the destination GPU for a comparable workload. A full recompute reuses zero tokens.","example":"2,048 input tokens − 1,024 reused = 1,024 tokens to process. At 4,000 tokens/s, estimated prefill is 256 ms."}]},"target-engine":{"title":"vLLM at gNB-3","description":"Runs inference. Prefill builds KV for incoming tokens, and decode uses those tensors to generate the response.","calculations":[{"formula":"Prefill time (s) ≈ (input tokens − reused prefix tokens) ÷ prefill rate (tokens/s)","units":"Use a prefill rate measured on the destination GPU for a comparable workload. A full recompute reuses zero tokens.","example":"2,048 input tokens − 1,024 reused = 1,024 tokens to process. At 4,000 tokens/s, estimated prefill is 256 ms."}]},"source-peer":{"title":"LMCache peer at gNB-2","description":"Stores reusable prefix KV chunks in L1 and can exchange matching chunks with another peer.","calculations":[{"formula":"KV bytes = 2 × L × N × Hₖᵥ × dₕ × b","units":"L = layers, N = cached tokens, Hₖᵥ = KV heads, dₕ = head dimension, b = bytes per element. The factor 2 counts keys and values.","example":"Testbed example: 36 layers × 8 KV heads × 128 dimensions × 2 bytes × 2 = 144 KiB/token. A 1,024-token prefix is 144 MiB of KV tensors."}]},"target-peer":{"title":"LMCache peer at gNB-3","description":"Stores reusable prefix KV chunks in L1 and can exchange matching chunks with another peer.","calculations":[{"formula":"KV bytes = 2 × L × N × Hₖᵥ × dₕ × b","units":"L = layers, N = cached tokens, Hₖᵥ = KV heads, dₕ = head dimension, b = bytes per element. The factor 2 counts keys and values.","example":"Testbed example: 36 layers × 8 KV heads × 128 dimensions × 2 bytes × 2 = 144 KiB/token. A 1,024-token prefix is 144 MiB of KV tensors."}]},"coord":{"title":"LMCache Coordinator","description":"Keeps the directory of reported cache keys and their peer locations. Prefix lookups use the matching token prefix and cache identity; the peers carry the tensors.","calculations":[]}};
const MESSAGES = {"first":{"title":"Send first request","description":"The first request reaches vLLM through gNB-2, its local UPF, and N6.","calculations":[]},"store":{"title":"Store prefix KV","description":"vLLM builds KV during prefill and stores reusable prefix chunks in the local LMCache peer.","calculations":[{"formula":"KV bytes = 2 × L × N × Hₖᵥ × dₕ × b","units":"L = layers, N = cached tokens, Hₖᵥ = KV heads, dₕ = head dimension, b = bytes per element. The factor 2 counts keys and values.","example":"Testbed example: 36 layers × 8 KV heads × 128 dimensions × 2 bytes × 2 = 144 KiB/token. A 1,024-token prefix is 144 MiB of KV tensors."}]},"report":{"title":"Report cached keys","description":"The source peer reports cache keys. The Coordinator records where the chunks are stored.","calculations":[]},"first-response":{"title":"Return first response","description":"gNB-2 returns the first inference response to the UE.","calculations":[]},"followup":{"title":"Send follow-up with matching prefix","description":"In this scenario the follow-up request reaches gNB-3 with the same token prefix and new input.","calculations":[]},"check":{"title":"Check reusable prefix","description":"vLLM checks whether its LMCache peer can reuse the matching prefix.","calculations":[]},"lookup":{"title":"Look up prefix","description":"On the remote-reuse path, the destination peer asks the Coordinator for the matching prefix.","calculations":[]},"placement":{"title":"Return gNB-2 peer location","description":"The Coordinator returns gNB-2 as the source peer. This message carries metadata.","calculations":[]},"fetch":{"title":"Request matching KV chunks","description":"The gNB-3 peer contacts the gNB-2 peer and requests the matching chunks.","calculations":[]},"transfer":{"title":"Transfer tensors via Mooncake P2P","description":"Mooncake transfers the KV tensors directly from gNB-2 to gNB-3 over the Kubernetes/Calico pod network.","calculations":[{"formula":"Transfer time (s) ≈ payload bytes × 8 ÷ effective link rate (bit/s)","units":"Use decimal units for the link rate and 2²⁰ bytes per MiB. The estimate excludes lookup, setup, and GPU loading.","example":"144 MiB at an effective 1 Gbit/s is approximately 1.21 s for the payload."}]},"load":{"title":"Load KV into GPU","description":"The destination peer loads matching KV into the gNB-3 GPU. vLLM prefills any remaining input tokens.","calculations":[{"formula":"GPU load time (s) ≈ KV bytes ÷ effective memory-copy rate (bytes/s)","units":"Use measured host-to-GPU throughput and account for synchronization or staging separately. This rate differs from the inter-site link rate."}]},"response":{"title":"Decode and return response","description":"vLLM decodes the follow-up response and returns it to the UE.","calculations":[{"formula":"Prefill time (s) ≈ (input tokens − reused prefix tokens) ÷ prefill rate (tokens/s)","units":"Use a prefill rate measured on the destination GPU for a comparable workload. A full recompute reuses zero tokens.","example":"2,048 input tokens − 1,024 reused = 1,024 tokens to process. At 4,000 tokens/s, estimated prefill is 256 ms."},{"formula":"Estimated context-ready time ≈ queue + lookup + setup + transfer + load + remaining prefill","units":"This sum assumes sequential stages. If work overlaps, use the critical path. Client TTFT is measured from request send to receipt of the first output token."}]}};

if (typeof module !== "undefined") module.exports = { STAGES, NOTES, PARTICIPANTS, MESSAGES };

if (typeof document !== "undefined") (() => {
  const root = document.querySelector(".arch");
  const $ = (selector) => root.querySelector(selector);
  const layer = $(".highlights"), packet = $(".packet"), tip = $(".arch-tip"), select = $("select");
  const play = $("[data-play]"), previous = $("[data-previous]"), next = $("[data-next]");
  const viewer = $("iframe"), panel = $(".arch-panel");
  let sequence, sequencePacket, sequencePath;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const DURATION = 1950, TRAVEL = 1500;
  let index = 0, elapsed = 0, last, frame, playing = false, done = false, paths = [], total = 0, anchor;

  function shape(name, attributes, doc = document) {
    const item = doc.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
    return item;
  }
  function controls() {
    play.textContent = playing ? "Pause" : done ? "Replay" : elapsed ? "Resume" : "Play";
    previous.disabled = index === 0;
    next.disabled = index === STAGES.length - 1;
    select.value = String(index);
  }
  // keep the highlighted message visible while the reader is on the sequence view
  function follow() {
    if (!sequencePath) return;
    const message = sequencePath.getBoundingClientRect();
    const box = sequence.parentElement;
    if (box.scrollWidth > box.clientWidth) {
      const bounds = box.getBoundingClientRect();
      if (message.left < bounds.left || message.right > bounds.right) box.scrollLeft += (message.left + message.right - bounds.left - bounds.right) / 2;
    }
    const view = viewer.getBoundingClientRect(), floor = panel.getBoundingClientRect().bottom;
    if (view.top > innerHeight / 2 || view.bottom < floor) return; // reader is above or below it
    const y = view.top + message.top;
    if (y < floor + 30 || y > innerHeight - 40) scrollBy(0, y - Math.max(innerHeight * 0.6, floor + 50));
  }
  function paintSequence() {
    if (!sequence) return;
    const stage = STAGES[index];
    sequence.style.setProperty("--sequence-active", stage.color);
    for (const item of sequence.querySelectorAll("[data-sequence-active],[data-sequence-party]")) {
      item.removeAttribute("data-sequence-active");
      item.removeAttribute("data-sequence-party");
    }
    const arrow = sequence.querySelector('[data-edge-id="' + stage.id + '"]');
    arrow?.setAttribute("data-sequence-active", "");
    for (const name of [stage.from, stage.to]) sequence.querySelector('[data-node-id="' + name + '"]')?.setAttribute("data-sequence-party", "");
    sequencePath = arrow?.querySelector("path");
    sequencePacket.setAttribute("visibility", "hidden");
    follow();
  }
  function hidePackets() {
    packet.setAttribute("visibility", "hidden");
    sequencePacket?.setAttribute("visibility", "hidden");
  }
  function movePacket(dot, path, at) {
    const point = path.getPointAtLength(at);
    dot.setAttribute("cx", point.x);
    dot.setAttribute("cy", point.y);
    dot.setAttribute("visibility", "visible");
  }
  function paint() {
    const stage = STAGES[index];
    root.style.setProperty("--active", stage.color);
    layer.replaceChildren();
    const lines = stage.paths.map((points) => points.map(([x, y], i) => (i ? "L" : "M") + x + " " + y).join(" "));
    for (const d of lines) layer.append(shape("path", { d, class: "clearance" }));
    paths = lines.map((d) => {
      const path = shape("path", { d, class: "active-line" });
      if (stage.variant === "dashed") path.setAttribute("stroke-dasharray", "5 4");
      if (stage.variant === "emphasis") path.style.strokeWidth = "5";
      layer.append(path);
      return { path, length: path.getTotalLength() };
    });
    layer.append(...stage.boxes.map(([x, y, width, height]) => shape("rect", { x, y, width, height, rx: 6, class: "node-outline" })));
    total = paths.reduce((sum, p) => sum + p.length, 0);
    hidePackets();
    $("[data-title]").textContent = "Step " + (index + 1) + " of " + STAGES.length + ": " + stage.label;
    $("[data-detail]").textContent = stage.detail;
    paintSequence();
    controls();
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(frame);
    last = undefined;
    controls();
  }
  function tick(now) {
    if (last !== undefined) elapsed += Math.min(now - last, 50);
    last = now;
    if (elapsed >= DURATION) {
      if (index === STAGES.length - 1) {
        done = true;
        hidePackets();
        pause();
        return;
      }
      index++;
      elapsed = 0;
      paint();
    }
    if (!reduced.matches) {
      const progress = Math.min(elapsed / TRAVEL, 1);
      let at = total * progress;
      for (const { path, length } of paths) {
        if (at <= length) {
          movePacket(packet, path, at);
          break;
        }
        at -= length;
      }
      if (sequencePath) movePacket(sequencePacket, sequencePath, sequencePath.getTotalLength() * progress);
    }
    frame = requestAnimationFrame(tick);
  }
  function jump(to) {
    pause();
    index = to;
    elapsed = 0;
    done = false;
    paint();
  }

  STAGES.forEach((stage, i) => select.add(new Option((i + 1) + ". " + stage.label, i)));
  play.addEventListener("click", () => {
    if (playing) return pause();
    if (done) jump(0);
    playing = true;
    frame = requestAnimationFrame(tick);
    controls();
  });
  previous.addEventListener("click", () => jump(index - 1));
  next.addEventListener("click", () => jump(index + 1));
  select.addEventListener("change", () => jump(Number(select.value)));

  // component notes
  function hide() {
    tip.hidden = true;
    anchor = undefined;
  }
  function line(text, className) {
    const p = document.createElement("p");
    p.textContent = text;
    if (className) p.className = className;
    return p;
  }
  function show(element, note, host) {
    if (anchor === element) return;
    anchor = element;
    tip.querySelector("strong").textContent = note.title;
    tip.querySelector("p").textContent = note.description;
    tip.querySelector("div").replaceChildren(...note.calculations.map(({ formula, units, example }) => {
      const group = document.createElement("div");
      group.append(line(formula, "formula"), line(units));
      if (example) group.append(line(example));
      return group;
    }));
    tip.hidden = false;
    const box = element.getBoundingClientRect(), offset = host?.getBoundingClientRect();
    const left = box.left + (offset?.left ?? 0), top = box.top + (offset?.top ?? 0);
    const below = top + box.height + 10;
    const ideal = below + tip.offsetHeight <= innerHeight - 10 ? below : top - tip.offsetHeight - 10;
    tip.style.left = Math.max(10, Math.min(left, document.documentElement.clientWidth - tip.offsetWidth - 10)) + "px";
    tip.style.top = Math.max(10, Math.min(ideal, innerHeight - tip.offsetHeight - 10)) + "px";
  }
  function bind(element, note, host) {
    element.addEventListener("pointerenter", () => show(element, note, host));
    element.addEventListener("pointerdown", () => show(element, note, host));
    element.addEventListener("focus", () => show(element, note, host));
    element.addEventListener("blur", hide);
    element.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "touch" && element.ownerDocument.activeElement !== element) hide();
    });
    element.addEventListener("keydown", (event) => { if (event.key === "Escape") hide(); });
  }
  for (const element of root.querySelectorAll("[data-architecture-note]")) bind(element, NOTES[element.dataset.architectureNote]);

  viewer.addEventListener("load", () => {
    const doc = viewer.contentDocument;
    sequence = doc?.querySelector("svg[data-sequence-column-fit]");
    if (!sequence) return;
    const legend = sequence.querySelector("[data-legend]"), bounds = legend.getBBox();
    legend.style.setProperty("--legend-center", bounds.x + bounds.width / 2 + "px");
    for (const stage of STAGES) sequence.querySelector('[data-edge-id="' + stage.id + '"]')?.setAttribute("data-sequence-traffic", stage.traffic);
    const motion = doc.getElementById("btn-motion");
    if (motion?.getAttribute("aria-pressed") === "true") motion.click();
    const marker = shape("marker", { id: "sequence-arrow", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: "userSpaceOnUse", orient: "auto" }, doc);
    marker.append(shape("path", { d: "M0 0L10 5L0 10Z", fill: "var(--sequence-active)" }, doc));
    sequence.querySelector("defs").append(marker);
    sequencePacket = shape("circle", { r: 4.6, fill: "var(--sequence-active)", stroke: "#fff", "stroke-width": 1.25, visibility: "hidden", "aria-hidden": "true", "pointer-events": "none" }, doc);
    sequence.append(sequencePacket);
    for (const element of doc.querySelectorAll("[data-node-id],[data-edge-id]")) {
      const note = element.dataset.nodeId ? PARTICIPANTS[element.dataset.nodeId] : MESSAGES[element.dataset.edgeId];
      if (!note) continue;
      element.setAttribute("data-kv-info", "");
      if (!element.hasAttribute("tabindex")) element.setAttribute("tabindex", "0");
      if (!element.hasAttribute("aria-label")) element.setAttribute("aria-label", note.title);
      bind(element, note, viewer);
    }
    doc.addEventListener("pointerdown", (event) => { if (!event.target.closest("[data-kv-info]")) hide(); });
    doc.addEventListener("scroll", hide, true); // the window listener cannot see scrolls inside the frame
    const content = doc.querySelector(".container");
    new ResizeObserver(() => {
      const height = Math.ceil(content.getBoundingClientRect().height);
      if (height > 0 && viewer.offsetHeight !== height) viewer.style.height = height + "px";
    }).observe(content);
    paintSequence();
  });
  viewer.src = "sequence.html?v=2";
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") hide(); });
  document.addEventListener("pointerdown", (event) => { if (!event.target.closest("[data-architecture-note]")) hide(); });
  addEventListener("scroll", hide, true);
  addEventListener("resize", hide);
  paint();
})();
