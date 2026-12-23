(function () {
  "use strict";

  let serial = 0;
  const CODES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => CODES[c]);
  const rich = (v) => esc(v).replace(/`([^`]+)`/g, '<span class="pt-c">$1</span>').replace(/\*\*([^*]+)\*\*/g, '<b class="pt-b">$1</b>');
  const marked = (v) => esc(v).replace(/«([^»]*)»/g, '<mark class="pt-mark">$1</mark>');
  const call = (v, ...args) => (typeof v === "function" ? v(...args) : v);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const blank = (v) => v === undefined || v === null || v === "";
  const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fill(node, content) {
    if (content instanceof Node) node.replaceChildren(content);
    else node.innerHTML = content == null ? "" : content;
  }

  function keepFocus(root, draw) {
    const was = document.activeElement;
    const key = was && root.contains(was) ? was.dataset.ptKey : null;
    draw();
    if (!key || root.contains(document.activeElement)) return;
    const next = [...root.querySelectorAll("[data-pt-key]")].find((n) => n.dataset.ptKey === key);
    if (next) next.focus({ preventScroll: true });
  }

  function mount(el, kind, label) {
    if (!el) throw new Error("Pattern." + kind + ": no element");
    if (el.ptHandle) el.ptHandle.destroy();
    const root = document.createElement("div");
    root.className = "pt pt-" + kind;
    root.setAttribute("role", "group");
    root.setAttribute("aria-label", label || kind);
    el.replaceChildren(root);
    const undo = [];
    const own = (e, sel) => {
      const hit = e.target.closest && e.target.closest(sel);
      return hit && hit.closest(".pt") === root ? hit : null;
    };
    const m = {
      root, undo,
      $: (sel) => root.querySelector(sel),
      on: (type, sel, fn) => root.addEventListener(type, (e) => { const hit = own(e, sel); if (hit) fn(hit, e); }),
      resize(fn) {
        const watch = new ResizeObserver(() => fn());
        watch.observe(root);
        undo.push(() => watch.disconnect());
        if (document.fonts) document.fonts.ready.then(() => { if (root.isConnected) fn(); });
      },
      handle(extra) {
        const h = Object.assign({ root, destroy() { undo.splice(0).forEach((f) => f()); root.remove(); if (el.ptHandle === h) el.ptHandle = null; } }, extra);
        el.ptHandle = h;
        return h;
      },
    };
    return m;
  }

  const button = (text, attrs, cls) => '<button type="button" class="pt-btn ' + (cls || "") + '" ' + attrs + ">" + text + "</button>";
  const pills = (list, group, current, label) =>
    '<div class="pt-pills" role="group" aria-label="' + esc(label) + '">' + list.map((p) =>
      '<button type="button" class="pt-pill" data-pt-' + group + '="' + esc(p.id) + '" data-pt-key="' + group + ":" + esc(p.id) + '" aria-pressed="' + (p.id === current) + '">' +
      (p.icon || "") + '<span class="pt-strong">' + esc(p.label) + "</span>" + (p.kind ? '<span class="pt-small">' + esc(p.kind) + "</span>" : "") + "</button>").join("") + "</div>";
  const press = (root, group, current) => root.querySelectorAll("[data-pt-" + group + "]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset["pt" + group[0].toUpperCase() + group.slice(1)] === current)));

  function wire(points, cls) {
    const pts = points.filter((p, i) => !i || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
    if (pts.length < 2) return "";
    const end = pts[pts.length - 1], before = pts[pts.length - 2];
    const dx = Math.sign(end[0] - before[0]), dy = Math.sign(end[1] - before[1]);
    const stop = [end[0] - dx * 6, end[1] - dy * 6];
    let d = "M" + pts[0].join(" ");
    for (let i = 1; i < pts.length - 1; i += 1) {
      const [ax, ay] = pts[i - 1], [x, y] = pts[i], [bx, by] = pts[i + 1];
      const inLen = Math.abs(x - ax) + Math.abs(y - ay), outLen = Math.abs(bx - x) + Math.abs(by - y);
      const r = Math.min(12, inLen / 2, outLen / 2);
      d += "L" + (x - Math.sign(x - ax) * r) + " " + (y - Math.sign(y - ay) * r) + "Q" + x + " " + y + " " + (x + Math.sign(bx - x) * r) + " " + (y + Math.sign(by - y) * r);
    }
    d += "L" + stop.join(" ");
    const head = "M" + end.join(" ") + "L" + (stop[0] - dy * 3.5) + " " + (stop[1] - dx * 3.5) + "L" + (stop[0] + dy * 3.5) + " " + (stop[1] + dx * 3.5) + "Z";
    return '<g class="pt-wire ' + (cls || "") + '"><path class="pt-line" d="' + d + '"/><path class="pt-tip" d="' + head + '"/></g>';
  }

  function boxIn(node, frame) {
    const r = node.getBoundingClientRect(), f = frame.getBoundingClientRect();
    return { l: Math.round(r.left - f.left), r: Math.round(r.right - f.left), t: Math.round(r.top - f.top), b: Math.round(r.bottom - f.top), m: Math.round((r.top + r.bottom) / 2 - f.top) + 0.5, w: r.width, h: r.height };
  }
  const WIRES = '<svg class="pt-wires" aria-hidden="true"></svg>';

  const optionsOf = (f) => (f.type === "yesno" ? [["yes", "Yes"], ["no", "No"]] : (f.options || []).map((o) => (Array.isArray(o) ? o : [o, String(o)])));
  const labelOf = (f, v) => { const hit = optionsOf(f).find((o) => String(o[0]) === String(v)); return hit ? hit[1] : blank(v) ? "blank" : String(v) + (f.unit ? " " + f.unit : ""); };
  const typed = (f, raw) => {
    if (raw === "") return null;
    if (f.type === "number") return Number(raw);
    const hit = optionsOf(f).find((o) => String(o[0]) === String(raw));
    return hit ? hit[0] : raw;
  };

  function field(f, value, tag) {
    const id = "pt-f" + (serial += 1), type = f.type || (f.options ? "choice" : "text"), opts = optionsOf(f);
    const at = 'data-pt-set="' + esc(f.id) + '"';
    const head = '<div class="pt-fieldhead"><' + (type === "choice" || type === "yesno" ? "span" : 'label for="' + id + '"') + ' class="pt-label" id="' + id + '-l">' + esc(f.label) + "</" + (type === "choice" || type === "yesno" ? "span" : "label") + '><span class="pt-ftag" data-pt-tag>' + esc(tag || "") + "</span></div>";
    let body;
    if (type === "choice" || type === "yesno")
      body = '<div class="pt-chips" role="group" aria-labelledby="' + id + '-l">' + opts.map((o) => '<button type="button" class="pt-chip" ' + at + ' value="' + esc(o[0]) + '" data-pt-key="set:' + esc(f.id) + ":" + esc(o[0]) + '" aria-pressed="' + (!blank(value) && String(value) === String(o[0])) + '">' + esc(o[1]) + "</button>").join("") + "</div>";
    else if (type === "select")
      body = '<select class="pt-input" id="' + id + '" ' + at + ' data-pt-key="set:' + esc(f.id) + '">' + (blank(value) ? '<option value="">Pick one</option>' : "") + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (String(value) === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") + "</select>";
    else
      body = '<div class="pt-unit"><input class="pt-input" id="' + id + '" type="' + (type === "number" ? "number" : "text") + '" ' + at + ' data-pt-key="set:' + esc(f.id) + '" value="' + esc(value) + '" autocomplete="off">' + (f.unit ? '<span class="pt-small">' + esc(f.unit) + "</span>" : "") + "</div>";
    return '<div class="pt-field" data-pt-field="' + esc(f.id) + '">' + head + body + "</div>";
  }

  function listen(m, set) {
    m.on("click", "button[data-pt-set]", (b) => set(b.dataset.ptSet, b.value, "pick"));
    m.on("input", "input[data-pt-set]", (i) => set(i.dataset.ptSet, i.value, "type"));
    m.on("change", "select[data-pt-set]", (i) => set(i.dataset.ptSet, i.value, "pick"));
    m.on("change", "input[data-pt-set]", (i) => set(i.dataset.ptSet, i.value, "done"));
  }

  function file(o) {
    const lines = String(o.code == null ? "" : o.code).split("\n");
    return '<div class="pt-file"><div class="pt-filehead"><span class="pt-path">' + esc(o.path) + "</span>" + (o.note ? "<span>" + esc(o.note) + "</span>" : "") + '</div><div class="pt-code">' +
      lines.map((l) => { const pad = l.length - l.trimStart().length; return '<div class="pt-codeline" style="--pt-in:' + pad + '">' + (marked(l.trimStart()) || "&nbsp;") + "</div>"; }).join("") +
      "</div></div>" + (o.foot ? '<div class="pt-foot">' + rich(o.foot) + "</div>" : "");
  }
  const rows = (list) => '<div class="pt-rows">' + list.map(([k, v, tone]) => '<div class="pt-row"><span class="pt-rowkey">' + esc(k) + '</span><span class="pt-rowval' + (tone ? " pt-" + esc(tone) : "") + '">' + marked(v) + "</span></div>").join("") + "</div>";

  function follow(el, o) {
    const m = mount(el, "follow", o.label || "Follow one item");
    const items = o.items, stations = o.stations;
    const byId = Object.fromEntries(stations.map((s) => [s.id, s]));
    const links = o.links || stations.slice(1).map((s, i) => [stations[i].id, s.id]);
    const col = {};
    const depth = (id, seen) => {
      if (id in col) return col[id];
      if (seen.includes(id)) return 0;
      const into = links.filter((l) => l[1] === id).map((l) => depth(l[0], seen.concat(id)) + 1);
      return (col[id] = byId[id].col != null ? byId[id].col : Math.max(0, ...into));
    };
    stations.forEach((s) => depth(s.id, []));
    const lane = (id) => byId[id].lane || 0;
    const states = {};
    let item = items.find((i) => i.id === o.item) || items[0];
    const pathOf = () => item.path || stations.map((s) => s.id);
    let at = pathOf().includes(o.station) ? o.station : pathOf()[0];
    const state = () => (states[item.id] = states[item.id] || Object.assign({}, item.state));

    m.root.innerHTML = (items.length > 1 ? pills(items, "item", item.id, o.pickLabel || "Item") : "") + '<div class="pt-about"></div><div class="pt-frame"><div class="pt-map">' + WIRES +
      stations.map((s) => '<button type="button" class="pt-node" data-pt-go="' + esc(s.id) + '">' + (s.icon ? '<span class="pt-ico" aria-hidden="true">' + s.icon + "</span>" : "") + '<span class="pt-nodename">' + esc(s.name) + "</span>" + (s.tag ? '<span class="pt-inlane">' + esc(s.tag) + "</span>" : "") + "</button>" + (s.tag ? '<span class="pt-lane" data-pt-lane="' + esc(s.id) + '">' + esc(s.tag) + "</span>" : "")).join("") +
      '</div><div class="pt-bar"><div class="pt-caption" aria-live="polite"></div><div class="pt-steps"><span class="pt-count"></span>' + button("Previous", 'data-pt-step="-1"') + button("Next", 'data-pt-step="1"', "pt-main") +
      '</div></div><div class="pt-stage"' + (o.minHeight ? ' style="--pt-min:' + Number(o.minHeight) + 'px"' : "") + '><div class="pt-body"></div><div class="pt-side"></div></div></div>' + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    const map = m.$(".pt-map"), svg = m.$(".pt-wires");
    const nodes = Object.fromEntries([...m.root.querySelectorAll("[data-pt-go]")].map((n) => [n.dataset.ptGo, n]));
    const tags = Object.fromEntries([...m.root.querySelectorAll("[data-pt-lane]")].map((n) => [n.dataset.ptLane, n]));

    function layout() {
      const W = map.clientWidth;
      if (!W) return;
      const all = Object.values(nodes), cols = Math.max(...Object.values(col)) + 1, lanes = Math.max(...stations.map((s) => lane(s.id))) + 1;
      map.dataset.wide = "";
      all.forEach((n) => { n.style.cssText = "width:max-content"; });
      const need = Math.max(...all.map((n) => n.offsetWidth)), gap = 36, H = 44;
      const wide = cols * need + (cols - 1) * gap <= W;
      if (!wide) delete map.dataset.wide;
      const place = {}, topPad = stations.some((s) => s.tag && !lane(s.id)) ? 22 : 0;
      const out = [];
      const path = pathOf(), here = path.indexOf(at);
      const cls = (a, b) => (b === at && path.includes(a) ? "pt-live" : path.includes(a) && path.includes(b) ? "" : "pt-off");
      if (wide) {
        const w = Math.min(190, (W - (cols - 1) * gap) / cols), pitch = cols > 1 ? (W - w) / (cols - 1) : 0;
        stations.forEach((s) => { place[s.id] = { l: Math.round(col[s.id] * pitch), t: topPad + lane(s.id) * 92, w }; });
        map.style.height = topPad + (lanes - 1) * 92 + H + (stations.some((s) => s.tag && lane(s.id)) ? 24 : 0) + (links.some(([a, b]) => lane(a) === lane(b) && col[b] - col[a] > 1) && lanes === 1 ? 28 : 0) + "px";
        const leaves = (id) => links.some(([a, b]) => a === id && lane(b) > lane(a));
        links.forEach(([a, b]) => {
          const p = place[a], q = place[b], pm = p.t + H / 2 + 0.5, qm = q.t + H / 2 + 0.5;
          const inX = q.l + (leaves(b) ? w - 18 : 18) + 0.5;
          if (lane(a) === lane(b) && col[b] - col[a] === 1) out.push([[[p.l + w + 8, pm], [q.l - 8, qm]], cls(a, b)]);
          else if (lane(b) > lane(a)) out.push([[[p.l + 18.5, p.t + H + 8], [p.l + 18.5, qm], [q.l - 8, qm]], cls(a, b)]);
          else if (lane(b) < lane(a)) out.push([[[p.l + w + 8, pm], [inX, pm], [inX, q.t + H + 8]], cls(a, b)]);
          else out.push([[[p.l + w - 18.5, p.t + H + 8], [p.l + w - 18.5, p.t + H + 26.5], [inX, p.t + H + 26.5], [inX, q.t + H + 8]], cls(a, b)]);
        });
      } else {
        const order = stations.map((s) => s.id), far = links.filter(([a, b]) => order.indexOf(b) - order.indexOf(a) !== 1);
        const gutter = far.length ? 10 + far.length * 12 : 0, pitch = H + 26;
        order.forEach((id, i) => { place[id] = { l: gutter, t: i * pitch, w: Math.min(W - gutter, 420) }; });
        map.style.height = (order.length - 1) * pitch + H + "px";
        links.forEach((l) => {
          const [a, b] = l, p = place[a], q = place[b], k = far.indexOf(l);
          if (k < 0) out.push([[[gutter + 18.5, p.t + H + 5], [gutter + 18.5, q.t - 5]], cls(a, b)]);
          else { const x = 4.5 + k * 12; out.push([[[gutter - 5, p.t + H / 2 + 7.5], [x, p.t + H / 2 + 7.5], [x, q.t + H / 2 - 7.5], [gutter - 5, q.t + H / 2 - 7.5]], cls(a, b)]); }
        });
      }
      stations.forEach((s) => {
        const p = place[s.id], n = nodes[s.id], i = path.indexOf(s.id);
        n.style.cssText = "left:" + p.l + "px;top:" + p.t + "px;width:" + p.w + "px";
        if (tags[s.id]) tags[s.id].style.cssText = "left:" + p.l + "px;top:" + (lane(s.id) ? p.t + H + 8 : 0) + "px";
        n.toggleAttribute("data-passed", i >= 0 && i < here);
        n.toggleAttribute("data-off", i < 0);
        n.setAttribute("aria-disabled", String(i < 0));
        if (s.id === at) n.setAttribute("aria-current", "step"); else n.removeAttribute("aria-current");
      });
      svg.innerHTML = out.sort((x, y) => (x[1] === "pt-live") - (y[1] === "pt-live")).map(([p, c]) => wire(p, c)).join("");
    }

    function ctx() { return { state: state(), item, station: at, refresh: paint }; }
    function side() {
      const s = byId[at], from = call(s.from, item, ctx()) || [], box = m.$(".pt-side");
      box.hidden = !from.length;
      m.$(".pt-stage").toggleAttribute("data-solo", !from.length);
      box.innerHTML = '<div class="pt-sidehead">' + esc(o.sideTitle || "Where each part comes from") + '</div><div class="pt-from">' + from.map(([k, v]) => '<div class="pt-fromrow"><span class="pt-fromkey">' + esc(k) + '</span><span class="pt-small">' + rich(v) + "</span></div>").join("") + "</div>" +
        (o.key === false || !m.$(".pt-body").querySelector(".pt-mark") ? "" : '<div class="pt-key"><mark class="pt-mark">highlight</mark> ' + esc(o.key || "came from an earlier station") + "</div>");
    }
    function paint(enter) {
      const s = byId[at], path = pathOf(), i = path.indexOf(at);
      press(m.root, "item", item.id);
      m.$(".pt-about").innerHTML = rich(item.about || "");
      m.$(".pt-about").hidden = !item.about;
      m.$(".pt-caption").innerHTML = '<b class="pt-b">' + esc(s.name) + ".</b> " + rich(call(s.text, item, ctx()) || "");
      m.$(".pt-count").textContent = i + 1 + " / " + path.length;
      m.$('[data-pt-step="-1"]').setAttribute("aria-disabled", String(i === 0));
      m.$('[data-pt-step="1"]').setAttribute("aria-disabled", String(i === path.length - 1));
      const body = m.$(".pt-body");
      keepFocus(body, () => fill(body, call(s.body, item, ctx())));
      if (enter === true && !calm()) { body.classList.remove("pt-enter"); void body.offsetWidth; body.classList.add("pt-enter"); }
      side();
      layout();
    }
    function go(id) {
      if (!pathOf().includes(id) || id === at) return;
      at = id;
      paint(true);
      if (o.onChange) o.onChange({ item: item.id, station: at });
    }
    function pick(id) {
      item = items.find((i) => i.id === id) || item;
      if (!pathOf().includes(at)) at = pathOf()[0];
      paint(true);
      if (o.onChange) o.onChange({ item: item.id, station: at });
    }
    m.on("click", "[data-pt-item]", (b) => pick(b.dataset.ptItem));
    m.on("click", "[data-pt-go]", (b) => go(b.dataset.ptGo));
    m.on("click", "[data-pt-step]", (b) => { const p = pathOf(); go(p[clamp(p.indexOf(at) + Number(b.dataset.ptStep), 0, p.length - 1)]); });
    m.on("keydown", "[data-pt-go]", (b, e) => {
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      const p = pathOf();
      go(p[clamp(p.indexOf(at) + by, 0, p.length - 1)]);
      nodes[at].focus();
    });
    listen(m, (key, value, how) => { state()[key] = value; if (how === "type") { side(); return; } if (how === "pick") paint(); });
    paint();
    m.resize(layout);
    return m.handle({ go, pick, get: () => ({ item: item.id, station: at, state: state() }) });
  }

  const TEST = {
    eq: (a, b) => String(a) === String(b), ne: (a, b) => String(a) !== String(b),
    gt: (a, b) => Number(a) > Number(b), lt: (a, b) => Number(a) < Number(b),
    gte: (a, b) => Number(a) >= Number(b), lte: (a, b) => Number(a) <= Number(b),
    in: (a, b) => b.some((x) => String(x) === String(a)),
  };
  const SIGN = { eq: "=", ne: "is not", gt: ">", lt: "<", gte: ">=", lte: "<=", in: "in" };

  function judge(rule, answers) {
    if (rule === undefined || rule === null || rule === true) return "true";
    if (rule === false) return "false";
    if (rule.op === "and" || rule.op === "or") {
      const got = rule.args.map((r) => judge(r, answers)), stop = rule.op === "and" ? "false" : "true";
      return got.includes(stop) ? stop : got.includes("unanswered") ? "unanswered" : rule.op === "and" ? "true" : "false";
    }
    if (rule.op === "not") { const got = judge(rule.args[0], answers); return got === "true" ? "false" : got === "false" ? "true" : got; }
    const value = typeof answers === "function" ? answers(rule.field) : answers[rule.field];
    if (rule.op === "exists") return blank(value) ? "false" : "true";
    if (!TEST[rule.op]) throw new Error("Pattern.judge: unknown op " + rule.op);
    return blank(value) ? "unanswered" : TEST[rule.op](value, rule.value) ? "true" : "false";
  }
  const leavesOf = (r) => (!r || typeof r !== "object" ? [] : r.args ? r.args.flatMap(leavesOf) : [r]);

  const MARKS = {
    done: '<svg class="pt-state pt-ok" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="currentColor"/><path d="M5 8.2l2 2 4-4.2" fill="none" stroke="var(--bg)" stroke-width="1.5"/></svg>',
    needed: '<svg class="pt-state pt-warn" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.8v4M8 10.6v.9" stroke="currentColor" stroke-width="1.5"/></svg>',
    optional: '<svg class="pt-state" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
    undecided: '<svg class="pt-state" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2.7"/></svg>',
    hidden: '<svg class="pt-state" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4 12l8-8" stroke="currentColor" stroke-width="1.3"/></svg>',
  };

  function playground(el, o) {
    const m = mount(el, "playground", o.label || "Try the rules");
    const fields = o.fields, byId = Object.fromEntries(fields.map((f) => [f.id, f]));
    const first = Object.assign({}, o.answers);
    let answers = Object.assign({}, first), selected = byId[o.selected] ? o.selected : (fields.find((f) => f.when) || fields[0]).id, cleared = [];
    const names = Object.assign({ form: "Form", tree: "Dependencies", rule: "Rule" }, o.titles);

    function shows(id, seen) {
      const f = byId[id];
      if (!f) return "true";
      if (seen.includes(id)) return "unanswered";
      return judge(f.when, (name) => visible(name, seen.concat(id)));
    }
    const visible = (id, seen) => (shows(id, seen || []) === "true" ? answers[id] : undefined);
    function status(f) {
      const vis = shows(f.id, []), need = vis === "true" && judge(f.required === undefined ? false : f.required, (n) => visible(n)) === "true";
      const has = vis === "true" && !blank(answers[f.id]);
      const word = vis === "false" ? "hidden" : vis === "unanswered" ? "undecided" : need ? "required" : "optional";
      return { vis, need, has, word, mark: vis === "false" ? "hidden" : vis === "unanswered" ? "undecided" : has ? "done" : need ? "needed" : "optional" };
    }

    const kids = {}, tops = [];
    const refs = (f) => [...new Set(leavesOf(f.when).map((l) => l.field))].filter((n) => byId[n] && n !== f.id);
    const under = (id, target, seen) => refs(byId[id]).slice(0, 1).some((p) => p === target || (!seen.includes(p) && under(p, target, seen.concat(p))));
    fields.forEach((f) => { const p = refs(f)[0]; if (p && !under(p, f.id, [p])) (kids[p] = kids[p] || []).push(f); else tops.push(f); });
    const clauseText = (l) => (l.op === "exists" ? "has an answer" : (SIGN[l.op] === "=" ? "is" : SIGN[l.op]) + " " + (Array.isArray(l.value) ? l.value.map((v) => labelOf(byId[l.field] || {}, v)).join(" or ") : labelOf(byId[l.field] || {}, l.value)));
    const branch = (f, parent) => {
      const also = refs(f).slice(1).map((n) => byId[n].label);
      const leaf = parent && leavesOf(f.when).find((l) => l.field === parent.id);
      return '<div class="pt-branch">' + (leaf ? '<span class="pt-edge">' + esc(clauseText(leaf)) + "</span>" : "") +
        '<button type="button" class="pt-treenode" data-pt-pick="' + esc(f.id) + '"><span data-pt-mark></span><span class="pt-treetext"><span class="pt-treename">' + esc(f.label) + '</span><span class="pt-treeid">' + esc(f.id) + (also.length ? '<span class="pt-also">, also reads ' + esc(also.join(", ")) + "</span>" : "") + '</span></span><span class="pt-small" data-pt-word></span></button>' +
        (kids[f.id] ? '<div class="pt-kids">' + kids[f.id].map((k) => branch(k, f)).join("") + "</div>" : "") + "</div>";
    };
    m.root.innerHTML = '<div class="pt-top"><span class="pt-tag">' + esc(o.tag || "Sample answers") + '</span><span class="pt-left" aria-live="polite"></span>' + button("Reset", "data-pt-reset") + '</div><div class="pt-frame"><div class="pt-duo"><div class="pt-pane"><div class="pt-cap">' + esc(names.form) + '</div><div class="pt-form">' + fields.map((f) => field(f, answers[f.id])).join("") + '</div><div class="pt-foot" data-pt-away></div></div><div class="pt-pane"><div class="pt-cap">' + esc(names.tree) + '</div><div class="pt-tree">' + WIRES + tops.map((f) => branch(f)).join("") + '</div></div></div><div class="pt-pane pt-rulepane"></div></div>' + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    const tree = m.$(".pt-tree"), nodes = Object.fromEntries([...m.root.querySelectorAll("[data-pt-pick]")].map((n) => [n.dataset.ptPick, n]));

    function ruleRows(r, depth, tail) {
      if (!r || typeof r !== "object") return [];
      const mark = judge(r, (n) => visible(n));
      const line = (text, sub) => '<div class="pt-clause"><span class="pt-verdict pt-v-' + mark + '">' + mark + '</span><span class="pt-clausetext" style="--pt-d:' + depth + '">' + text + (sub ? '<span class="pt-why">' + esc(sub) + "</span>" : "") + "</span></div>";
      if (r.args) return [line('<span class="pt-op">' + { and: "all of", or: "any of", not: "not" }[r.op] + "</span>")].concat(r.args.flatMap((a) => ruleRows(a, depth + 1)));
      const f = byId[r.field], gone = f && shows(r.field, []) !== "true";
      const value = r.op === "exists" ? "exists" : SIGN[r.op] + " " + JSON.stringify(r.value);
      return [line(esc(r.field) + " " + esc(value), gone ? f.label + " is not on the form, so it counts as blank" : f ? "now " + labelOf(f, visible(r.field)) : "not a field here")];
    }
    function paintRule() {
      const f = byId[selected], s = status(f);
      const part = (title, r) => (r && typeof r === "object" ? '<div class="pt-rulename">' + title + '</div><div class="pt-rule">' + ruleRows(r, 0).join("") + "</div>" : "");
      const say = { "true": "The form shows it.", "false": "The form hides it.", unanswered: "The rule has no result yet, so the form does not show it." }[s.vis];
      m.$(".pt-rulepane").innerHTML = '<div class="pt-cap">' + esc(names.rule) + '</div><div class="pt-rulehead">' + MARKS[s.mark] + '<span class="pt-strong">' + esc(f.label) + '</span><span class="pt-c">' + esc(f.id) + "</span></div>" +
        (part("show when", f.when) + part("required when", f.required) || '<div class="pt-small">No rule. The form always shows it.</div>') + '<div class="pt-say"><b class="pt-b">' + say + "</b> " + (s.vis !== "true" ? "It is not required now." : s.need ? "It is required." : "It is optional.") + "</div>";
    }
    function wires() {
      const W = tree.clientWidth;
      if (!W) return;
      const depth = (list) => list.reduce((d, f) => Math.max(d, kids[f.id] ? 1 + depth(kids[f.id]) : 0), 0);
      tree.toggleAttribute("data-wide", W - depth(tops) * 140 >= 230);
      const out = [];
      Object.entries(kids).forEach(([p, list]) => list.forEach((k) => {
        const a = boxIn(nodes[p], tree), b = boxIn(nodes[k.id], tree), leaf = leavesOf(k.when).find((l) => l.field === p);
        const x = a.l + 20.5, mark = judge(leaf, (n) => visible(n));
        out.push([[[x, a.b + 6], [x, b.m], [b.l - 8, b.m]], "pt-w-" + mark + (selected === k.id ? " pt-live" : "")]);
      }));
      m.$(".pt-wires").innerHTML = out.sort((a, b) => a[1].includes("live") - b[1].includes("live")).map(([p, c]) => wire(p, c)).join("");
    }
    function paint() {
      let need = 0, left = 0, away = 0;
      fields.forEach((f) => {
        const s = status(f), box = [...m.root.querySelectorAll("[data-pt-field]")].find((b) => b.dataset.ptField === f.id), n = nodes[f.id];
        if (s.need) { need += 1; if (!s.has) left += 1; }
        if (s.vis !== "true") away += 1;
        box.hidden = s.vis !== "true";
        box.toggleAttribute("data-on", selected === f.id);
        const tag = box.querySelector("[data-pt-tag]");
        tag.textContent = s.need ? (s.has ? "required, answered" : "required") : "optional";
        tag.className = "pt-ftag" + (s.need ? (s.has ? " pt-ok" : " pt-warn") : "");
        box.querySelectorAll(".pt-chip").forEach((c) => c.setAttribute("aria-pressed", String(!blank(answers[f.id]) && c.value === String(answers[f.id]))));
        const input = box.querySelector(".pt-input");
        if (input && input !== document.activeElement) input.value = blank(answers[f.id]) ? "" : answers[f.id];
        n.dataset.is = s.word;
        n.setAttribute("aria-pressed", String(selected === f.id));
        n.querySelector("[data-pt-mark]").innerHTML = MARKS[s.mark];
        n.querySelector("[data-pt-word]").textContent = s.word;
      });
      m.$(".pt-left").innerHTML = '<b class="pt-b">' + left + "</b> of " + need + " required answers left";
      m.$("[data-pt-away]").textContent = (away ? away + (away === 1 ? " field does" : " fields do") + " not show now." : "The form shows every field.") + (cleared.length ? " Cleared: " + cleared.join(", ") + "." : "");
      paintRule();
      wires();
    }
    function set(id, value) {
      if (!byId[id]) return;
      answers[id] = value;
      cleared = [];
      if (o.hidden === "clear") fields.forEach((f) => { if (!blank(answers[f.id]) && shows(f.id, []) === "false") { cleared.push(f.label + " (" + labelOf(f, answers[f.id]) + ")"); answers[f.id] = null; } });
      paint();
      if (o.onChange) o.onChange(Object.assign({}, answers));
    }
    listen(m, (id, raw, how) => { if (how !== "done") set(id, typed(byId[id], raw)); });
    m.on("focusin", "[data-pt-field]", (b) => { if (selected !== b.dataset.ptField) { selected = b.dataset.ptField; paint(); } });
    m.on("click", "[data-pt-pick]", (b) => { selected = b.dataset.ptPick; paint(); });
    m.on("click", "[data-pt-reset]", () => { answers = Object.assign({}, first); cleared = []; paint(); if (o.onChange) o.onChange(Object.assign({}, answers)); });
    paint();
    m.resize(wires);
    return m.handle({ set, select(id) { if (byId[id]) { selected = id; paint(); } }, get: () => ({ answers: Object.assign({}, answers), selected, status: Object.fromEntries(fields.map((f) => [f.id, status(f).word])) }) });
  }

  function linked(el, o) {
    const m = mount(el, "linked", o.label || "Linked panes");
    const source = o.panes.find((p) => p.edit), start = source ? source.items.slice() : [];
    let order = start.slice(), off = new Set(o.off || []), picked = o.selected || null, hover = null;
    const active = () => order.filter((i) => !off.has(i.id));
    const listOf = (p) => (p === source ? order : call(p.items, { active: active(), off: [...off], order }) || []);
    const keysOf = (i) => [].concat(i.keys || i.key || i.id);
    if (!picked) picked = keysOf(listOf(o.panes[0])[0] || { id: "" })[0];

    m.root.innerHTML = '<div class="pt-top"><span class="pt-small" data-pt-say aria-live="polite"></span>' + (source ? button("Reset", "data-pt-reset") : "") + '</div><div class="pt-panes" style="--pt-cols:' + o.panes.map((p) => "minmax(0," + (Number(p.width) || 1) + "fr)").join(" ") + '">' + WIRES + o.panes.map((p, i) => '<div class="pt-linkpane" data-pt-pane="' + i + '"></div>').join("") + "</div>" + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    const stage = m.$(".pt-panes"), panes = [...m.root.querySelectorAll("[data-pt-pane]")];

    const itemHtml = (p, pi, i, n, list) => {
      const isOff = p === source && off.has(i.id), key = pi + ":" + i.id;
      const tools = p !== source ? "" : '<span class="pt-tools">' + (p.edit === "switch" ? "" : [["-1", "up", n === 0, "M8 12.5v-9M4.5 7L8 3.5 11.5 7"], ["1", "down", n === list.length - 1, "M8 3.5v9M4.5 9L8 12.5 11.5 9"]].map(([by, name, end, d]) => '<button type="button" class="pt-move" data-pt-move="' + by + '" data-pt-id="' + esc(i.id) + '" data-pt-key="' + name + esc(i.id) + '" aria-disabled="' + end + '" aria-label="Move ' + esc(i.title) + " " + name + '"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="' + d + '"/></svg></button>').join("")) +
        (p.edit === "order" ? "" : '<button type="button" class="pt-switch" role="switch" aria-checked="' + !isOff + '" data-pt-flip="' + esc(i.id) + '" data-pt-key="flip' + esc(i.id) + '" aria-label="' + esc(i.title) + '"></button>') + "</span>";
      return '<div class="pt-item" data-pt-item="' + esc(keysOf(i).join("|")) + '"' + (isOff ? " data-off" : "") + '><div class="pt-itemhead"><button type="button" class="pt-itemname" data-pt-link="' + esc(keysOf(i)[0]) + '" data-pt-key="link' + esc(key) + '">' + esc(i.title) + "</button>" + tools + "</div>" +
        (i.meta ? '<div class="pt-small">' + rich(i.meta) + "</div>" : "") + (i.code ? '<div class="pt-itemcode">' + marked(i.code) + "</div>" : "") + (i.html || "") + '<div class="pt-jumps"></div></div>';
    };
    function draw() {
      keepFocus(m.root, () => o.panes.forEach((p, pi) => {
        const list = listOf(p);
        panes[pi].innerHTML = '<div class="pt-panehead"><span class="pt-panetitle">' + (p.icon ? '<span class="pt-ico" aria-hidden="true">' + p.icon + "</span>" : "") + esc(p.title) + "</span>" + (p.note ? '<span class="pt-small">' + rich(p.note) + "</span>" : "") + "</div>" + list.map((i, n) => itemHtml(p, pi, i, n, list)).join("") + '<div class="pt-none" hidden>' + esc(p.empty || "Nothing here for this item") + "</div>";
      }));
      light();
    }
    const hits = (pi, key) => [...panes[pi].querySelectorAll(".pt-item")].filter((n) => n.dataset.ptItem.split("|").includes(key) && !n.hasAttribute("data-off"));
    function light() {
      const key = hover || picked, wide = o.panes.length > 2 ? 700 : 560;
      m.root.toggleAttribute("data-wide", m.root.clientWidth >= wide);
      const found = panes.map((p, i) => hits(i, key)), counts = [];
      panes.forEach((p, i) => {
        p.querySelectorAll(".pt-item").forEach((n) => {
          const on = n.dataset.ptItem.split("|").includes(key);
          n.toggleAttribute("data-lit", on);
          n.querySelector(".pt-itemname").setAttribute("aria-pressed", String(on));
          n.querySelector(".pt-jumps").innerHTML = on ? panes.map((q, j) => (j !== i && found[j].length ? '<button type="button" class="pt-jump" data-pt-jump="' + j + '" data-pt-key="jump' + i + j + '">See it in ' + esc(o.panes[j].title) + "</button>" : "")).join("") : "";
        });
        p.querySelector(".pt-none").hidden = found[i].length > 0;
        counts.push(found[i].length + " in " + o.panes[i].title);
      });
      m.$("[data-pt-say]").textContent = counts.join(", ");
      const out = [];
      if (m.root.hasAttribute("data-wide")) for (let i = 0; i < panes.length - 1; i += 1) {
        const left = found[i], right = found[i + 1];
        const y = (n) => { const b = boxIn(n, stage); return b.t + Math.min(Math.round(b.h / 2), 24) + 0.5; };
        const x1 = boxIn(panes[i], stage).r + 6, x2 = boxIn(panes[i + 1], stage).l - 6, mid = Math.round((x1 + x2) / 2) + 0.5;
        const link = (a, b) => out.push(wire(Math.abs(y(a) - y(b)) < 10 ? [[x1, y(a)], [x2, y(a)]] : [[x1, y(a)], [mid, y(a)], [mid, y(b)], [x2, y(b)]], "pt-live"));
        if (left.length && right.length) { right.forEach((b) => link(left[0], b)); left.slice(1).forEach((a) => link(a, right[0])); }
      }
      m.$(".pt-wires").innerHTML = out.join("");
    }
    const tell = () => o.onChange && o.onChange({ selected: picked, active: active().map((i) => i.id) });
    m.on("click", ".pt-item", (n, e) => {
      if (e.target.closest(".pt-tools,.pt-jump,a,input,select,textarea")) return;
      picked = n.dataset.ptItem.split("|")[0]; hover = null; light(); tell();
    });
    m.on("mousemove", ".pt-item", (n) => { const k = n.dataset.ptItem.split("|")[0]; if (k !== hover) { hover = k; light(); } });
    stage.addEventListener("mouseleave", () => { hover = null; light(); });
    m.on("focusin", ".pt-item", () => { if (hover) { hover = null; light(); } });
    m.on("click", "[data-pt-flip]", (b) => { const id = b.dataset.ptFlip; if (off.has(id)) off.delete(id); else off.add(id); picked = keysOf(order.find((i) => i.id === id))[0]; hover = null; draw(); tell(); });
    m.on("click", "[data-pt-move]", (b) => {
      const from = order.findIndex((i) => i.id === b.dataset.ptId), to = from + Number(b.dataset.ptMove);
      if (to < 0 || to >= order.length) return;
      order.splice(to, 0, order.splice(from, 1)[0]);
      picked = keysOf(order[to])[0]; hover = null;
      draw(); tell();
    });
    m.on("click", "[data-pt-jump]", (b) => {
      const target = hits(Number(b.dataset.ptJump), b.closest(".pt-item").hasAttribute("data-lit") && hover || picked)[0];
      if (target) { target.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }); target.querySelector(".pt-itemname").focus({ preventScroll: true }); }
    });
    m.on("click", "[data-pt-reset]", () => { order = start.slice(); off = new Set(o.off || []); draw(); tell(); });
    draw();
    m.resize(light);
    return m.handle({ select(key) { picked = key; hover = null; light(); }, get: () => ({ selected: picked, active: active().map((i) => i.id) }) });
  }

  function simulate(el, o) {
    const m = mount(el, "simulate", o.label || "Simulation");
    const fields = o.fields || [], stages = o.stages, wait = o.debounce == null ? 1000 : o.debounce, factor = o.slow || 5;
    const outcomes = [{ id: "ok", label: "Accept" }].concat(o.refusals || []);
    const values = {};
    fields.forEach((f) => { values[f.id] = f.value === undefined ? null : f.value; });
    const initial = Object.assign({}, values);
    let stored, sent, before, outcome, phase, at, started, length, timer, frame, again, slow = false;
    const diff = (now, was) => fields.filter((f) => String(now[f.id]) !== String(was[f.id])).map((f) => ({ id: f.id, label: f.label, from: was[f.id], to: now[f.id] }));

    m.root.innerHTML = '<div class="pt-top">' + (outcomes.length > 1 ? pills(outcomes, "outcome", "ok", "Outcome") : "") + '<button type="button" class="pt-toggle" role="switch" aria-checked="false" data-pt-slow><span class="pt-knob"></span>Slow time, ' + factor + "x</button>" + button(esc(o.runLabel || "Send again"), "data-pt-run") + button("Reset", "data-pt-reset") + '<span class="pt-tag pt-push">Simulation</span></div><div class="pt-flow">' + WIRES +
      '<div class="pt-card" data-pt-card="0"><div class="pt-cardhead"><span class="pt-strong">' + (o.icon ? '<span class="pt-ico" aria-hidden="true">' + o.icon + "</span>" : "") + esc(o.title || "Change something") + '</span></div><div class="pt-alert" role="alert" hidden></div><div class="pt-form">' + fields.map((f) => field(f, values[f.id])).join("") + '</div><div class="pt-timer"><div class="pt-track"><span></span></div><div class="pt-timerow"><span data-pt-phase aria-live="polite"></span><span class="pt-count" data-pt-clock></span></div></div></div>' +
      stages.map((s, i) => '<div class="pt-card" data-pt-card="' + (i + 1) + '"><div class="pt-cardhead"><span class="pt-strong">' + (s.icon ? '<span class="pt-ico" aria-hidden="true">' + s.icon + "</span>" : "") + esc(s.name) + '</span><span class="pt-tag" data-pt-status></span></div><div class="pt-cardbody"></div></div>').join("") + "</div>" + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    const flow = m.$(".pt-flow"), cards = [...m.root.querySelectorAll("[data-pt-card]")];

    const statusOf = (i) => {
      if (phase === "done") return "done";
      if (phase === "refused") return i < at ? "done" : i === at ? "refused" : "skipped";
      if (phase === "running") return i < at ? "done" : i === at ? "running" : "waiting";
      return "waiting";
    };
    const WORD = { done: "Done", refused: "Refused", skipped: "Not reached", running: "Running", waiting: "Waiting" };
    const TONE = { done: " pt-t-ok", refused: " pt-t-crit", running: " pt-t-hot", skipped: "", waiting: "" };
    const refusal = () => outcomes.find((x) => x.id === outcome);
    const context = () => ({ values: Object.assign({}, phase === "waiting" ? values : sent), before, changes: diff(phase === "waiting" ? values : sent, before), stored, outcome, phase });

    function paint() {
      const c = context();
      m.root.dataset.phase = phase;
      press(m.root, "outcome", outcome);
      fields.forEach((f, i) => cards[0].querySelectorAll(".pt-field")[i].querySelectorAll(".pt-chip").forEach((b) => b.setAttribute("aria-pressed", String(b.value === String(values[f.id])))));
      stages.forEach((s, i) => {
        const st = statusOf(i), card = cards[i + 1], tag = card.querySelector("[data-pt-status]");
        card.dataset.is = st;
        tag.textContent = WORD[st];
        tag.className = "pt-tag" + TONE[st];
        const message = st === "refused" ? '<div class="pt-alert">' + rich(call(refusal().message, c)) + "</div>" : "";
        const body = card.querySelector(".pt-cardbody"), got = st === "waiting" || st === "skipped" ? call(s.idle, c) || '<div class="pt-small">' + (st === "skipped" ? "The refusal stopped the run before this step." : "No request yet.") + "</div>" : call(s.body, c, st);
        if (got instanceof Node) { fill(body, got); if (message) body.insertAdjacentHTML("afterbegin", message); } else body.innerHTML = message + (got || "");
      });
      const alert = m.$(".pt-alert");
      alert.hidden = phase !== "refused";
      alert.innerHTML = phase === "refused" ? rich(call(refusal().back, c) || "The change was refused. The stored value stays the same.") : "";
      m.$("[data-pt-phase]").textContent = phase === "waiting" ? o.waitLabel || "Waiting for you to stop" : phase === "running" ? stages[at].name + (again ? ", another change waits" : "") : phase === "done" ? "Done" : "Refused";
      tick();
      layout();
    }
    function tick() {
      cancelAnimationFrame(frame);
      const live = phase === "waiting" || phase === "running", part = live ? clamp((performance.now() - started) / length, 0, 1) : phase === "done" ? 1 : 0;
      m.$(".pt-track span").style.transform = "scaleX(" + (calm() && live ? 0 : part) + ")";
      const real = length / (slow ? factor : 1);
      m.$("[data-pt-clock]").textContent = live ? Math.round(part * real / 10) * 10 + " / " + real + " ms" : "";
      if (live) frame = requestAnimationFrame(tick);
    }
    function later(ms, next) {
      clearTimeout(timer);
      started = performance.now();
      length = Math.max(1, ms * (slow ? factor : 1));
      timer = setTimeout(next, length);
    }
    function edited() {
      if (phase === "running") { again = true; paint(); return; }
      phase = "waiting"; before = Object.assign({}, stored);
      later(wait, send);
      paint();
    }
    function send() {
      sent = Object.assign({}, values); before = Object.assign({}, stored); again = false; phase = "running"; at = 0;
      enter();
    }
    function replay() {
      clearTimeout(timer);
      if (!diff(values, stored).length) stored = Object.assign({}, before);
      send();
    }
    function enter() { later(stages[at].ms == null ? 500 : stages[at].ms, leave); paint(); }
    function leave() {
      const no = refusal();
      if (no && no.at === stages[at].id) { phase = "refused"; paint(); finish(); return; }
      if (at < stages.length - 1) { at += 1; enter(); return; }
      stored = Object.assign({}, sent); phase = "done"; paint(); finish();
    }
    function finish() {
      if (o.onChange) o.onChange({ phase, stored: Object.assign({}, stored), outcome });
      if (again) edited();
    }
    function reset() {
      clearTimeout(timer);
      Object.assign(values, initial);
      stored = Object.assign({}, initial); before = Object.assign({}, initial, o.before); sent = Object.assign({}, initial);
      outcome = "ok"; again = false; phase = "done"; at = stages.length - 1; started = 0; length = 1;
      cards[0].querySelectorAll(".pt-input").forEach((i) => { i.value = blank(values[i.dataset.ptSet]) ? "" : values[i.dataset.ptSet]; });
      paint();
    }
    function layout() {
      const W = flow.clientWidth;
      if (!W) return;
      const n = cards.length, fit = clamp(Math.floor((W + 44) / ((o.cardWidth || 200) + 44)), 1, n), per = Math.ceil(n / Math.ceil(n / fit));
      flow.style.setProperty("--pt-per", per);
      const oneRow = per === n && n > 1, back = phase === "refused";
      flow.style.paddingBottom = oneRow && outcomes.length > 1 ? "34px" : "0";
      const box = cards.map((c) => boxIn(c, flow)), out = [];
      for (let i = 0; i < n - 1; i += 1) {
        const a = box[i], b = box[i + 1], st = statusOf(i), cls = st === "done" || st === "running" ? "pt-live" : st === "refused" ? "pt-bad" : "";
        if (Math.floor(i / per) === Math.floor((i + 1) / per)) out.push(wire([[a.r + 8, a.t + 30.5], [b.l - 8, a.t + 30.5]], cls));
        else { const mid = Math.round((Math.max(...box.slice(i - (i % per), i + 1).map((x) => x.b)) + b.t) / 2) + 0.5; out.push(wire(per === 1 ? [[a.l + 24.5, a.b + 6], [a.l + 24.5, b.t - 6]] : [[a.l + 24.5, a.b + 6], [a.l + 24.5, mid], [b.l + 24.5, mid], [b.l + 24.5, b.t - 6]], cls)); }
      }
      if (back && oneRow) { const a = box[at + 1], b = box[0], y = Math.max(a.b, b.b) + 24.5; out.push(wire([[a.l + 24.5, a.b + 6], [a.l + 24.5, y], [b.l + 24.5, y], [b.l + 24.5, b.b + 6]], "pt-bad")); }
      m.$(".pt-wires").innerHTML = out.join("");
    }
    listen(m, (id, raw, how) => {
      const f = fields.find((x) => x.id === id);
      if (!f || how === "done") return;
      const v = typed(f, raw);
      if (String(v) === String(values[id])) return;
      values[id] = v;
      edited();
    });
    m.on("click", "[data-pt-outcome]", (b) => { outcome = b.dataset.ptOutcome; if (phase === "running" || phase === "waiting") paint(); else replay(); });
    m.on("click", "[data-pt-slow]", (b) => {
      slow = !slow;
      b.setAttribute("aria-checked", String(slow));
      if (phase !== "waiting" && phase !== "running") return;
      const part = clamp((performance.now() - started) / length, 0, 1), next = phase === "waiting" ? send : leave;
      later(phase === "waiting" ? wait : stages[at].ms == null ? 500 : stages[at].ms, next);
      clearTimeout(timer);
      started = performance.now() - part * length;
      timer = setTimeout(next, (1 - part) * length);
    });
    m.on("click", "[data-pt-run]", () => { if (phase !== "running") replay(); });
    m.on("click", "[data-pt-reset]", reset);
    m.undo.push(() => { clearTimeout(timer); cancelAnimationFrame(frame); });
    reset();
    m.resize(layout);
    return m.handle({ reset, get: () => ({ phase, stage: stages[at].id, values: Object.assign({}, values), stored: Object.assign({}, stored), outcome }) });
  }

  function compare(el, o) {
    const m = mount(el, "compare", o.label || "Compare");
    const slider = o.mode === "slider", sides = [["before", o.before], ["after", o.after]];
    let show = o.start || (slider ? 50 : "both");
    const list = [{ id: "before", label: o.before.label || "Before" }, { id: "after", label: o.after.label || "After" }, { id: "both", label: "Both" }];
    m.root.innerHTML = (slider ? "" : '<div class="pt-top">' + pills(list, "view", show, "Version") + "</div>") + '<div class="pt-frame"><div class="pt-sides"' + (slider ? " data-slider" : "") + ">" +
      sides.map(([id, s], i) => '<div class="pt-sidebox" data-pt-side="' + id + '"><div class="pt-cap">' + esc(list[i].label) + '</div><div class="pt-sidebody"></div></div>').join("") + (slider ? '<div class="pt-cut" aria-hidden="true"></div>' : "") + "</div>" +
      (slider ? '<div class="pt-bar"><span class="pt-small">' + esc(list[0].label) + '</span><input class="pt-range" type="range" min="0" max="100" value="' + Number(show) + '" aria-label="Show more of ' + esc(list[0].label) + '"><span class="pt-small">' + esc(list[1].label) + "</span></div>" : "") +
      (o.changes ? '<div class="pt-changes">' + o.changes.map((c) => '<div class="pt-change">' + rich(c) + "</div>").join("") + "</div>" : "") + "</div>";
    sides.forEach(([id, s]) => fill(m.$('[data-pt-side="' + id + '"] .pt-sidebody'), call(s.html)));
    const area = m.$(".pt-sides");
    function set(v) {
      show = v;
      if (slider) { show = clamp(Number(v), 0, 100); area.style.setProperty("--pt-cut", show + "%"); m.$(".pt-range").value = show; }
      else { press(m.root, "view", v); area.dataset.show = v; }
      if (o.onChange) o.onChange(show);
    }
    m.on("click", "[data-pt-view]", (b) => set(b.dataset.ptView));
    if (slider) {
      m.on("input", ".pt-range", (r) => set(r.value));
      const drag = (e) => { const r = area.getBoundingClientRect(); set(Math.round((e.clientX - r.left) / r.width * 100)); };
      area.addEventListener("pointerdown", (e) => { if (e.button) return; area.setPointerCapture(e.pointerId); drag(e); });
      area.addEventListener("pointermove", (e) => { if (area.hasPointerCapture(e.pointerId)) drag(e); });
    }
    set(show);
    return m.handle({ set, get: () => show });
  }

  function scrubber(el, o) {
    const m = mount(el, "scrubber", o.label || "Steps over time");
    const frames = o.frames, last = frames.length - 1;
    let at = clamp(o.start || 0, 0, last), timer = null;
    m.root.innerHTML = '<div class="pt-frame"><div class="pt-screen"' + (o.minHeight ? ' style="--pt-min:' + Number(o.minHeight) + 'px"' : "") + '></div><div class="pt-bar pt-scrub"><div class="pt-caption"></div><div class="pt-steps"><span class="pt-count"></span>' + button("Previous", 'data-pt-step="-1"') + button("Next", 'data-pt-step="1"') + button("Play", "data-pt-play", "pt-main pt-play") + '</div></div><div class="pt-ruler"><input class="pt-range" type="range" min="0" max="' + last + '" step="1" aria-label="' + esc(o.rangeLabel || "Step") + '"><div class="pt-ends"><span>' + esc(frames[0].at || frames[0].label) + "</span><span>" + esc(frames[last].at || frames[last].label) + "</span></div></div></div>" + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    function go(i) {
      at = clamp(Number(i), 0, last);
      const f = frames[at];
      fill(m.$(".pt-screen"), o.render(f, at, frames[at - 1] || null));
      m.$(".pt-caption").innerHTML = (f.at ? '<span class="pt-c">' + esc(f.at) + "</span> " : "") + '<b class="pt-b">' + esc(f.label) + ".</b> " + rich(f.text || "");
      m.$(".pt-count").textContent = at + 1 + " / " + frames.length;
      const range = m.$(".pt-range");
      range.value = at;
      range.setAttribute("aria-valuetext", (f.at ? f.at + ", " : "") + f.label);
      m.$('[data-pt-step="-1"]').setAttribute("aria-disabled", String(at === 0));
      m.$('[data-pt-step="1"]').setAttribute("aria-disabled", String(at === last));
      if (o.onChange) o.onChange(at);
    }
    function pause() { clearInterval(timer); timer = null; m.$("[data-pt-play]").textContent = "Play"; m.$(".pt-caption").setAttribute("aria-live", "polite"); }
    function play() {
      if (timer) return;
      m.$(".pt-caption").setAttribute("aria-live", "off");
      m.$("[data-pt-play]").textContent = "Pause";
      go(at === last ? 0 : at + 1);
      if (at === last) { pause(); return; }
      timer = setInterval(() => { if (at < last) go(at + 1); if (at === last) { if (o.loop) at = -1; else pause(); } }, o.every || 1200);
    }
    m.on("click", "[data-pt-step]", (b) => { pause(); go(at + Number(b.dataset.ptStep)); });
    m.on("click", "[data-pt-play]", () => (timer ? pause() : play()));
    m.on("input", ".pt-range", (r) => { pause(); go(r.value); });
    m.undo.push(() => clearInterval(timer));
    go(at); pause();
    return m.handle({ go(i) { pause(); go(i); }, play, pause, get: () => ({ frame: at, playing: !!timer }) });
  }

  function whatif(el, o) {
    const m = mount(el, "whatif", o.label || "What if");
    const base = Object.fromEntries(o.inputs.map((i) => [i.id, i.value])), values = Object.assign({}, base), c = o.chart;
    const show = (def, v) => (def.format ? def.format(v) : (Number.isFinite(v) ? Math.round(v * 100) / 100 : "none") + (def.unit ? " " + def.unit : ""));
    const xDef = c && o.inputs.find((i) => i.id === c.x), yDef = c && o.outputs.find((i) => i.id === c.y);
    m.root.innerHTML = '<div class="pt-top">' + (o.presets ? pills(o.presets.map((p, i) => ({ id: String(i), label: p.label })), "preset", "", "Example") : "") + button("Reset", "data-pt-reset") + '</div><div class="pt-frame"><div class="pt-duo"><div class="pt-pane pt-form">' +
      o.inputs.map((i) => { const id = "pt-r" + (serial += 1); return '<div class="pt-slide"><div class="pt-fieldhead"><label class="pt-label" for="' + id + '">' + esc(i.label) + '</label><span class="pt-num" data-pt-val="' + esc(i.id) + '"></span></div><input class="pt-range" id="' + id + '" type="range" data-pt-in="' + esc(i.id) + '" min="' + i.min + '" max="' + i.max + '" step="' + (i.step || 1) + '" value="' + i.value + '"></div>'; }).join("") + (o.formula ? '<div class="pt-formula">' + esc(o.formula) + "</div>" : "") +
      '</div><div class="pt-pane"><div class="pt-outs" aria-live="polite">' + o.outputs.map((x) => '<div class="pt-out"><span class="pt-small">' + esc(x.label) + '</span><span class="pt-big" data-pt-out="' + esc(x.id) + '"></span><span class="pt-small" data-pt-delta="' + esc(x.id) + '"></span></div>').join("") + "</div>" +
      (c ? '<div class="pt-chart"><div class="pt-charthead"><span>' + esc(c.label || yDef.label + " by " + xDef.label.toLowerCase()) + '</span><span class="pt-legend"><i class="pt-key1"></i>now<i class="pt-key2"></i>start' + (c.limit ? '<i class="pt-key3"></i>' + esc(c.limit.label) : "") + '</span></div><div class="pt-plot"><span class="pt-ymax"></span><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg><span class="pt-dot" aria-hidden="true"></span></div><div class="pt-ends"><span>' + esc(show(xDef, xDef.min)) + "</span><span>" + esc(show(xDef, xDef.max)) + "</span></div></div>" : "") + "</div></div></div>" + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    const first = o.compute(Object.assign({}, base));
    const curve = (vals) => { const n = 60, out = []; for (let i = 0; i <= n; i += 1) { const x = xDef.min + (xDef.max - xDef.min) * i / n; out.push([i / n * 100, o.compute(Object.assign({}, vals, { [c.x]: x }))[c.y]]); } return out; };
    function chart(now) {
      const mine = curve(values), start = curve(base), ys = mine.concat(start).map((p) => p[1]).concat(now[c.y], c.limit ? c.limit.value : []).filter(Number.isFinite);
      const lo = Math.min(0, ...ys), hi = (Math.max(...ys) || 1) * 1.06, y = (v) => 100 - (v - lo) / (hi - lo) * 100;
      const line = (pts, cls) => { let pen = "M"; return '<path class="' + cls + '" d="' + pts.map((p) => { if (!Number.isFinite(p[1])) { pen = "M"; return ""; } const s = pen + p[0].toFixed(2) + " " + y(p[1]).toFixed(2); pen = "L"; return s; }).join("") + '"/>'; };
      m.$(".pt-plot svg").innerHTML = '<path class="pt-axis" d="M0 ' + y(0) + 'H100"/>' + (c.limit ? '<path class="pt-limitline" d="M0 ' + y(c.limit.value) + 'H100"/>' : "") + line(start, "pt-curve0") + line(mine, "pt-curve");
      m.$(".pt-ymax").textContent = show(yDef, Math.max(...ys));
      const dot = m.$(".pt-dot"), ok = Number.isFinite(now[c.y]);
      dot.hidden = !ok;
      if (ok) { dot.style.left = (values[c.x] - xDef.min) / (xDef.max - xDef.min) * 100 + "%"; dot.style.top = y(now[c.y]) + "%"; }
    }
    function paint() {
      const now = o.compute(Object.assign({}, values));
      o.inputs.forEach((i) => {
        m.root.querySelectorAll("[data-pt-in]").forEach((r) => { if (r.dataset.ptIn === i.id) { r.value = values[i.id]; r.setAttribute("aria-valuetext", show(i, values[i.id])); } });
        m.root.querySelectorAll("[data-pt-val]").forEach((r) => { if (r.dataset.ptVal === i.id) r.textContent = show(i, values[i.id]); });
      });
      const outs = m.root.querySelectorAll("[data-pt-out]"), deltas = m.root.querySelectorAll("[data-pt-delta]");
      o.outputs.forEach((x, i) => {
        const v = now[x.id], d = v - first[x.id], tone = call(x.tone, v, values);
        outs[i].textContent = show(x, v);
        outs[i].className = "pt-big" + (tone ? " pt-" + tone : "");
        deltas[i].textContent = !Number.isFinite(d) || Math.abs(d) < 1e-9 ? "same as start" : (d > 0 ? "+" : "-") + show(x, Math.abs(d)) + " from start";
      });
      (o.presets || []).forEach((p, i) => m.root.querySelectorAll("[data-pt-preset]")[i].setAttribute("aria-pressed", String(o.inputs.every((n) => values[n.id] === (n.id in p.values ? p.values[n.id] : base[n.id])))));
      if (c) chart(now);
      if (o.onChange) o.onChange(Object.assign({}, values), now);
    }
    function set(next) { Object.keys(next).forEach((k) => { const d = o.inputs.find((i) => i.id === k); if (d) values[k] = clamp(Number(next[k]), d.min, d.max); }); paint(); }
    m.on("input", "[data-pt-in]", (r) => set({ [r.dataset.ptIn]: r.value }));
    m.on("click", "[data-pt-preset]", (b) => set(Object.assign({}, base, o.presets[Number(b.dataset.ptPreset)].values)));
    m.on("click", "[data-pt-reset]", () => set(base));
    if (c) {
      const plot = m.$(".pt-plot"), step = xDef.step || 1;
      const drag = (e) => { const r = plot.getBoundingClientRect(), x = xDef.min + clamp((e.clientX - r.left) / r.width, 0, 1) * (xDef.max - xDef.min); set({ [c.x]: Number((xDef.min + Math.round((x - xDef.min) / step) * step).toFixed(6)) }); };
      plot.addEventListener("pointerdown", (e) => { if (e.button) return; plot.setPointerCapture(e.pointerId); drag(e); });
      plot.addEventListener("pointermove", (e) => { if (plot.hasPointerCapture(e.pointerId)) drag(e); });
    }
    paint();
    return m.handle({ set, get: () => ({ values: Object.assign({}, values), outputs: o.compute(Object.assign({}, values)) }) });
  }

  function reveal(el, o) {
    const m = mount(el, "reveal", o.label || "Guess, then see the answer");
    const list = o.questions, done = list.map(() => null);
    let at = 0;
    const right = (q, g) => (q.options ? g === q.answer : Math.abs(g - q.answer) <= (q.within || 0));
    const unit = (q, v) => (q.format ? q.format(v) : v + (q.unit ? " " + q.unit : ""));
    m.root.innerHTML = '<div class="pt-frame"><div class="pt-card0"></div></div>';
    const card = m.$(".pt-card0"), guess = list.map((q) => (q.options ? null : q.start == null ? Math.round((q.min + q.max) / 2) : q.start));
    function verdict(q, g) {
      const ok = right(q, g), gap = q.options ? "" : g === q.answer ? "" : " You were " + unit(q, Math.abs(g - q.answer)) + (g > q.answer ? " over." : " under.");
      return '<div class="pt-answer pt-enter"><div class="pt-answerhead ' + (ok ? "pt-ok" : "pt-crit") + '">' + (ok ? "Right" : "Not quite") + '</div><div class="pt-caption"><b class="pt-b">' + esc(q.options ? q.options[q.answer] : unit(q, q.answer)) + ".</b> " + esc(gap) + " " + rich(q.why || "") + "</div>" + (call(q.html) || "") + "</div>";
    }
    function paint() {
      const q = list[at], seen = done[at] !== null, g = guess[at];
      keepFocus(card, () => {
        card.innerHTML = '<div class="pt-ask">' + rich(q.ask) + "</div>" + (q.options
          ? '<div class="pt-options" role="group" aria-label="Answers">' + q.options.map((t, i) => '<button type="button" class="pt-option" data-pt-guess="' + i + '" data-pt-key="g' + i + '" aria-pressed="' + (g === i) + '"' + (seen ? ' aria-disabled="true"' + (i === q.answer ? " data-right" : g === i ? " data-wrong" : "") : "") + ">" + esc(t) + (seen && i === q.answer ? '<span class="pt-small">answer</span>' : seen && g === i ? '<span class="pt-small">your guess</span>' : "") + "</button>").join("") + "</div>"
          : '<div class="pt-slide"><div class="pt-fieldhead"><span class="pt-label">Your guess</span><span class="pt-num" data-pt-val>' + esc(unit(q, g)) + '</span></div><input class="pt-range" type="range" aria-label="Your guess" data-pt-num min="' + q.min + '" max="' + q.max + '" step="' + (q.step || 1) + '" value="' + g + '"' + (seen ? " disabled" : "") + '><div class="pt-ends"><span>' + esc(unit(q, q.min)) + "</span><span>" + esc(unit(q, q.max)) + "</span></div></div>") +
          '<div aria-live="polite">' + (seen ? verdict(q, g) : "") + '</div><div class="pt-reveal-foot">' + (list.length > 1 ? '<span class="pt-count">' + (at + 1) + " / " + list.length + '</span><span class="pt-small">' + done.filter((d) => d).length + " right</span>" : "") + '<span class="pt-push"></span>' +
          (seen ? button("Try again", 'data-pt-again data-pt-key="act"') : button("Show the answer", 'data-pt-show data-pt-key="act" aria-disabled="' + (g === null) + '"', "pt-main")) + (at > 0 ? button("Previous", 'data-pt-step="-1" data-pt-key="prev"') : "") + (at < list.length - 1 ? button("Next", 'data-pt-step="1" data-pt-key="next"', seen ? "pt-main" : "") : "") + "</div>";
      });
    }
    m.on("click", "[data-pt-guess]", (b) => { if (done[at] === null) { guess[at] = Number(b.dataset.ptGuess); paint(); } });
    m.on("input", "[data-pt-num]", (r) => { guess[at] = Number(r.value); m.$("[data-pt-val]").textContent = unit(list[at], guess[at]); });
    m.on("click", "[data-pt-show]", () => { if (guess[at] !== null) { done[at] = right(list[at], guess[at]); paint(); if (o.onChange) o.onChange({ question: at, right: done[at] }); } });
    m.on("click", "[data-pt-again]", () => { done[at] = null; if (list[at].options) guess[at] = null; paint(); });
    m.on("click", "[data-pt-step]", (b) => { at += Number(b.dataset.ptStep); paint(); if (!card.contains(document.activeElement)) { const next = m.$(".pt-option, [data-pt-num]"); if (next) next.focus({ preventScroll: true }); } });
    paint();
    return m.handle({ go(i) { at = clamp(i, 0, list.length - 1); paint(); }, get: () => ({ question: at, right: done.slice() }) });
  }

  function annotate(el, o) {
    const m = mount(el, "annotate", o.label || "Figure with notes");
    let at = clamp(o.start || 0, 0, o.marks.length - 1);
    m.root.innerHTML = '<div class="pt-frame"><div class="pt-notes-grid"><div class="pt-figure"><div class="pt-canvas"><div class="pt-art"></div><span class="pt-ring" aria-hidden="true"></span>' + o.marks.map((k, i) => '<button type="button" class="pt-pin" data-pt-pin="' + i + '" aria-label="' + (i + 1) + ", " + esc(k.title) + '">' + (i + 1) + "</button>").join("") + '</div></div><div class="pt-notes">' +
      o.marks.map((k, i) => '<button type="button" class="pt-note" data-pt-pin="' + i + '"><span class="pt-noteno">' + (i + 1) + '</span><span><span class="pt-strong">' + esc(k.title) + '</span><span class="pt-notetext">' + rich(k.text) + "</span></span></button>").join("") + "</div></div></div>" + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    const canvas = m.$(".pt-canvas"), ring = m.$(".pt-ring"), pins = [...m.root.querySelectorAll(".pt-pin")];
    fill(m.$(".pt-art"), call(o.figure));
    function place() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w) return;
      ring.hidden = true;
      o.marks.forEach((k, i) => {
        const target = k.at && m.$(".pt-art").querySelector(k.at), b = target ? boxIn(target, canvas) : { l: k.x / 100 * w, t: k.y / 100 * h, r: 0, b: 0, w: (k.w || 0) / 100 * w, h: (k.h || 0) / 100 * h };
        const corner = target || k.w, x = corner && k.pin === "right" ? b.l + b.w : b.l;
        pins[i].style.left = clamp(x, 12, w - 12) + "px";
        pins[i].style.top = clamp(b.t, 12, h - 12) + "px";
        if (i === at && corner) { ring.hidden = false; ring.style.cssText = "left:" + (b.l - 4) + "px;top:" + (b.t - 4) + "px;width:" + (b.w + 8) + "px;height:" + (b.h + 8) + "px"; }
      });
    }
    function go(i) {
      at = clamp(Number(i), 0, o.marks.length - 1);
      m.root.querySelectorAll("[data-pt-pin]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.ptPin) === at)));
      place();
      if (o.onChange) o.onChange(at);
    }
    m.on("click", "[data-pt-pin]", (b) => go(b.dataset.ptPin));
    go(at);
    m.resize(place);
    return m.handle({ go, get: () => at });
  }

  function zoom(el, o) {
    const m = mount(el, "zoom", o.label || "Overview and detail");
    const find = (ids) => { const trail = [o.root]; ids.forEach((id) => { const next = (trail[trail.length - 1].children || []).find((c) => c.id === id); if (next) trail.push(next); }); return trail; };
    let trail = find(o.start || []);
    m.root.innerHTML = '<div class="pt-frame"><div class="pt-crumbs"></div><div class="pt-level"></div></div>' + (o.note ? '<div class="pt-foot">' + rich(o.note) + "</div>" : "");
    function paint(way) {
      const here = trail[trail.length - 1], kids = here.children || [], level = m.$(".pt-level");
      m.$(".pt-crumbs").innerHTML = '<div class="pt-trail">' + trail.map((n, i) => (i < trail.length - 1 ? '<button type="button" class="pt-crumb" data-pt-up="' + i + '">' + esc(n.label) + '</button><span class="pt-sep" aria-hidden="true">/</span>' : '<span class="pt-here" tabindex="-1" aria-current="page">' + esc(n.label) + "</span>")).join("") + '</div><span class="pt-count">level ' + trail.length + "</span>" + button("Up", 'data-pt-up="' + (trail.length - 2) + '" aria-disabled="' + (trail.length < 2) + '"');
      level.innerHTML = (here.text ? '<div class="pt-caption">' + rich(here.text) + "</div>" : "") + '<div class="pt-detail"></div>' + (kids.length ? '<div class="pt-boxes">' + kids.map((k) => {
        const inner = k.children || [], open = inner.length || k.html || k.more;
        const to = [].concat(k.to || []).map((id) => (kids.find((x) => x.id === id) || { label: id }).label);
        return "<" + (open ? 'button type="button" data-pt-in="' + esc(k.id) + '"' : "div") + ' class="pt-box">' + '<span class="pt-boxhead">' + (k.icon ? '<span class="pt-ico" aria-hidden="true">' + k.icon + "</span>" : "") + '<span class="pt-strong">' + esc(k.label) + "</span>" + (open ? '<svg class="pt-open" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>' : "") + "</span>" + (k.summary || k.text ? '<span class="pt-boxtext">' + rich(k.summary || k.text) + "</span>" : "") +
          (inner.length ? '<span class="pt-peek">' + inner.map((x) => '<span class="pt-peekitem">' + esc(x.label) + "</span>").join("") + "</span>" : "") + (to.length ? '<span class="pt-small pt-to">to ' + esc(to.join(", ")) + "</span>" : "") + "</" + (open ? "button" : "div") + ">";
      }).join("") + "</div>" : "");
      if (here.html) fill(m.$(".pt-detail"), call(here.html, here)); else m.$(".pt-detail").remove();
      if (way && !calm()) { level.dataset.way = ""; void level.offsetWidth; level.dataset.way = way; }
    }
    function go(ids, way) { trail = find(ids); paint(way); if (way) m.$(".pt-here").focus({ preventScroll: true }); if (o.onChange) o.onChange(ids); }
    const ids = () => trail.slice(1).map((n) => n.id);
    m.on("click", "[data-pt-in]", (b) => go(ids().concat(b.dataset.ptIn), "in"));
    m.on("click", "[data-pt-up]", (b) => { const n = Number(b.dataset.ptUp); if (n >= 0) go(ids().slice(0, n), "out"); });
    paint();
    return m.handle({ go: (path) => go(path), get: ids });
  }

  window.Pattern = { follow, playground, linked, simulate, compare, scrubber, whatif, reveal, annotate, zoom, judge, field, file, rows, esc };
})();
