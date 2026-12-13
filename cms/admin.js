"use strict";
// Content is only ever put on the page through textContent and .value, never as HTML.

const MAX_BYTES = 2 * 1024 * 1024;
const field = (key, label, type = "line", more = {}) => ({ key, label, type, ...more });

const SECTIONS = [
  { key: "profile", label: "Profil", fields: [
    field("photo", "Foto profil", "image", { square: true, max: 640 }),
    field("role", "Subjudul (pisahkan dengan koma)"),
    field("bio", "Bio", "long"),
  ] },
  { key: "projects", label: "Projects", list: "proyek", fields: [
    field("title", "Judul"),
    field("image", "Gambar", "image"),
    field("alt", "Deskripsi gambar (untuk pembaca layar)"),
    field("tags", "Label", "tags", { choices: ["AI/ML", "Computer Vision", "5G", "Network Infrastructure"] }),
    field("text", "Keterangan", "long"),
    field("stack", "Stack"),
    field("walkthrough", "Halaman walkthrough (contoh: rain/, kosongkan kalau tidak ada)"),
    field("demo", "Tautan demo (https://)"),
    field("source", "Tautan source code (https://)"),
  ] },
  { key: "work", label: "Other work", list: "karya", fields: [
    field("title", "Judul"),
    field("image", "Gambar", "image", { sized: true }),
    field("alt", "Deskripsi gambar (untuk pembaca layar)"),
    field("text", "Keterangan", "long"),
    field("stack", "Stack"),
    field("walkthrough", "Halaman walkthrough (contoh: network/, kosongkan kalau tidak ada)"),
    field("link", "Tautan (https://)"),
    field("linkLabel", "Tulisan di tombol tautan"),
  ] },
  { key: "experience", label: "Experience and education", list: "pengalaman", fields: [
    field("when", "Waktu"),
    field("title", "Judul"),
    field("org", "Organisasi"),
    field("points", "Poin-poin (satu baris satu poin)", "points"),
    field("photos", "Foto (maksimal 4)", "list", { one: "foto", max: 4, fields: [
      field("image", "Foto", "image", { sized: true }),
      field("alt", "Deskripsi foto"),
    ] }),
  ] },
  { key: "certificates", label: "Certificates", list: "kelompok", titleKey: "group", fields: [
    field("group", "Nama kelompok"),
    field("items", "Sertifikat", "list", { one: "sertifikat", fields: [
      field("title", "Nama sertifikat"),
      field("url", "Tautan verifikasi (https://)"),
      field("date", "Tanggal"),
      field("badge", "Badge", "image", { max: 480, optional: true }),
    ] }),
  ] },
  { key: "research", label: "Open question", fields: [
    field("question", "Pertanyaan"),
    field("topic", "Topik", "long"),
  ] },
  { key: "skills", label: "Skills", list: "kelompok skill", titleKey: "group", fields: [
    field("group", "Nama kelompok"),
    field("items", "Isi", "long"),
  ] },
];

const form = document.getElementById("form");
const statusLine = document.getElementById("status");
const saveButton = document.getElementById("save");
const undoButton = document.getElementById("undo");
const opened = new WeakSet();
let content, rev, dirty = false, uploading = 0;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}

function say(text, error = false) {
  statusLine.textContent = text;
  statusLine.className = error ? "error" : "";
}

function touched() {
  dirty = true;
  saveButton.disabled = uploading > 0;
  say("Ada perubahan yang belum disimpan.");
}

function blank(fields) {
  const item = {};
  for (const f of fields) {
    item[f.key] = ["tags", "points", "list"].includes(f.type) ? [] : "";
    if (f.sized) item.width = item.height = 0;
  }
  return item;
}

function folding(key, title, ...children) {
  const details = el("details", { open: opened.has(key) }, el("summary", { textContent: title }),
    el("div", { className: "body" }, ...children));
  details.addEventListener("toggle", () => (details.open ? opened.add(key) : opened.delete(key)));
  return details;
}

function listEditor(items, spec) {
  const move = (from, to) => { items.splice(to, 0, ...items.splice(from, 1)); touched(); draw(); };
  const entries = items.map((item, i) => {
    const summaryText = () => item[spec.titleKey || "title"] || item.alt || `${spec.one} ${i + 1}`;
    const details = folding(item, summaryText(),
      ...spec.fields.map((f) => fieldEditor(item, f)),
      el("div", { className: "row" },
        el("button", { type: "button", textContent: "Naik", disabled: i === 0, onclick: () => move(i, i - 1) }),
        el("button", { type: "button", textContent: "Turun", disabled: i === items.length - 1, onclick: () => move(i, i + 1) }),
        el("button", { type: "button", className: "danger", textContent: `Hapus ${spec.one}`, onclick: () => {
          if (!confirm(`Hapus "${summaryText()}"?`)) return;
          items.splice(i, 1); touched(); draw();
        } })));
    details.addEventListener("input", () => { details.querySelector("summary").textContent = summaryText(); });
    return details;
  });
  const add = el("button", { type: "button", textContent: `+ Tambah ${spec.one}`, onclick: () => {
    const item = blank(spec.fields);
    items.push(item); opened.add(item); touched(); draw();
  } });
  return [...entries, items.length < (spec.max || 40) ? el("div", { className: "row" }, add) : null];
}

function fieldEditor(item, f) {
  if (f.type === "list") {
    return el("fieldset", {}, el("legend", { textContent: f.label }), ...listEditor(item[f.key], f).filter(Boolean));
  }
  if (f.type === "tags") {
    return el("fieldset", {}, el("legend", { textContent: f.label }), ...f.choices.map((choice) => {
      const box = el("input", { type: "checkbox", checked: item[f.key].includes(choice), onchange: () => {
        item[f.key] = f.choices.filter((c) => (c === choice ? box.checked : item[f.key].includes(c)));
        touched();
      } });
      return el("label", {}, box, choice);
    }));
  }
  if (f.type === "image") return imageEditor(item, f);
  const points = f.type === "points";
  const input = el(f.type === "line" ? "input" : "textarea", { value: points ? item[f.key].join("\n") : item[f.key] });
  if (f.type === "line") input.type = "text";
  else input.rows = points ? 5 : 4;
  input.addEventListener("input", () => {
    item[f.key] = points ? input.value.split("\n").filter((line) => line.trim()) : input.value;
    touched();
  });
  return el("label", {}, el("span", { textContent: f.label }), input);
}

function imageEditor(item, f) {
  const picker = el("input", { type: "file", accept: "image/*", hidden: true });
  picker.addEventListener("change", async () => {
    if (!picker.files[0]) return;
    uploading += 1;
    saveButton.disabled = true;
    say("Mengunggah gambar...");
    try {
      const { blob, width, height } = await shrink(picker.files[0], f);
      const { image } = await api("POST", "/admin/api/upload", blob);
      item[f.key] = image;
      if (f.sized) Object.assign(item, { width, height });
      uploading -= 1;
      touched();
      draw();
    } catch (error) {
      uploading -= 1;
      saveButton.disabled = !dirty || uploading > 0;
      say(error.message, true);
    }
  });
  return el("fieldset", {}, el("legend", { textContent: f.label }),
    el("div", { className: "row" },
      item[f.key] ? el("img", { src: "/" + item[f.key], alt: "" }) : null,
      el("button", { type: "button", textContent: item[f.key] ? "Ganti gambar" : "Pilih gambar", onclick: () => picker.click() }),
      f.optional && item[f.key] ? el("button", { type: "button", textContent: "Tanpa gambar", onclick: () => { item[f.key] = ""; touched(); draw(); } }) : null,
      picker));
}

// Redrawing the photo through a canvas shrinks it and drops its metadata (location included).
async function shrink(file, { square = false, max = 1600 }) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("File itu tidak bisa dibaca sebagai gambar.");
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const source = square
    ? [(bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side]
    : [0, 0, bitmap.width, bitmap.height];
  for (let limit = max; limit > 200; limit = Math.round(limit * 0.75)) {
    const scale = Math.min(1, limit / Math.max(source[2], source[3]));
    const width = Math.max(1, Math.round(source[2] * scale));
    const height = Math.max(1, Math.round(source[3] * scale));
    const canvas = el("canvas", { width, height });
    canvas.getContext("2d").drawImage(bitmap, ...source, 0, 0, width, height);
    const encode = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
    let blob = await encode("image/webp");
    // Safari cannot write WebP and hands back a PNG instead
    if (blob.type !== "image/webp") blob = await encode(file.type === "image/png" ? "image/png" : "image/jpeg");
    if (blob.size <= MAX_BYTES) return { blob, width, height };
  }
  throw new Error("Gambar terlalu besar.");
}

async function api(method, path, body) {
  let response;
  try {
    response = await fetch(path, { method, body });
  } catch {
    throw new Error("Tidak bisa menghubungi server. Perubahanmu masih ada di halaman ini.");
  }
  const text = await response.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* plain text error */ }
  if (!response.ok) throw new Error(readable(data.error || text || `Gagal (${response.status})`));
  return data;
}

// "isi > projects > 2 > title: wajib diisi" -> "Projects > 2 > Judul: wajib diisi"
function readable(message) {
  const match = message.match(/^isi > (.*?): (.*)$/);
  if (!match) return message;
  let fields = SECTIONS;
  const path = match[1].split(" > ").map((part) => {
    const found = fields.find((f) => f.key === part);
    if (!found) return part;
    fields = found.fields || [];
    return found.label;
  });
  return `${path.join(" > ")}: ${match[2]}`;
}

function draw() {
  const scroll = window.scrollY;
  form.replaceChildren(...SECTIONS.map((section) => folding(content[section.key], section.label,
    ...(section.list
      ? listEditor(content[section.key], { ...section, one: section.list }).filter(Boolean)
      : section.fields.map((f) => fieldEditor(content[section.key], f))))));
  window.scrollTo(0, scroll);
}

async function load(message) {
  const keep = content && SECTIONS.map((s) => opened.has(content[s.key]));
  const data = await api("GET", "/admin/api/content");
  content = data.content;
  rev = data.rev;
  if (keep) SECTIONS.forEach((s, i) => keep[i] && opened.add(content[s.key]));
  dirty = false;
  saveButton.disabled = true;
  undoButton.disabled = !data.canUndo;
  draw();
  say(message);
}

saveButton.addEventListener("click", async () => {
  saveButton.disabled = true;
  say("Menyimpan...");
  try {
    await api("PUT", "/admin/api/content", JSON.stringify({ content, rev }));
    await load("Tersimpan dan sudah tayang.");
  } catch (error) {
    saveButton.disabled = false;
    say(error.message, true);
  }
});

undoButton.addEventListener("click", async () => {
  const lost = dirty ? " Perubahan yang belum disimpan juga hilang." : "";
  if (!confirm(`Kembalikan web ke versi sebelum simpanan terakhir?${lost}`)) return;
  try {
    await api("POST", "/admin/api/undo");
    await load("Simpanan terakhir dibatalkan.");
  } catch (error) {
    say(error.message, true);
  }
});

window.addEventListener("beforeunload", (event) => { if (dirty) event.preventDefault(); });

load("Siap diedit.").catch((error) => say(error.message, true));
