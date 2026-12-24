"use strict";
// Everything shown here goes in as text, never as HTML: the checked files are not trusted.
const $ = (id) => document.getElementById(id);
const FILES = 5000, ONE = 64 << 20, ALL = 90 << 20, PATIENCE = 60000;
const HUE = { hidden: "words", speaks: "words", encoded: "mixed", contacts: "mixed", runs: "metal", secrets: "metal", files: "metal" };

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.filter((k) => k != null));
  return e;
}
function svg(tag, attrs, ...kids) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}
const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + "s"}`;

// ---- Running the check

let wasm, job = null;
function check(files, label) {
  wasm ||= Uint8Array.from(atob(CHECK_WASM), (c) => c.charCodeAt(0));
  if (job) job.stop();
  const url = URL.createObjectURL(new Blob([CHECK_WORKER], { type: "text/javascript" }));
  const worker = new Worker(url);
  const stop = () => { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(url); if (job === mine) job = null; };
  const mine = { stop };
  const timer = setTimeout(() => { stop(); failed(label, "The check took more than a minute and was stopped. Nothing is known about these files. Try fewer files at once."); }, PATIENCE);
  job = mine;
  $("tag").textContent = label;
  $("status").textContent = "Scanning";
  worker.onmessage = ({ data }) => {
    stop();
    if (data.error) failed(label, "The check broke off on these files, so nothing is known about them. That can happen with damaged files, and also with files made to break a scanner.");
    else show(data.report, label, files.length === 0);
  };
  worker.onerror = () => { stop(); failed(label, "The scanner could not start in this browser. The files were not checked."); };
  worker.postMessage({ wasm, files }, files.map((f) => f.data).filter(Boolean));
}

function failed(label, why) {
  $("scan").replaceChildren(...bag());
  $("status").textContent = "Not checked";
  $("blind").replaceChildren();
  $("result").replaceChildren(el("div", { class: "sum" }, el("h2", {}, "Not checked"), el("p", { class: "part" }, `${label}: ${why}`)));
  $("result").focus();
}

// ---- Taking files in

function label(list) {
  if (list.length === 1) return list[0].name.split("/").pop();
  const top = new Set(list.map((f) => f.name.split("/")[0]));
  return top.size === 1 ? [...top][0] : many(list.length, "file");
}

/** `list` holds { name, file } or { name, state }. */
async function take(list) {
  if (!list.length) return;
  const name = label(list);
  $("tag").textContent = name;
  $("status").textContent = "Reading the files";
  let left = ALL;
  const out = [];
  for (const f of list.slice(0, FILES)) {
    if (f.state) { out.push(f); continue; }
    if (f.file.size > ONE || f.file.size > left) { out.push({ name: f.name, state: 1 }); continue; }
    left -= f.file.size;
    try { out.push({ name: f.name, state: 0, data: await f.file.arrayBuffer() }); }
    catch { out.push({ name: f.name, state: 2 }); }
  }
  // What goes over the limit is counted and named as not read.
  const over = list.slice(FILES);
  if (over.length) out.push({ name: over[0].name, state: 3, times: over.reduce((n, f) => n + (f.times || 1), 0) });
  check(out, name);
}

const isHistory = (path) => /\.git\/(index|objects\/([0-9a-f]{2}\/[0-9a-f]{38}|pack\/pack-[^/]+\.(pack|idx|rev|mtimes)|info\/packs))$/.test(path);
/** Files past the limit are only counted: the last item of `out` stands for them. */
async function walk(entry, out, depth) {
  const name = entry.fullPath.replace(/^\//, "");
  if (out.length > FILES && !entry.isDirectory) { out[FILES].times = (out[FILES].times || 1) + 1; return; }
  if (depth > 40) { out.push({ name, state: 2 }); return; }
  if (entry.isFile) {
    if (isHistory(name)) { out.push({ name, state: 4 }); return; }
    try { out.push({ name, file: await new Promise((ok, no) => entry.file(ok, no)) }); } catch { out.push({ name, state: 2 }); }
    return;
  }
  const reader = entry.createReader();
  try {
    for (;;) {
      const some = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!some.length) break;
      for (const e of some) await walk(e, out, depth + 1);
    }
  } catch { out.push({ name, state: 2 }); }
}

let over = 0;
const carries = (e) => [...(e.dataTransfer?.types || [])].some((t) => t === "Files" || t === "text/plain");
addEventListener("dragenter", (e) => { if (carries(e)) { over++; $("drop").hidden = false; } });
addEventListener("dragleave", () => { over = Math.max(0, over - 1); if (!over) $("drop").hidden = true; });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", async (e) => {
  e.preventDefault();
  over = 0;
  $("drop").hidden = true;
  const items = [...e.dataTransfer.items];
  const entries = items.filter((i) => i.kind === "file").map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const plain = [...e.dataTransfer.files];
  const text = e.dataTransfer.getData("text/plain");
  if (entries.length) {
    if (job) job.stop();
    $("tag").textContent = entries.length === 1 ? entries[0].name : many(entries.length, "item");
    $("status").textContent = "Reading the files";
    $("scan").replaceChildren(...bag());
    $("result").replaceChildren();
    $("blind").replaceChildren();
    const out = [];
    for (const x of entries) await walk(x, out, 0);
    take(out);
  } else if (plain.length) take(plain.map((file) => ({ name: file.name, file })));
  else if (text) check([{ name: "Dropped text", state: 0, data: new TextEncoder().encode(text).buffer }], "Dropped text");
});

$("pick").onclick = () => $("files").click();
$("pick-folder").onclick = () => $("folder").click();
for (const id of ["files", "folder"]) {
  $(id).onchange = (e) => {
    const list = [...e.target.files].map((file) => {
      const name = file.webkitRelativePath || file.name;
      return isHistory(name) ? { name, state: 4 } : { name, file };
    });
    e.target.value = "";
    take(list);
  };
}
$("paste").onclick = () => {
  const open = $("paste-box").hidden;
  $("paste-box").hidden = !open;
  $("paste").setAttribute("aria-expanded", open);
  if (open) $("text").focus();
};
$("paste-box").onsubmit = (e) => {
  e.preventDefault();
  const text = $("text").value;
  if (!text.trim()) { $("text").focus(); return; }
  check([{ name: "Pasted text", state: 0, data: new TextEncoder().encode(text).buffer }], "Pasted text");
};

// ---- The picture

function bag() {
  return [
    svg("path", { class: "strap", d: "M400 58V40a22 22 0 0 1 22-22h156a22 22 0 0 1 22 22v18" }),
    svg("rect", { class: "bag", x: 60, y: 56, width: 880, height: 300, rx: 46 }),
    svg("path", { class: "zip", d: "M92 92H908" }),
  ];
}

/** Each file is a sheet; its marks sit where the findings are, from first line to last. */
function draw(r) {
  const per = r.files.map(() => ({ first: 0, all: 0, marks: [] }));
  for (const f of r.findings) {
    const rule = r.rules[f.rule], p = per[f.file];
    p.all++;
    if (f.look_first) p.first++;
    p.marks.push({ hue: HUE[rule.group], first: f.look_first, at: f.line / Math.max(1, r.files[f.file].lines) });
  }
  const order = r.files.map((_, i) => i).sort((a, b) => per[b].first - per[a].first || per[b].all - per[a].all || a - b).slice(0, 48);
  const n = order.length;
  const load = svg("g", { class: "load" });
  const cols = Math.min(n, Math.max(4, Math.ceil(Math.sqrt(n * 3.4)))), rowsN = Math.ceil(n / cols);
  const w = Math.min(200, 800 / cols * 1.32), h = Math.min(232, 238 / rowsN * 1.3);
  order.forEach((i, k) => {
    const f = r.files[i], p = per[i];
    let seed = 7;
    for (const c of f.name) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
    const inRow = Math.min(cols, n - Math.floor(k / cols) * cols);
    const cx = 500 + ((k % cols) - (inRow - 1) / 2) * (800 / Math.max(cols, 4)) + (seed % 17 - 8);
    const cy = 224 + (Math.floor(k / cols) - (rowsN - 1) / 2) * (238 / rowsN) + (seed % 13 - 6);
    const tall = h * Math.min(1, .55 + Math.log10(1 + f.lines) * .17);
    const x = -w / 2, y = -tall / 2;
    const lead = f.problem && f.lines === 0;
    const script = !/\.(md|mdc|mdx|txt|markdown)$/i.test(f.name) && f.name.includes(".");
    const g = svg("g", {
      class: `sheet${script ? " script" : ""}`, tabindex: k < 24 ? 0 : -1, role: "button",
      transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${(seed >> 5) % 13 - 6})`,
      "aria-label": `${f.name}: ${lead ? "not read" : `${p.first} to look at first, ${p.all} listed in all`}`,
    }, svg("title", {}, f.name), svg("rect", { class: `page${lead ? " lead" : ""}`, x, y, width: w, height: tall, rx: 6 }));
    if (!lead) {
      const gap = Math.max(7, tall / 22);
      for (let t = y + gap * 1.4, j = 0; t < -y - gap * .6; t += gap, j++) {
        const len = .45 + ((seed >> (j % 24)) & 7) / 7 * .4;
        g.append(svg("line", { class: "text", x1: x + w * .08, x2: x + w * (.08 + len), y1: t, y2: t }));
      }
      for (const m of p.marks.sort((a, b) => a.first - b.first).slice(-60)) {
        const t = y + tall * (.05 + .88 * Math.min(1, m.at));
        g.append(svg("rect", { class: `mark ${m.hue}${m.first ? "" : " faint"}`, x: x + w * .06, y: t - (m.first ? 4 : 1.5), width: w * (m.first ? .88 : .5), height: m.first ? 8 : 3 }));
      }
    }
    const go = () => { only(i); };
    g.addEventListener("click", go);
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    load.append(g);
  });
  $("scan").replaceChildren(...bag(), load);
}

// ---- The list

let now = null;
function show(r, name, sample) {
  now = { r, name, sample, file: null };
  draw(r);
  const gap = r.complete ? "" : ", not everything was read";
  $("status").textContent = r.read_any ? `${many(r.files.length, "file")}, ${many(r.look_first, "place")} to look at first${gap}` : `${many(r.files.length, "file")}, not checked`;
  list();
  blind(r);
  if (!sample) { $("result").focus({ preventScroll: true }); $("result").scrollIntoView({ block: "start" }); }
}

function only(file) {
  now.file = file;
  list();
  $("result").focus({ preventScroll: true });
  $("result").scrollIntoView({ block: "start" });
}

const REVEALS = /^(tag-text|selector-data|zero-width|encoded|encoded-token|comment|comment-first|markup|markup-first|aside|aside-first|styled)$/;

function place(r, f) {
  const code = el("div", { class: "code" }, ...f.rows.map((row) =>
    el("div", { class: row.hit ? "row hit" : "row" }, el("i", {}, String(row.n)),
      el("span", {}, ...row.parts.map(([kind, t]) => kind === 1 ? el("mark", {}, t) : kind === 2 ? el("b", { class: "chip" }, t) : t)))));
  const at = f.line ? `, line ${f.line}, column ${f.column}` : "";
  return el("div", { class: "place" },
    el("p", { class: "where" }, el("b", {}, f.name), at, f.decoded_from ? `, inside the text decoded from ${f.decoded_from}` : ""),
    f.rows.length ? code : null,
    f.shown ? el("p", { class: "says" }, el("small", {}, REVEALS.test(f.rule) ? "Revealed" : "Note"), f.shown) : null,
    f.listed_lower_because ? el("p", { class: "usual" }, `Listed lower because ${f.listed_lower_because}.`) : null);
}

function places(r, all, step) {
  const box = el("div", {});
  let n = 0;
  const more = el("button", { type: "button", class: "quiet", onclick: () => add(20) });
  const add = (k) => {
    more.remove();
    box.append(...all.slice(n, n + k).map((f) => place(r, f)));
    n += k;
    if (n < all.length) { more.textContent = `Show ${Math.min(20, all.length - n)} more`; box.append(more); }
  };
  add(step);
  return box;
}

function list() {
  const { r, name, sample, file } = now;
  const mine = r.findings.filter((f) => file === null || f.file === file);
  const by = new Map();
  for (const f of mine) {
    const key = `${f.rule} ${f.look_first}`;
    (by.get(key) || by.set(key, []).get(key)).push(f);
  }
  // A kind can appear twice: among the first, and among the common where an exception applies.
  const kinds = [...by.values()].map((all) => {
    const rule = r.rules[all[0].rule], first = all[0].look_first;
    return { ...rule, all, look_first: first, count: first ? rule.count : rule.count_common };
  });
  const first = kinds.filter((k) => k.look_first), common = kinds.filter((k) => !k.look_first);
  const total = (k) => file === null ? k.count : k.all.length;
  const sum = first.reduce((n, k) => n + total(k), 0);

  const head = el("div", { class: "sum" },
    el("h2", {}, !r.read_any ? "Not checked" : sum ? `${many(sum, "place")} to look at first` : r.complete ? "Nothing found to look at first" : "Not everything was read"),
    el("p", {}, !r.read_any ? "None of these files could be read as text, so nothing is known about what they say." : sum
      ? `These are rare in ordinary skills. Rare does not mean harmful: read each one and decide whether it belongs there.${common.length ? " Common things are listed below them." : ""}`
      : `${r.complete ? "None of the patterns that are rare in ordinary skills was found." : "In the part that was read, none of the patterns that are rare in ordinary skills was found."} That is not a promise: harmful instructions can be written in plain words, so read the text itself.`),
    sum ? el("p", {}, "If you cannot explain a place: ask the author, delete that part from your copy, or do not install the skill.") : null,
    sample ? el("p", {}, "You are looking at an invented sample. Choose your own files above.") : null,
    r.complete ? null : el("p", { class: "part" }, "Part of the content was not read or not fully read. ", el("a", { href: "#unseen" }, "See what is missing"), "."),
    file === null ? el("div", { class: "tools" },
      el("button", { type: "button", onclick: copy }, "Copy the report"),
      el("button", { type: "button", onclick: save }, "Save as JSON"))
      : el("p", { class: "filter" }, "Only ", el("b", {}, r.files[file].name), ". ",
        r.files[file].problem ? `${r.files[file].problem}. ` : "",
        el("button", { type: "button", class: "quiet", onclick: () => only(null) }, "Show all files")));
  const out = [head];
  for (const [g, title, advice] of r.groups) {
    const here = first.filter((k) => k.group === g);
    if (!here.length) continue;
    out.push(el("h3", { class: HUE[g] }, title), el("p", { class: "now" }, el("b", {}, "What now: "), advice), ...here.map((k) =>
      el("article", { class: `kind ${HUE[g]}` },
        el("h4", {}, k.title, el("span", { class: "n" }, total(k) > 1 ? ` (${total(k)})` : "")),
        el("p", {}, k.why), el("p", { class: "usual" }, `In ordinary skills: ${k.usual}`), places(r, k.all, 3), hidden(k, total(k)))));
  }
  if (common.length) {
    out.push(el("h3", {}, "Common in skills"), ...common.map((k) => {
      const d = el("details", { class: `kind ${HUE[k.group]}` }, el("summary", {}, k.title, el("span", { class: "n" }, ` (${total(k)})`)));
      d.addEventListener("toggle", () => {
        if (d.open && d.children.length === 1) d.append(el("p", {}, k.why), el("p", { class: "usual" }, `In ordinary skills: ${k.usual}`), places(r, k.all, 5), hidden(k, total(k)) || "");
      });
      return d;
    }));
  }
  const hosts = r.addresses.filter((a) => file === null || a.places.some((p) => p[0] === file));
  if (hosts.length) {
    const item = (a) => el("li", { class: a.unusual ? "odd" : null }, el("code", {}, a.host),
      el("small", {}, `${a.unusual ? "Unusual. " : ""}${a.count > 1 ? a.count + " times, first in " : ""}${r.files[a.places[0][0]].name}, line ${a.places[0][1]}`));
    const ul = el("ul", { class: "hosts" }, ...hosts.slice(0, 20).map(item));
    const box = el("div", { class: "kind mixed" }, el("p", {}, "The skill mentions or contacts these. Nothing was sent to them from here."), ul);
    if (hosts.length > 20) {
      const b = el("button", { type: "button", class: "quiet", onclick: () => { ul.append(...hosts.slice(20).map(item)); b.remove(); } }, `Show all ${hosts.length}`);
      box.append(b);
    }
    out.push(el("h3", { class: "mixed" }, "Addresses in the files"), box);
  }
  $("result").replaceChildren(...out);
}

const hidden = (k, n) => n > k.all.length ? el("p", { class: "usual" }, `${many(n - k.all.length, "more place")} of this kind counted but not listed.`) : null;

function blind(r) {
  $("blind").replaceChildren(...r.not_seen.map((b) => el("div", {}, el("p", {}, `${b.what} (${b.count})`),
    b.files.length ? el("p", { class: "files" }, b.files.join(", ") + (b.count > b.files.length ? ` and ${b.count - b.files.length} more` : "")) : null)));
  $("limits").replaceChildren(...r.limits.map((l) => el("li", {}, l)));
}

async function copy(e) {
  const b = e.currentTarget, text = now.r.text;
  try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; }
  catch {
    // Without permission for the clipboard, the text is shown ready to copy by hand.
    const t = el("textarea", { rows: 8, readonly: "", "aria-label": "The report" });
    t.value = text;
    b.closest(".sum").append(t);
    t.focus();
    t.select();
    b.textContent = "Copy it from the box";
  }
}

function save() {
  const { text, ...rest } = now.r;
  const url = URL.createObjectURL(new Blob([JSON.stringify(rest, null, 1)], { type: "application/json" }));
  el("a", { href: url, download: "declare-check.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

$("scan").replaceChildren(...bag());
check([], "Built-in sample");
