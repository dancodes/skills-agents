window.UI = (() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = el => { const n = typeof el === "string" ? document.querySelector(el) : el; if (!n) throw new Error(`UI: no element for ${el}`); return n; };
  let ids = 0;
  const uid = () => `ui-${++ids}`;
  const emit = (el, detail) => el.dispatchEvent(new CustomEvent("ui-change", { bubbles: true, detail }));
  const content = o => o.html != null ? o.html : o.text != null ? `<p>${esc(o.text)}</p>` : "";
  const tone = t => t ? ` data-tone="${esc(t)}"` : "";

  const SHAPES = {
    arrow: '<path d="M3 8h10M9 4l4 4-4 4"/>',
    check: '<path d="M3 8.5 6.5 12 13 4.5"/>',
    close: '<path d="m4 4 8 8M12 4l-8 8"/>',
    copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>',
    chevron: '<path d="m6 4 4 4-4 4"/>',
    search: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/>',
    info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.5V11M8 5v.2"/>',
    alert: '<path d="M8 2.5 14 13H2Z"/><path d="M8 6.5V9.5M8 11.2v.2"/>',
    plus: '<path d="M8 3v10M3 8h10"/>',
    reset: '<path d="M3 8a5 5 0 1 0 1.6-3.7M3 3v3h3"/>',
    sort: '<path d="m5 6 3-3 3 3"/><path d="m5 10 3 3 3-3"/>'
  };
  const icon = name => !SHAPES[name] && window.icon ? window.icon(name, { class: "ui-icon" }) : `<svg class="ui-icon" viewBox="0 0 16 16" aria-hidden="true">${SHAPES[name] || ""}</svg>`;

  function rove(box, items, vertical, pick) {
    box.addEventListener("keydown", e => {
      const list = items().filter(b => !b.disabled), i = list.indexOf(e.target.closest("button"));
      if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1, ...(vertical && { ArrowDown: i + 1, ArrowUp: i - 1 }) }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = list[(to + list.length) % list.length];
      pick(next);
      next.focus();
    });
  }
  const pill = (it, attrs) => `<button type="button" class="ui-pill" ${attrs}${it.disabled ? " disabled" : ""}>${it.icon || ""}<span>${esc(it.label)}</span>${it.count != null ? `<span class="ui-count">${esc(it.count)}</span>` : ""}${it.hint ? `<span class="ui-hint">${esc(it.hint)}</span>` : ""}</button>`;

  function tabs(target, o = {}) {
    const el = $(target), look = o.look || el.dataset.look || "pill";
    if (o.items) {
      el.innerHTML = o.items.map(it => pill(it, `data-tab="${esc(it.id)}"${it.panel ? ` data-panel="${esc(it.panel)}"` : ""}`)).join("");
      const made = o.items.filter(it => !it.panel && (it.html != null || it.text != null));
      if (made.length) {
        const box = document.createElement("div");
        box.className = "ui-panels";
        el.after(box);
        made.forEach(it => {
          const p = document.createElement("div");
          p.id = uid();
          p.innerHTML = content(it);
          box.append(p);
          [...el.children].find(b => b.dataset.tab === String(it.id)).dataset.panel = p.id;
        });
        init(box);
      }
    }
    const buttons = [...el.querySelectorAll(":scope > button")];
    el.classList.add("ui-tabs");
    el.dataset.look = look;
    el.setAttribute("role", "tablist");
    if (o.label) el.setAttribute("aria-label", o.label);
    if (look === "side") el.setAttribute("aria-orientation", "vertical");
    const idOf = b => b.dataset.tab || b.dataset.panel;
    const panelOf = b => b.dataset.panel && document.getElementById(b.dataset.panel);
    buttons.forEach(b => {
      b.type = "button";
      b.classList.add("ui-pill");
      b.setAttribute("role", "tab");
      b.id = b.id || uid();
      const p = panelOf(b);
      if (!p) return;
      b.setAttribute("aria-controls", p.id);
      p.classList.add("ui-panel");
      p.setAttribute("role", "tabpanel");
      p.setAttribute("aria-labelledby", b.id);
      p.tabIndex = 0;
    });
    const api = { el, value: null, select(id) {
      const hit = buttons.find(b => idOf(b) === String(id));
      if (!hit || api.value === idOf(hit)) return;
      const first = api.value === null;
      api.value = idOf(hit);
      buttons.forEach(b => {
        const on = b === hit, p = panelOf(b);
        b.setAttribute("aria-selected", String(on));
        b.tabIndex = on ? 0 : -1;
        if (p) p.hidden = !on;
      });
      if (o.onChange) o.onChange(api.value);
      if (!first) emit(el, { value: api.value });
    } };
    el.addEventListener("click", e => { const b = e.target.closest("button"); if (buttons.includes(b)) api.select(idOf(b)); });
    rove(el, () => buttons, look === "side", b => api.select(idOf(b)));
    const start = buttons.find(b => b.getAttribute("aria-selected") === "true") || buttons.find(b => !b.disabled);
    if (start) api.select(o.value ?? idOf(start));
    if (api.value === null && start) api.select(idOf(start));
    return api;
  }

  function choice(target, o = {}) {
    const el = $(target), look = o.look || el.dataset.look || "pick", multi = o.multi ?? el.hasAttribute("data-multi");
    const items = (o.items || []).map(it => typeof it === "object" ? it : { id: it, label: it });
    if (o.items) el.innerHTML = items.map(it => pill(it, `value="${esc(it.id ?? it.label)}"`)).join("");
    const buttons = [...el.querySelectorAll(":scope > button")], state = multi ? "aria-pressed" : "aria-checked";
    el.classList.add("ui-choice");
    el.dataset.look = look;
    el.setAttribute("role", multi ? "group" : "radiogroup");
    if (o.label) el.setAttribute("aria-label", o.label);
    buttons.forEach(b => { b.type = "button"; b.classList.add("ui-pill"); if (!multi) b.setAttribute("role", "radio"); });
    const api = { el, value: null, set(v, quiet) {
      api.value = multi ? [].concat(v ?? []).map(String) : v == null ? null : String(v);
      const on = b => multi ? api.value.includes(b.value) : b.value === api.value;
      const stop = buttons.find(b => on(b) && !b.disabled) || buttons.find(b => !b.disabled);
      buttons.forEach(b => { b.setAttribute(state, String(on(b))); if (!multi) b.tabIndex = b === stop ? 0 : -1; });
      if (quiet) return;
      if (o.onChange) o.onChange(api.value);
      emit(el, { value: api.value });
    } };
    const pick = b => {
      if (multi) api.set(api.value.includes(b.value) ? api.value.filter(v => v !== b.value) : [...api.value, b.value]);
      else if (b.value !== api.value) api.set(b.value);
    };
    el.addEventListener("click", e => { const b = e.target.closest("button"); if (buttons.includes(b)) pick(b); });
    if (!multi) rove(el, () => buttons, true, pick);
    const marked = buttons.filter(b => b.getAttribute(state) === "true").map(b => b.value);
    api.set(o.value !== undefined ? o.value : multi ? marked : marked[0], true);
    return api;
  }

  function stepper(target, o) {
    const el = $(target), steps = Array.isArray(o.steps) ? o.steps : Array.from({ length: o.steps }, () => ({}));
    el.classList.add("ui-stepper");
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", o.label || "Steps");
    el.innerHTML = `<p class="ui-stepper-text" aria-live="polite"></p><div class="ui-stepper-nav"><span class="ui-stepper-count"></span><button type="button" class="ui-btn">Previous</button><button type="button" class="ui-btn ui-btn-primary">Next</button></div>`;
    const [prev, next] = el.querySelectorAll("button"), text = el.querySelector("p"), count = el.querySelector(".ui-stepper-count");
    const api = { el, index: -1, go(i) {
      i = Math.max(0, Math.min(steps.length - 1, i));
      if (i === api.index) return;
      const first = api.index < 0;
      api.index = i;
      const s = steps[i];
      text.innerHTML = (s.title ? `<b>${esc(s.title)}.</b> ` : "") + esc(s.text);
      count.textContent = `${i + 1} / ${steps.length}`;
      prev.setAttribute("aria-disabled", String(i === 0));
      next.setAttribute("aria-disabled", String(i === steps.length - 1));
      if (o.onChange) o.onChange(i, s);
      if (!first) emit(el, { value: i });
    }, next: () => api.go(api.index + 1), prev: () => api.go(api.index - 1) };
    prev.addEventListener("click", api.prev);
    next.addEventListener("click", api.next);
    api.go(o.index || 0);
    return api;
  }

  function field(target, { state = "", text = "" } = {}) {
    const el = $(target);
    if (state) el.dataset.state = state; else delete el.dataset.state;
    let why = el.querySelector(":scope > .ui-why");
    if (text && !why) {
      why = document.createElement("p");
      why.className = "ui-why";
      why.id = uid();
      el.append(why);
    }
    if (why) {
      why.textContent = text;
      why.hidden = !text;
      if (state === "error") why.setAttribute("role", "alert"); else why.removeAttribute("role");
    }
    el.querySelectorAll("input, textarea, select, [role=radiogroup]").forEach(c => {
      c.toggleAttribute("aria-invalid", state === "error");
      if (state === "error") c.setAttribute("aria-invalid", "true");
      if (state === "required") c.setAttribute("aria-required", "true"); else if (state !== "error") c.removeAttribute("aria-required");
      if (text && why) c.setAttribute("aria-describedby", why.id); else if (why && c.getAttribute("aria-describedby") === why.id) c.removeAttribute("aria-describedby");
    });
    return el;
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
    const back = document.activeElement, t = document.createElement("textarea");
    t.value = text;
    t.style.cssText = "position:fixed;top:0;opacity:0";
    (document.querySelector("dialog[open]") || document.body).append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    t.remove();
    if (back && back.focus) back.focus();
    return ok;
  }
  function copy(target, source) {
    const b = $(target), bare = b.classList.contains("ui-icon-btn");
    b.type = "button";
    if (!b.innerHTML.trim()) b.innerHTML = icon("copy") + (bare ? "" : "<span>Copy</span>");
    if (bare && !b.getAttribute("aria-label")) b.setAttribute("aria-label", "Copy");
    const html = b.innerHTML, name = b.getAttribute("aria-label");
    let timer;
    b.addEventListener("click", async () => {
      const src = source ?? (b.dataset.copyFrom ? $(b.dataset.copyFrom).textContent : b.dataset.copy);
      const ok = await copyText(typeof src === "function" ? src() : src ?? "");
      const say = ok ? "Copied" : "Copy failed";
      b.innerHTML = icon(ok ? "check" : "close") + (bare ? "" : `<span role="status">${say}</span>`);
      if (bare) b.setAttribute("aria-label", say);
      clearTimeout(timer);
      timer = setTimeout(() => { b.innerHTML = html; if (name) b.setAttribute("aria-label", name); }, 1500);
    });
    return b;
  }

  function progress(target, o = {}) {
    const el = $(target), max = o.max ?? 100;
    el.classList.add("ui-progress");
    el.innerHTML = `<div class="ui-progress-top"><span>${esc(o.label)}</span><span class="ui-progress-val"></span></div><div class="ui-progress-bar" role="progressbar" aria-label="${esc(o.label || "Progress")}" aria-valuemin="0" aria-valuemax="${max}"><i></i></div>`;
    const bar = el.querySelector(".ui-progress-bar"), val = el.querySelector(".ui-progress-val");
    const api = { el, value: 0, set(v, t) {
      api.value = v == null ? null : Math.max(0, Math.min(max, v));
      el.toggleAttribute("data-busy", v == null);
      if (t || o.tone) el.dataset.tone = t || o.tone;
      if (v == null) { bar.removeAttribute("aria-valuenow"); val.textContent = ""; return; }
      bar.setAttribute("aria-valuenow", api.value);
      bar.firstChild.style.transform = `scaleX(${api.value / max})`;
      val.textContent = o.format ? o.format(api.value, max) : `${Math.round(api.value / max * 100)}%`;
    } };
    api.set(o.value === undefined ? 0 : o.value);
    return api;
  }

  function countdown(target, o) {
    const el = $(target);
    el.classList.add("ui-progress", "ui-countdown");
    el.innerHTML = `<div class="ui-progress-top"><span>${esc(o.label)}</span><span class="ui-progress-val" role="timer"></span></div><div class="ui-progress-bar"><i></i></div>`;
    const bar = el.querySelector("i"), val = el.querySelector(".ui-progress-val");
    let timer, end = 0, left = o.ms;
    const draw = () => {
      bar.style.transform = `scaleX(${left / o.ms})`;
      const s = Math.ceil(left / 1000);
      val.textContent = o.ms < 10000 ? `${(left / 1000).toFixed(1)} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    const tick = () => {
      left = Math.max(0, end - Date.now());
      draw();
      if (left) return;
      clearInterval(timer);
      timer = null;
      if (o.onDone) o.onDone();
    };
    const api = { el, get left() { return left; }, get running() { return !!timer; },
      start() { if (timer) return; if (!left) left = o.ms; end = Date.now() + left; timer = setInterval(tick, 100); },
      stop() { clearInterval(timer); timer = null; },
      reset() { api.stop(); left = o.ms; draw(); } };
    draw();
    if (o.start) api.start();
    return api;
  }

  function filePanel(el, o, body, raw) {
    el.classList.add("ui-file");
    const head = o.path || o.note || o.copy;
    el.innerHTML = (head ? `<div class="ui-file-head"><span class="ui-file-path">${esc(o.path)}</span><span class="ui-file-note">${esc(o.note)}</span>${o.copy ? '<button type="button" class="ui-icon-btn" data-part="copy"></button>' : ""}</div>` : "") + body;
    if (o.copy) copy(el.querySelector("[data-part=copy]"), raw);
  }
  function litSpans(line, lit) {
    const found = [];
    lit.forEach(l => {
      const t = typeof l === "string" ? { text: l } : l;
      for (let i = t.text ? line.indexOf(t.text) : -1; i >= 0; i = line.indexOf(t.text, i + t.text.length)) found.push({ ...t, from: i, to: i + t.text.length });
    });
    found.sort((a, b) => a.from - b.from || b.to - a.to);
    let out = "", at = 0;
    found.forEach(f => {
      if (f.from < at) return;
      out += esc(line.slice(at, f.from)) + `<mark class="ui-lit"${tone(f.tone)}${f.ref ? ` data-ref="${esc(f.ref)}"` : ""}>${esc(f.text)}</mark>`;
      at = f.to;
    });
    return out + esc(line.slice(at));
  }
  const indent = line => line.match(/^\s*/)[0].replace(/\t/g, "  ").length;

  function code(target, o) {
    const el = $(target), lines = String(o.code).replace(/\n$/, "").split("\n"), start = o.start || 1, marked = new Map();
    (o.mark || []).forEach(m => {
      const r = Array.isArray(m) ? { from: m[0], to: m[1] } : typeof m === "object" ? { from: m.line ?? m.from, to: m.to, tone: m.tone } : { from: m };
      for (let n = r.from; n <= (r.to ?? r.from); n++) marked.set(n, r.tone || "accent");
    });
    const rows = lines.map((line, i) => {
      const n = start + i, note = o.notes && o.notes[n], quiet = o.comment && line.trim().startsWith(o.comment);
      return `<li data-n="${n}" style="--ui-in:${indent(line)}"${marked.has(n) ? ` data-mark="${esc(marked.get(n))}"` : ""}${quiet ? " data-quiet" : ""}><code>${litSpans(o.wrap === false ? line : line.trimStart(), o.lit || []) || " "}</code>${note ? `<span class="ui-code-note">${esc(note)}</span>` : ""}</li>`;
    });
    filePanel(el, o, `<ol class="ui-code"${o.numbers === false ? "" : " data-numbers"}${o.wrap === false ? ' data-scroll tabindex="0" role="group" aria-label="Code"' : ""}>${rows.join("")}</ol>`, String(o.code));
    return { el, mark(list) { el.querySelectorAll("li").forEach(li => { if (list.includes(+li.dataset.n)) li.dataset.mark = "accent"; else delete li.dataset.mark; }); } };
  }

  function diffLines(a, b) {
    let s = 0, x = a.length, y = b.length;
    while (s < x && s < y && a[s] === b[s]) s++;
    while (x > s && y > s && a[x - 1] === b[y - 1]) { x--; y--; }
    const n = x - s, m = y - s, out = [], w = m + 1;
    for (let i = 0; i < s; i++) out.push({ t: " ", a: i, b: i });
    if (n * m > 4e6) {
      for (let i = s; i < x; i++) out.push({ t: "-", a: i });
      for (let j = s; j < y; j++) out.push({ t: "+", b: j });
    } else {
      const d = new Uint32Array((n + 1) * w);
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i * w + j] = a[s + i] === b[s + j] ? d[(i + 1) * w + j + 1] + 1 : Math.max(d[(i + 1) * w + j], d[i * w + j + 1]);
      let i = 0, j = 0;
      while (i < n || j < m) {
        if (i < n && j < m && a[s + i] === b[s + j]) out.push({ t: " ", a: s + i++, b: s + j++ });
        else if (i < n && (j === m || d[(i + 1) * w + j] >= d[i * w + j + 1])) out.push({ t: "-", a: s + i++ });
        else out.push({ t: "+", b: s + j++ });
      }
    }
    for (let i = x, j = y; i < a.length; i++, j++) out.push({ t: " ", a: i, b: j });
    return out;
  }
  function changedPart(line, other) {
    if (other == null) return esc(line);
    let s = 0, e = 0;
    const short = Math.min(line.length, other.length);
    while (s < short && line[s] === other[s]) s++;
    while (e < short - s && line[line.length - 1 - e] === other[other.length - 1 - e]) e++;
    if (s + e < Math.max(line.length, other.length) * 0.4) return esc(line);
    const word = c => /[\w.]/.test(c || "");
    while (s > 0 && word(line[s - 1]) && (word(line[s]) || word(other[s]))) s--;
    while (e > 0 && word(line[line.length - e]) && (word(line[line.length - e - 1]) || word(other[other.length - e - 1]))) e--;
    const mid = line.slice(s, line.length - e);
    return esc(line.slice(0, s)) + (mid ? `<b>${esc(mid)}</b>` : "") + esc(line.slice(line.length - e));
  }
  function diff(target, o) {
    const el = $(target), a = String(o.before).replace(/\n$/, "").split("\n"), b = String(o.after).replace(/\n$/, "").split("\n");
    const ops = diffLines(a, b), context = o.context ?? 3, open = new Set();
    for (let i = 0; i < ops.length;) {
      if (ops[i].t === " ") { i++; continue; }
      let j = i;
      while (j < ops.length && ops[j].t !== " ") j++;
      const run = ops.slice(i, j), del = run.filter(r => r.t === "-"), add = run.filter(r => r.t === "+");
      del.forEach((r, k) => { if (add[k]) { r.pair = add[k]; add[k].pair = r; } });
      i = j;
    }
    const near = ops.map(() => false);
    ops.forEach((r, i) => { if (r.t !== " ") for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) near[k] = true; });
    const added = ops.filter(r => r.t === "+").length, removed = ops.filter(r => r.t === "-").length;
    const text = r => r.t === "+" ? changedPart(b[r.b], r.pair && a[r.pair.a]) : r.t === "-" ? changedPart(a[r.a], r.pair && b[r.pair.b]) : esc(a[r.a]);
    const cell = (r, side) => {
      const n = side === "a" ? r.a : r.b;
      return `<span class="ui-diff-n">${n == null ? "" : n + 1}</span>`;
    };
    const say = { "+": "added", "-": "removed" };
    const sign = t => `<span class="ui-diff-sign"${say[t] ? ` role="img" aria-label="${say[t]}"` : ""}>${t === "-" ? "−" : t}</span>`;
    const half = (r, side) => r ? `<div data-t="${r.t}">${cell(r, side)}${sign(r.t)}<code>${text(r) || " "}</code></div>` : "<div data-t=\"none\"></div>";
    function draw() {
      const split = o.split && el.clientWidth >= 640, out = [];
      for (let i = 0; i < ops.length; i++) {
        const r = ops[i];
        if (!near[i] && !open.has(i)) {
          let j = i;
          while (j < ops.length && !near[j]) j++;
          out.push(`<button type="button" class="ui-diff-gap" data-from="${i}" data-to="${j}">Show ${j - i} unchanged ${j - i === 1 ? "line" : "lines"}</button>`);
          i = j - 1;
        } else if (!split) out.push(`<div class="ui-diff-row" data-t="${r.t}">${cell(r, "a")}${cell(r, "b")}${sign(r.t)}<code>${text(r) || " "}</code></div>`);
        else if (r.t === " " || r.t === "-") out.push(`<div class="ui-diff-pair">${half(r, "a")}${half(r.t === " " ? r : r.pair, "b")}</div>`);
        else if (!r.pair) out.push(`<div class="ui-diff-pair">${half(null)}${half(r, "b")}</div>`);
      }
      el.querySelector(".ui-diff").innerHTML = out.join("") || '<p class="ui-empty">No changes</p>';
      el.dataset.split = String(!!split);
    }
    filePanel(el, { ...o, note: o.note ?? `${added} added, ${removed} removed` }, '<div class="ui-diff"></div>', String(o.after));
    draw();
    el.addEventListener("click", e => {
      const g = e.target.closest(".ui-diff-gap");
      if (!g) return;
      for (let i = +g.dataset.from; i < +g.dataset.to; i++) open.add(i);
      draw();
    });
    if (o.split && window.ResizeObserver) new ResizeObserver(() => { if (el.clientWidth && String(el.clientWidth >= 640) !== el.dataset.split) draw(); }).observe(el);
    return { el, added, removed };
  }

  function json(target, o) {
    const el = $(target), depth = o.open ?? 99;
    const row = (path, key, lvl, body, more) => `<div class="ui-json-row" style="--ui-in:${lvl * 2}"${path != null ? ` data-path="${esc(path)}" data-key="${esc(key)}"` : ""}>${more || ""}<code>${body}</code></div>`;
    function walk(v, path, key, lvl, last, isKey) {
      const name = isKey ? `<span class="ui-json-key">${esc(JSON.stringify(key))}</span>: ` : "", comma = last ? "" : ",";
      if (!v || typeof v !== "object") return row(path, key, lvl, `${name}<span class="ui-json-val">${esc(JSON.stringify(v) ?? "null")}</span>${comma}`);
      const list = Array.isArray(v), keys = Object.keys(v), [l, r] = list ? "[]" : "{}", noun = list ? "item" : "key";
      if (!keys.length) return row(path, key, lvl, `${name}${l}${r}${comma}`);
      const show = lvl < depth;
      const kids = keys.map((k, i) => walk(v[k], list ? `${path}[${k}]` : path ? `${path}.${k}` : k, k, lvl + 1, i === keys.length - 1, !list)).join("");
      return row(path, key, lvl, `${name}${l}<span class="ui-json-sum"> ${keys.length} ${noun}${keys.length === 1 ? "" : "s"} ${r}${comma}</span>`, `<button type="button" class="ui-json-fold" aria-expanded="${show}" aria-label="${esc(path || "Root")}">${icon("chevron")}</button>`) + `<div class="ui-json-kids"${show ? "" : " hidden"}>${kids}${row(null, null, lvl, r + comma)}</div>`;
    }
    filePanel(el, o, `<div class="ui-json">${walk(o.data, "", "", 0, true, false)}</div>`, JSON.stringify(o.data, null, 2));
    el.addEventListener("click", e => {
      const b = e.target.closest(".ui-json-fold");
      if (!b) return;
      const kids = b.parentNode.nextElementSibling;
      kids.hidden = !kids.hidden;
      b.setAttribute("aria-expanded", String(!kids.hidden));
    });
    const api = { el, light(keys = []) {
      el.querySelectorAll("[data-path]").forEach(r => {
        const on = keys.includes(r.dataset.path) || (r.dataset.key && keys.includes(r.dataset.key));
        r.toggleAttribute("data-lit", !!on);
        for (let k = on && r.closest(".ui-json-kids"); k; k = k.parentNode.closest(".ui-json-kids")) {
          k.hidden = false;
          k.previousElementSibling.querySelector(".ui-json-fold").setAttribute("aria-expanded", "true");
        }
      });
    } };
    api.light(o.lit);
    return api;
  }

  function from(target, o) {
    const el = $(target), scope = o.scope ? $(o.scope) : document;
    el.classList.add("ui-from");
    el.innerHTML = `${o.title ? `<h4>${esc(o.title)}</h4>` : ""}<ul>${o.items.map((it, i) => {
      const inner = `<code>${esc(it.name)}</code><span>${esc(it.text)}</span>${it.source ? `<span class="ui-from-src">${esc(it.source)}</span>` : ""}`;
      return `<li>${it.ref ? `<button type="button" data-i="${i}" aria-pressed="false">${inner}</button>` : `<div>${inner}</div>`}</li>`;
    }).join("")}</ul>${o.key ? `<p class="ui-from-key"><mark class="ui-lit">highlight</mark> ${esc(o.key)}</p>` : ""}`;
    let held = null;
    const light = ref => scope.querySelectorAll("[data-ref]").forEach(n => n.toggleAttribute("data-on", ref != null && n.dataset.ref === String(ref)));
    const refOf = e => { const b = e.target.closest("button[data-i]"); return b && o.items[b.dataset.i].ref; };
    el.addEventListener("click", e => {
      const ref = refOf(e);
      if (ref == null) return;
      held = held === ref ? null : ref;
      el.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(o.items[b.dataset.i].ref === held)));
      light(held);
      if (o.onChange) o.onChange(held);
    });
    ["mouseover", "focusin"].forEach(t => el.addEventListener(t, e => { const r = refOf(e); if (r != null) light(r); }));
    ["mouseout", "focusout"].forEach(t => el.addEventListener(t, () => light(held)));
    return { el, light };
  }

  function table(target, o) {
    const el = $(target), cols = o.columns, open = new Set(), size = o.pageSize || Infinity;
    let rows = o.rows, sort = o.sort ? { ...o.sort } : null, q = "", facet = "", shown = size;
    const val = (c, r) => c.value ? c.value(r) : r[c.key];
    const cls = c => [c.align === "right" && "ui-r", c.mono && "ui-m", c.wrap && "ui-w"].filter(Boolean).join(" ");
    el.classList.add("ui-table");
    el.innerHTML = `${o.filter || o.facet ? `<div class="ui-table-top">${o.filter ? `<label class="ui-search">${icon("search")}<input type="search" class="ui-input" placeholder="${esc(typeof o.filter === "string" ? o.filter : "Filter")}" aria-label="${esc(typeof o.filter === "string" ? o.filter : "Filter")}"></label>` : ""}${o.facet ? '<div data-part="facet"></div>' : ""}<span class="ui-table-count" role="status"></span></div>` : ""}<div class="ui-table-scroll" role="region" tabindex="0" aria-label="${esc(o.label || "Table")}"><table><thead><tr>${o.expand ? '<th class="ui-x"><span class="ui-sr">Details</span></th>' : ""}${cols.map((c, i) => `<th scope="col" class="${cls(c)}">${c.sort === false ? esc(c.label) : `<button type="button" data-sort="${i}">${esc(c.label)}${icon("sort")}</button>`}</th>`).join("")}</tr></thead><tbody></tbody></table></div><button type="button" class="ui-btn ui-btn-ghost ui-table-more"></button>`;
    const body = el.querySelector("tbody"), more = el.querySelector(".ui-table-more"), count = el.querySelector(".ui-table-count"), heads = [...el.querySelectorAll("thead th")].slice(o.expand ? 1 : 0);
    const blank = v => v == null || v === "";
    function view() {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const list = rows.filter(r => (!facet || String(r[o.facet]) === facet) && words.every(w => cols.some(c => String(val(c, r) ?? "").toLowerCase().includes(w))));
      const c = sort && cols.find(x => x.key === sort.key);
      if (!c) return list;
      const d = sort.dir === "desc" ? -1 : 1;
      return list.map((r, i) => [val(c, r), i, r]).sort((x, y) => blank(x[0]) - blank(y[0]) || d * (typeof x[0] === "number" && typeof y[0] === "number" ? x[0] - y[0] : String(x[0]).localeCompare(String(y[0]), undefined, { numeric: true })) || x[1] - y[1]).map(x => x[2]);
    }
    function draw() {
      const list = view(), span = cols.length + (o.expand ? 1 : 0);
      heads.forEach((th, i) => {
        if (cols[i].sort === false) return;
        th.setAttribute("aria-sort", sort && sort.key === cols[i].key ? (sort.dir === "desc" ? "descending" : "ascending") : "none");
      });
      body.innerHTML = list.slice(0, shown).map(r => {
        const id = rows.indexOf(r), on = open.has(r);
        return `<tr>${o.expand ? `<td class="ui-x"><button type="button" class="ui-fold" data-row="${id}" aria-expanded="${on}" aria-label="Details of ${esc(val(cols[0], r))}">${icon("chevron")}</button></td>` : ""}${cols.map(c => `<td class="${cls(c)}">${c.html ? c.html(r) : esc(c.format ? c.format(val(c, r)) : val(c, r))}</td>`).join("")}</tr>${on ? `<tr class="ui-more"><td colspan="${span}">${o.expand(r)}</td></tr>` : ""}`;
      }).join("") || `<tr><td colspan="${span}"><p class="ui-empty">${esc(o.empty || "No rows match")}</p></td></tr>`;
      if (count) count.textContent = list.length === rows.length ? `${rows.length} ${rows.length === 1 ? "row" : "rows"}` : `${list.length} of ${rows.length}`;
      more.hidden = list.length <= shown;
      more.textContent = `Show ${Math.min(size, list.length - shown)} more`;
      init(body);
    }
    el.addEventListener("click", e => {
      const s = e.target.closest("[data-sort]"), f = e.target.closest("[data-row]");
      if (s) {
        const key = cols[s.dataset.sort].key;
        sort = { key, dir: sort && sort.key === key && sort.dir !== "desc" ? "desc" : "asc" };
        draw();
      } else if (f) {
        const r = rows[f.dataset.row];
        if (!open.delete(r)) open.add(r);
        draw();
        el.querySelector(`[data-row="${f.dataset.row}"]`).focus();
      }
    });
    more.addEventListener("click", () => { shown += size; draw(); });
    const input = el.querySelector("input[type=search]");
    if (input) input.addEventListener("input", () => { q = input.value; shown = size; draw(); });
    if (o.facet) {
      const names = [...new Set(rows.map(r => String(r[o.facet])))];
      choice(el.querySelector("[data-part=facet]"), { label: "Show", value: "", items: [{ id: "", label: "All" }, ...names.map(n => ({ id: n, label: n, count: rows.filter(r => String(r[o.facet]) === n).length }))], onChange: v => { facet = v; shown = size; draw(); } });
    }
    draw();
    return { el, get rows() { return view(); }, setRows(r) { rows = r; open.clear(); draw(); } };
  }

  function dialog(o) {
    const own = o instanceof Element || typeof o === "string", d = own ? $(o) : document.createElement("dialog");
    let made;
    const result = new Promise(done => { made = done; });
    d.classList.add("ui-dialog");
    if (!own) {
      const id = uid(), acts = o.actions || [{ label: "Close", value: "close" }];
      d.setAttribute("aria-labelledby", id);
      if (o.wide) d.dataset.wide = "";
      d.innerHTML = `<header><h2 id="${id}">${esc(o.title)}</h2><button type="button" class="ui-icon-btn" data-close="" aria-label="Close">${icon("close")}</button></header><div class="ui-dialog-body">${content(o)}</div><footer>${acts.map(a => `<button type="button" class="ui-btn${a.kind ? ` ui-btn-${esc(a.kind)}` : ""}" data-close="${esc(a.value ?? a.label)}">${esc(a.label)}</button>`).join("")}</footer>`;
      document.body.append(d);
      init(d);
    }
    const close = v => { if (d.open) d.close(v ?? ""); };
    d.returnValue = "";
    const click = e => {
      const b = e.target.closest("[data-close]"), r = d.getBoundingClientRect();
      if (b) close(b.dataset.close);
      else if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close("");
    };
    d.addEventListener("click", click);
    d.addEventListener("close", () => { d.removeEventListener("click", click); if (!own) d.remove(); made(d.returnValue || null); }, { once: true });
    d.showModal();
    if (!own && !d.querySelector("[autofocus]")) (d.querySelector("footer .ui-btn-danger") ? d.querySelector("footer button") : d.querySelector("footer button:last-child") || d.querySelector("header button")).focus();
    return { el: d, close, result };
  }

  function toast(text, o = {}) {
    const home = document.querySelector("dialog[open]") || document.body;
    let box = home.querySelector(":scope > .ui-toasts");
    if (!box) {
      box = document.createElement("div");
      box.className = "ui-toasts";
      box.setAttribute("role", "status");
      home.append(box);
    }
    const t = document.createElement("div");
    t.className = "ui-toast";
    if (o.tone) t.dataset.tone = o.tone;
    t.innerHTML = `<span class="ui-dot"${tone(o.tone)}>${esc(text)}</span>${o.action ? `<button type="button" class="ui-btn ui-btn-ghost" data-act>${esc(o.action.label)}</button>` : ""}<button type="button" class="ui-icon-btn" aria-label="Dismiss">${icon("close")}</button>`;
    box.append(t);
    let timer;
    const close = () => { clearTimeout(timer); t.remove(); if (!box.children.length) box.remove(); };
    const wait = () => { clearTimeout(timer); if (o.ms !== 0) timer = setTimeout(close, o.ms || 4000); };
    t.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-act")) o.action.onClick();
      close();
    });
    ["mouseenter", "focusin"].forEach(n => t.addEventListener(n, () => clearTimeout(timer)));
    ["mouseleave", "focusout"].forEach(n => t.addEventListener(n, wait));
    wait();
    return { el: t, close };
  }

  let tipBox, tipFor;
  function hideTip() {
    if (!tipFor) return;
    if (tipFor.getAttribute("aria-describedby") === tipBox.id) tipFor.removeAttribute("aria-describedby");
    tipFor = null;
    tipBox.remove();
    document.removeEventListener("keydown", tipKey);
    window.removeEventListener("scroll", placeTip, true);
  }
  function tipKey(e) { if (e.key === "Escape") hideTip(); }
  function placeTip() {
    const r = tipFor.getBoundingClientRect(), b = tipBox.getBoundingClientRect(), w = document.documentElement.clientWidth;
    tipBox.style.left = `${Math.max(8, Math.min(w - b.width - 8, r.left + r.width / 2 - b.width / 2))}px`;
    tipBox.style.top = `${r.top - b.height - 8 > 0 ? r.top - b.height - 8 : r.bottom + 8}px`;
  }
  function showTip(t) {
    if (tipFor === t) return;
    hideTip();
    if (!tipBox) {
      tipBox = document.createElement("div");
      tipBox.className = "ui-tip";
      tipBox.id = uid();
      tipBox.setAttribute("role", "tooltip");
    }
    tipFor = t;
    tipBox.textContent = t.dataset.tip;
    (t.closest("dialog") || document.body).append(tipBox);
    if (!t.hasAttribute("aria-describedby")) t.setAttribute("aria-describedby", tipBox.id);
    placeTip();
    document.addEventListener("keydown", tipKey);
    window.addEventListener("scroll", placeTip, true);
  }
  const tipOf = e => e.target instanceof Element && e.target.closest("[data-tip]");
  document.addEventListener("mouseover", e => { const t = tipOf(e); if (t) showTip(t); else if (tipFor && !tipFor.matches(":focus-visible")) hideTip(); });
  document.addEventListener("focusin", e => { const t = tipOf(e); if (t) showTip(t); else hideTip(); });
  document.addEventListener("focusout", hideTip);

  function avatar(name, o = {}) {
    const words = String(name).trim().split(/\s+/), initials = (words[0][0] || "?") + (words.length > 1 ? words[words.length - 1][0] : "");
    return `<span class="ui-avatar" role="img" aria-label="${esc(name)}"${tone(o.tone)}>${esc(initials.toUpperCase())}</span>`;
  }

  const wired = new WeakSet();
  function init(root = document) {
    const each = (sel, fn) => root.querySelectorAll(sel).forEach(n => { if (!wired.has(n)) { wired.add(n); fn(n); } });
    each("[data-ui=tabs]", n => tabs(n));
    each("[data-ui=choice]", n => choice(n));
    each("[data-ui=copy]", n => copy(n));
    each("[data-ui-icon]", n => { n.innerHTML = icon(n.dataset.uiIcon); });
    each(".ui-arrow:empty", n => { n.innerHTML = icon("arrow"); });
    each("[data-tip]", n => { if (n.tabIndex < 0 && !n.closest("button, a, [tabindex]")) n.tabIndex = 0; });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init()); else init();

  return { init, esc, icon, tabs, choice, stepper, field, copy, copyText, progress, countdown, code, diff, json, from, table, dialog, toast, avatar };
})();
