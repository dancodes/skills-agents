(function () {
  "use strict";
  const STATES = {
    current: ["target", "current"], done: ["check-circle", "done"], warn: ["warning-circle", "needs attention"],
    error: ["cross-circle", "failed"], pending: ["dashed-circle", "pending"], off: ["blocked", "off"],
  };
  const CLEAR = 8, TIP = 6, MAX_NODE = 240;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const breakable = (s) => String(s).split(/(?<=[\/_.])/).map(esc).join("<wbr>");
  const svgIcon = (name) => (name && window.icon ? window.icon(name) : "");
  const attr = (el, name, on) => (on ? el.setAttribute(name, on === true ? "" : on) : el.removeAttribute(name));
  const vh = (text) => `<span class="dg-vh">${esc(text)}</span>`;
  const safeHref = (href) => (/^\s*(#|\/|\.|https?:|mailto:|[\w-]+(\/|\.|$))/i.test(href) && !/^\s*(javascript|data|vbscript):/i.test(href) ? href : "#");

  function indexById(nodes) {
    const map = new Map();
    nodes.forEach((n) => {
      if (n.id == null) throw new Error("diagrams: every node needs an id");
      if (map.has(String(n.id))) throw new Error(`diagrams: two nodes use the id "${n.id}"`);
      map.set(String(n.id), n);
    });
    return map;
  }

  function normalEdges(edges, map) {
    return (edges || []).map((e) => {
      const from = String(e.from), to = String(e.to);
      [from, to].forEach((id) => { if (!map.has(id)) throw new Error(`diagrams: an edge names "${id}", but no node has that id`); });
      return Object.assign({}, e, { from, to, key: e.id || `${from}>${to}` });
    });
  }

  function iconFor(n) {
    const own = !n.state || n.state === "current" ? n.icon : null;
    return svgIcon(own || (STATES[n.state] || [])[0] || n.icon);
  }

  function nodeHtml(n, cls, clickable, extra) {
    const mark = n.mark === "added" ? "new" : n.mark;
    const tag = n.tag != null ? n.tag : mark;
    const kind = n.href ? "a" : clickable ? "button" : "div";
    const attrs = n.href ? ` href="${esc(safeHref(n.href))}"` : clickable ? ' type="button" aria-pressed="false"' : "";
    return `<${kind}${attrs} class="dg-node ${cls || ""}" data-id="${esc(n.id)}"${n.state ? ` data-state="${esc(n.state)}"` : ""}${n.mark ? ` data-mark="${esc(n.mark)}"` : ""}>`
      + `<span class="dg-ico">${iconFor(n)}</span><span class="dg-text">${extra || ""}<span class="dg-name">${esc(n.label)}</span>${n.sub ? `<span class="dg-sub">${breakable(n.sub)}</span>` : ""}</span>`
      + `<span class="dg-tag"${tag ? "" : " hidden"}>${esc(tag)}</span><span class="dg-vh dg-word">${n.state ? esc((STATES[n.state] || [0, n.state])[1]) : ""}</span></${kind}>`;
  }

  function setNodeState(el, n, state, tag) {
    n.state = state || undefined;
    if (tag !== undefined) n.tag = tag == null ? undefined : tag;
    attr(el, "data-state", n.state);
    el.querySelector(".dg-ico").innerHTML = iconFor(n);
    el.querySelector(".dg-ico").hidden = !iconFor(n);
    el.querySelector(".dg-word").textContent = n.state ? (STATES[n.state] || [0, n.state])[1] : "";
    const t = el.querySelector(".dg-tag");
    if (tag !== undefined) { t.textContent = tag || ""; t.hidden = !tag; }
  }

  function wirePath(points) {
    const pts = points.filter((p, i) => !i || Math.abs(p[0] - points[i - 1][0]) + Math.abs(p[1] - points[i - 1][1]) > 0.5);
    const end = pts[pts.length - 1], prev = pts[pts.length - 2];
    if (!prev) return { d: "", tip: "" };
    const dx = Math.sign(Math.round(end[0] - prev[0])), dy = Math.sign(Math.round(end[1] - prev[1]));
    const stop = [end[0] - dx * TIP, end[1] - dy * TIP];
    const all = pts.slice(0, -1).concat([stop]);
    let d = `M${all[0][0]} ${all[0][1]}`;
    for (let i = 1; i < all.length - 1; i++) {
      const [a, b, c] = [all[i - 1], all[i], all[i + 1]];
      const l1 = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), l2 = Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1]);
      const near = Math.min(l1, l2) < 40 ? 8 : 16;
      const r = Math.min(near, i === 1 ? l1 : l1 / 2, i === all.length - 2 ? l2 : l2 / 2);
      const p = [b[0] - Math.sign(b[0] - a[0]) * r, b[1] - Math.sign(b[1] - a[1]) * r];
      const q = [b[0] + Math.sign(c[0] - b[0]) * r, b[1] + Math.sign(c[1] - b[1]) * r];
      d += `L${p[0]} ${p[1]}Q${b[0]} ${b[1]} ${q[0]} ${q[1]}`;
    }
    d += `L${stop[0]} ${stop[1]}`;
    const tip = dx ? `M${end[0]} ${end[1]}l${-dx * TIP} -3.5v7z` : `M${end[0]} ${end[1]}l-3.5 ${-dy * TIP}h7z`;
    return { d, tip };
  }

  const crisp = (v) => Math.round(v - 0.5) + 0.5;

  function edgeHtml(e, points) {
    const w = wirePath(points.map((p) => [crisp(p[0]), crisp(p[1])]));
    const flag = (name, on) => (on ? ` data-${name}="${on === true ? "" : esc(on)}"` : "");
    return `<g class="dg-edge" data-key="${esc(e.key)}"${flag("dashed", e.dashed)}${flag("mark", e.mark)}><path class="dg-line" d="${w.d}"/><path class="dg-tip" d="${w.tip}"/></g>`;
  }

  function describe(map, edges) {
    if (!edges.length) return "";
    return "Connections: " + edges.map((e) => `${map.get(e.from).label} to ${map.get(e.to).label}${e.label ? ` (${e.label})` : ""}${e.mark ? `, ${e.mark}` : ""}`).join("; ") + ".";
  }

  function shell(host, spec, inner, cls) {
    if (!host) throw new Error("diagrams: the target element does not exist");
    const fig = document.createElement("figure");
    fig.className = `dg ${cls}${spec.frame ? " dg-framed" : ""}`;
    fig.setAttribute("role", "group");
    fig.setAttribute("aria-label", spec.label || "Diagram");
    fig.innerHTML = inner + (spec.caption ? `<figcaption class="dg-cap">${esc(spec.caption)}</figcaption>` : "");
    host.replaceChildren(fig);
    return fig;
  }

  function watch(fig, draw) {
    let last = -1, dead = false;
    const run = () => { if (!dead && fig.clientWidth) { last = fig.clientWidth; draw(); } };
    const ro = new ResizeObserver(() => { if (fig.clientWidth !== last) run(); });
    run();
    ro.observe(fig);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
    return { run, stop: () => { dead = true; ro.disconnect(); } };
  }

  const litTest = (ids) => {
    const set = new Set((ids || []).map(String));
    const explicit = [...set].some((k) => k.includes(">"));
    return {
      any: set.size > 0,
      node: (id) => set.has(id) || (explicit && [...set].some((k) => k.split(">").includes(id))),
      edge: (e) => (explicit ? set.has(e.key) : set.has(e.key) || (set.has(e.from) && set.has(e.to) && e.from !== e.to)),
    };
  };

  function baseHandle(host, fig, kind, parts) {
    let watcher = null;
    const handle = {
      el: fig,
      select(id) {
        fig.querySelectorAll("[aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === String(id))));
        return handle;
      },
      update(spec) { handle.destroy(); return Object.assign(handle, window.diagrams[kind](host, spec)); },
      redraw() { if (watcher) watcher.run(); return handle; },
      destroy() { if (watcher) watcher.stop(); fig.remove(); },
    };
    Object.assign(handle, parts(handle));
    return { handle, start(draw) { watcher = watch(fig, draw); return handle; } };
  }

  function bindClicks(fig, spec, map, handle) {
    if (!spec.onSelect) return;
    fig.addEventListener("click", (ev) => {
      const b = ev.target.closest("button[data-id]");
      if (!b || !fig.contains(b)) return;
      handle().select(b.dataset.id);
      spec.onSelect(b.dataset.id, map.get(b.dataset.id));
    });
  }

  const spanOf = (list, f) => list.reduce((m, v) => Math.max(m, f(v)), 0);

  function assignGrid(nodes, edges) {
    const out = new Map(nodes.map((n) => [n.id, []]));
    edges.forEach((e) => { if (e.from !== e.to) out.get(e.from).push(e.to); });
    const seen = new Map(), order = [];
    const visit = (id) => {
      seen.set(id, 1);
      out.set(id, out.get(id).filter((to) => seen.get(to) !== 1));
      out.get(id).forEach((to) => { if (!seen.has(to)) visit(to); });
      seen.set(id, 2);
      order.unshift(id);
    };
    nodes.forEach((n) => { if (!seen.has(n.id)) visit(n.id); });
    const byId = new Map(nodes.map((n) => [n.id, n]));
    order.forEach((id) => { const n = byId.get(id); if (n.col == null) n.col = 0; out.get(id).forEach((to) => { const t = byId.get(to); if (t.fixed !== true) t.col = Math.max(t.col || 0, n.col + 1); }); });
    const cols = new Map();
    nodes.forEach((n) => cols.set(n.col, (cols.get(n.col) || []).concat(n)));
    const tallest = Math.max(...[...cols.values()].map((c) => c.length));
    const anyRow = nodes.some((n) => n.row != null);
    cols.forEach((list) => {
      const taken = new Set(list.map((n) => n.row).filter((r) => r != null));
      let next = 0;
      list.forEach((n, i) => {
        if (n.row != null) return;
        if (!anyRow) { n.row = (tallest - list.length) / 2 + i; return; }
        while (taken.has(next)) next++;
        taken.add(next);
        n.row = next;
      });
    });
    const used = [...new Set(nodes.map((n) => n.col))].sort((a, b) => a - b);
    const top = Math.min(...nodes.map((n) => n.row));
    nodes.forEach((n) => { n.c = used.indexOf(n.col); n.r = n.row - top; });
    return used.length;
  }

  function slotter() {
    const groups = new Map();
    return {
      add(group, a, b) {
        const g = groups.get(group) || { lo: Infinity, hi: -Infinity };
        g.lo = Math.min(g.lo, a, b); g.hi = Math.max(g.hi, a, b);
        groups.set(group, g);
      },
      solve() {
        const lanes = [];
        [...groups.values()].sort((x, y) => (x.hi - x.lo) - (y.hi - y.lo) || x.lo - y.lo).forEach((g) => {
          let i = 0;
          while (lanes[i] && lanes[i].some((o) => o.lo < g.hi + 0.01 && g.lo < o.hi + 0.01)) i++;
          (lanes[i] = lanes[i] || []).push(g);
          g.slot = i;
        });
        return lanes.length;
      },
      slot: (group) => groups.get(group).slot,
    };
  }

  function planRoutes(nodes, edges, cols) {
    const at = new Map(nodes.map((n) => [n.id, n]));
    const clearRow = (r, a, b) => !nodes.some((n) => n.c > a && n.c < b && Math.abs(n.r - r) < 0.9);
    const below = (n) => nodes.some((m) => m.c === n.c && m.r > n.r);
    const gaps = Array.from({ length: cols + 1 }, slotter);
    const outs = {}, ins = {};
    const plan = edges.map((e) => {
      const s = at.get(e.from), t = at.get(e.to);
      const p = { e, s, t };
      if (s === t) p.kind = "self";
      else if (s.c === t.c) p.kind = Math.abs(s.r - t.r) <= 1.01 || !nodes.some((m) => m.c === s.c && (m.r - s.r) * (m.r - t.r) < 0) ? "vertical" : "side";
      else if (Math.abs(t.c - s.c) === 1 && s.r === t.r && edges.some((o) => o.from === e.to && o.to === e.from)) p.kind = "pair";
      else if (t.c < s.c) p.kind = "channel";
      else if (s.r === t.r && clearRow(s.r, s.c, t.c)) p.kind = "straight";
      else if (clearRow(t.r, s.c, t.c)) { p.kind = "elbow"; p.gap = s.c + 1; }
      else if (clearRow(s.r, s.c, t.c)) { p.kind = "elbow"; p.gap = t.c; }
      else p.kind = "channel";
      if (p.kind === "elbow" || p.kind === "straight") { (outs[e.from] = outs[e.from] || []).push(p); (ins[e.to] = ins[e.to] || []).push(p); }
      return p;
    });
    let lanes = 0;
    plan.forEach((p) => {
      if (p.kind === "elbow") {
        p.join = outs[p.e.from].length < 2 && ins[p.e.to].length > 1;
        p.group = p.join ? `t:${p.e.to}` : `s:${p.e.from}`;
        gaps[p.gap].add(p.group, p.s.r, p.t.r);
      } else if (p.kind === "side") {
        p.gap = p.s.c + 1; p.group = `v:${p.e.key}`;
        gaps[p.gap].add(p.group, p.s.r, p.t.r);
      }
    });
    plan.filter((p) => p.kind === "channel").sort((a, b) => Math.abs(a.s.c - a.t.c) - Math.abs(b.s.c - b.t.c)).forEach((p) => {
      p.lane = lanes++;
      if (below(p.s)) { p.outGap = p.s.c + 1; gaps[p.outGap].add(`co:${p.e.from}`, p.s.r, 99); }
      if (below(p.t)) { p.inGap = p.t.c; gaps[p.inGap].add(`ci:${p.e.to}`, p.t.r, 99); }
    });
    return { plan, gaps, lanes, forks: outs };
  }

  function drawWide(ctx) {
    const { stage, wires, nodes, edges, els, labels, W, head, cols } = ctx;
    const { plan, gaps, lanes, forks } = planRoutes(nodes, edges, cols);
    const size = (p) => { const l = labels.get(p.e.key); return l ? { w: l.offsetWidth, h: l.offsetHeight } : { w: 0, h: 0 }; };
    const slots = gaps.map((g) => g.solve());
    const gapW = gaps.map((g, i) => {
      if (i === 0 || i === cols) return slots[i] ? 24 + slots[i] * 12 : 0;
      let need = slots[i] > 1 ? 36 + slots[i] * 12 : 36;
      plan.forEach((p) => {
        const here = p.gap === i || ((p.kind === "straight" || p.kind === "pair") && Math.max(p.s.c, p.t.c) === i);
        if (here && size(p).w) need = Math.max(need, size(p).w + (p.gap || (forks[p.e.from] || []).length > 1 ? 40 + slots[i] * 12 : 32));
      });
      return need;
    });
    const sum = gapW.reduce((a, b) => a + b, 0);
    nodes.forEach((n) => { els.get(n.id).style.cssText = "width:min-content"; });
    const least = spanOf(nodes, (n) => els.get(n.id).offsetWidth);
    let nodeW = Math.floor((W - head - sum) / cols);
    if (nodeW < Math.max(92, least)) return false;
    nodeW = Math.min(nodeW, MAX_NODE);
    const spare = cols > 1 ? Math.min(48, (W - head - sum - nodeW * cols) / (cols - 1)) : 0;
    const X = [];
    let x = head + gapW[0];
    for (let c = 0; c < cols; c++) { X.push(x); if (c < cols - 1) { gapW[c + 1] += spare; x += nodeW + gapW[c + 1]; } }

    nodes.forEach((n) => { els.get(n.id).style.cssText = `width:${nodeW}px`; });
    const H = spanOf(nodes, (n) => els.get(n.id).offsetHeight);
    const selfs = plan.filter((p) => p.kind === "self");
    const loopRoom = selfs.length ? 34 + spanOf(selfs, (p) => size(p).h) : 0;
    const topRoom = selfs.some((p) => p.s.r === 0) ? loopRoom : 0;
    const verticals = plan.filter((p) => p.kind === "vertical");
    const rowGap = Math.max(ctx.lanes ? 28 : 32, verticals.length ? 40 + (spanOf(verticals, (p) => size(p).h) > 20 ? 12 : 0) : 0, selfs.some((p) => p.s.r > 0) ? loopRoom + 8 : 0);
    const pad = ctx.lanes ? 14 : 0;
    const pitch = H + rowGap;
    const Y = (n) => topRoom + pad + n.r * pitch;
    const bottom = Math.max(...nodes.map(Y)) + H;
    const laneH = 20 + (plan.some((p) => p.kind === "channel" && p.e.label) ? 14 : 0);
    nodes.forEach((n) => { els.get(n.id).style.cssText = `width:${nodeW}px;height:${H}px;left:${X[n.c]}px;top:${Y(n)}px`; });

    const trunk = (i, group, join) => {
      const left = i === 0 ? X[0] - gapW[0] : X[i - 1] + nodeW, w = gapW[i], k = gaps[i].slot(group);
      const labelled = plan.some((p) => p.gap === i && p.e.label);
      if (i === 0) return X[0] - 22 - k * 12;
      if (i === cols) return left + 22 + k * 12;
      if (labelled) return join ? left + w - 24 - k * 12 : left + 20 + k * 12;
      return left + w / 2 + (k - (slots[i] - 1) / 2) * 12;
    };
    const drawn = plan.map((p) => {
      const { s, t, e } = p, l = labels.get(e.key), { w: lw, h: lh } = size(p);
      const sx = X[s.c], tx = X[t.c], sy = Y(s) + H / 2, ty = Y(t) + H / 2;
      const right = sx + nodeW + CLEAR, enter = tx - CLEAR;
      let pts, lx, lyy;
      if (p.kind === "straight") {
        pts = [[right, sy], [enter, sy]];
        const fork = forks[e.from].length > 1 && gaps[s.c + 1] && slots[s.c + 1];
        lx = fork ? enter - lw - 8 : right + (Math.min(enter, X[s.c + 1] - CLEAR) - right - lw) / 2; lyy = sy - 4 - lh;
      } else if (p.kind === "pair") {
        const fwd = t.c > s.c, y = sy + (fwd ? -8 : 8), a = fwd ? right : sx - CLEAR, b = fwd ? enter : tx + nodeW + CLEAR;
        pts = [[a, y], [b, y]]; lx = (a + b - lw) / 2; lyy = fwd ? y - 4 - lh : y + 4;
      } else if (p.kind === "elbow") {
        const m = trunk(p.gap, p.group, p.join);
        pts = [[right, sy], [m, sy], [m, ty], [enter, ty]];
        const onTarget = !p.join;
        lx = onTarget ? m + 14 : m - 10 - lw; lyy = (onTarget ? ty : sy) - 4 - lh;
      } else if (p.kind === "side") {
        const m = trunk(p.gap, p.group);
        pts = [[right, sy], [m, sy], [m, ty], [tx + nodeW + CLEAR, ty]];
        lx = m + 8; lyy = (sy + ty) / 2 - lh / 2;
      } else if (p.kind === "vertical") {
        const down = t.r > s.r, two = edges.some((o) => o.from === e.to && o.to === e.from);
        const vx = sx + (two && !down ? nodeW - 24 : 20);
        pts = down ? [[vx, Y(s) + H + CLEAR], [vx, Y(t) - CLEAR]] : [[vx, Y(s) - CLEAR], [vx, Y(t) + H + CLEAR]];
        lx = two && !down ? vx - 10 - lw : vx + 10; lyy = (pts[0][1] + pts[1][1]) / 2 - lh / 2;
      } else if (p.kind === "self") {
        const top = Y(s) - CLEAR, a = sx + nodeW - 52, b = sx + nodeW - 20;
        pts = [[a, top], [a, top - 20], [b, top - 20], [b, top]];
        lx = Math.min(sx + nodeW - lw, W - lw); lyy = top - 24 - lh;
      } else {
        const cy = bottom + 28 + p.lane * laneH + (e.label ? 8 : 0);
        const a = p.outGap ? trunk(p.outGap, `co:${e.from}`) : sx + nodeW * 0.62;
        const b = p.inGap != null ? trunk(p.inGap, `ci:${e.to}`) : tx + nodeW * 0.38;
        pts = (p.outGap ? [[right, sy], [a, sy]] : [[a, Y(s) + H + CLEAR]]).concat([[a, cy], [b, cy]], p.inGap != null ? [[b, ty], [enter, ty]] : [[b, Y(t) + H + CLEAR]]);
        lx = (a + b - lw) / 2; lyy = cy - 3 - lh;
      }
      if (l) l.style.cssText = `left:${Math.max(0, Math.min(W - lw, lx))}px;top:${lyy}px`;
      return edgeHtml(e, pts);
    });
    const height = bottom + pad + (lanes ? 32 + lanes * laneH : 0);
    ctx.finish(drawn.join(""), height);
    if (ctx.lanes) ctx.lanes.forEach((lane, i) => { lane.el.style.top = `${topRoom + i * pitch}px`; lane.el.style.height = `${i === ctx.lanes.length - 1 ? H + 2 * pad : pitch}px`; lane.el.lastChild.style.width = `${head}px`; });
    stage.removeAttribute("data-stack");
    return true;
  }

  function drawStack(ctx) {
    const { stage, nodes, edges, els, labels, W } = ctx;
    stage.setAttribute("data-stack", "");
    const order = nodes.slice().sort((a, b) => a.c - b.c || a.r - b.r);
    const pos = new Map(order.map((n, i) => [n.id, i]));
    const steps = [], rails = [];
    edges.forEach((e) => (pos.get(e.to) === pos.get(e.from) + 1 ? steps : rails).push(e));
    const outs = {}, ins = {};
    rails.forEach((e) => { outs[e.from] = (outs[e.from] || 0) + 1; ins[e.to] = (ins[e.to] || 0) + 1; });
    const slots = slotter();
    const groupOf = (e) => (outs[e.from] > 1 ? `s:${e.from}` : ins[e.to] > 1 ? `t:${e.to}` : e.key);
    rails.forEach((e) => slots.add(groupOf(e), pos.get(e.from), pos.get(e.to) === pos.get(e.from) ? pos.get(e.to) + 0.1 : pos.get(e.to)));
    const n = slots.solve();
    const left = n ? 24 + n * 12 : 0;
    const w = Math.min(W - left, 440);
    const top = new Map(), rowsAbove = new Map();
    order.forEach((node) => { els.get(node.id).style.cssText = `width:${w}px;left:${left}px`; rowsAbove.set(node.id, []); });
    edges.forEach((e) => { if (labels.get(e.key)) rowsAbove.get(e.to).push(e); });
    let y = 0;
    order.forEach((node, i) => {
      const notes = rowsAbove.get(node.id), stepIn = steps.some((e) => e.to === node.id);
      const h = notes.reduce((a, e) => { const l = labels.get(e.key); l.style.cssText = `width:${w - 36}px`; return a + l.offsetHeight; }, 0);
      const gap = i === 0 && !h ? 0 : Math.max(stepIn ? 40 : 20, h + 16);
      let ly = y + (gap - h) / 2;
      notes.forEach((e) => { const l = labels.get(e.key); l.style.left = `${left + (stepIn ? 36 : 20)}px`; l.style.top = `${ly}px`; ly += l.offsetHeight; });
      y += gap;
      top.set(node.id, y);
      y += els.get(node.id).offsetHeight;
      els.get(node.id).style.top = `${top.get(node.id)}px`;
    });
    const mid = (id) => top.get(id) + els.get(id).offsetHeight / 2;
    const both = (id) => outs[id] && ins[id];
    const drawn = edges.map((e) => {
      if (steps.includes(e)) {
        const vx = left + 20;
        return edgeHtml(e, [[vx, top.get(e.from) + els.get(e.from).offsetHeight + CLEAR], [vx, top.get(e.to) - CLEAR]]);
      }
      const m = left - 24 - slots.slot(groupOf(e)) * 12;
      const a = mid(e.from) + (both(e.from) ? 8 : 0), b = mid(e.to) - (both(e.to) ? 8 : 0);
      return edgeHtml(e, [[left - CLEAR, a], [m, a], [m, b], [left - CLEAR, b]]);
    });
    ctx.finish(drawn.join(""), y);
  }

  function graph(host, spec, kind, opts) {
    const o = opts || {};
    const nodes = (spec.nodes || []).map((n) => Object.assign({}, n, { id: String(n.id) }));
    const map = indexById(nodes);
    const edges = normalEdges(spec.edges, map);
    nodes.forEach((n) => { n.fixed = n.col != null; });
    const cols = assignGrid(nodes, edges);
    const stackText = (e) => (map.get(e.from).label);
    const laneHtml = o.lanes ? `<div aria-hidden="true">${o.lanes.map((l) => `<div class="dg-lane"><div class="dg-lane-h"><span class="dg-ico">${svgIcon(l.icon)}</span><span>${esc(l.label)}</span></div></div>`).join("")}</div>` : "";
    const cls = (n) => (o.round ? "dg-round" + (n.end ? " dg-end" : "") : "");
    const fig = shell(host, spec, `<div class="dg-stage">${laneHtml}<svg class="dg-wires" aria-hidden="true"></svg>`
      + edges.filter((e) => e.label).map((e) => `<span class="dg-elabel" aria-hidden="true" data-key="${esc(e.key)}"></span>`).join("")
      + nodes.map((n) => nodeHtml(n, cls(n), !!spec.onSelect, o.lanes ? `<span class="dg-tag dg-lane-tag">${esc(o.lanes[n.row].label)}</span>` : "")).join("")
      + `</div><p class="dg-vh">${esc(describe(map, edges))}</p>`, `dg-${kind}`);
    const stage = fig.querySelector(".dg-stage"), wires = fig.querySelector(".dg-wires");
    const els = new Map([...stage.querySelectorAll(".dg-node")].map((el) => [el.dataset.id, el]));
    els.forEach((el) => { const i = el.querySelector(".dg-ico"); i.hidden = !i.innerHTML; });
    const labels = new Map([...stage.querySelectorAll(".dg-elabel")].map((el) => [el.dataset.key, el]));
    const byKey = new Map(edges.map((e) => [e.key, e]));
    const lanes = o.lanes && o.lanes.map((l, i) => ({ el: stage.firstChild.children[i] }));
    let lit = litTest([]);
    const paint = () => {
      els.forEach((el, id) => { el.classList.toggle("dg-lit", lit.any && lit.node(id)); el.classList.toggle("dg-dim", lit.any && !lit.node(id)); });
      const on = [];
      wires.querySelectorAll(".dg-edge").forEach((g) => { const yes = lit.edge(byKey.get(g.dataset.key)); attr(g, "data-lit", yes); if (yes) on.push(g); });
      on.forEach((g) => wires.appendChild(g));
      labels.forEach((el, key) => attr(el, "data-lit", lit.edge(byKey.get(key))));
    };
    const draw = () => {
      const W = stage.clientWidth;
      const ctx = {
        stage, wires, nodes, edges, els, labels, W, cols, lanes,
        head: lanes ? Math.min(148, Math.max(96, spanOf(o.lanes, (l) => l.label.length) * 7 + (o.lanes.some((l) => l.icon) ? 44 : 20))) : 0,
        finish(html, height) {
          stage.style.height = `${Math.ceil(height)}px`;
          wires.setAttribute("width", W); wires.setAttribute("height", Math.ceil(height));
          wires.innerHTML = html;
          paint();
        },
      };
      stage.removeAttribute("data-stack");
      labels.forEach((el, key) => { el.style.cssText = ""; el.textContent = byKey.get(key).label; });
      if (spec.stack || !drawWide(ctx)) {
        labels.forEach((el, key) => { const e = byKey.get(key); const from = stackText(e); el.textContent = from.endsWith("?") ? `${from} ${e.label}` : `${from}: ${e.label}`; });
        drawStack(ctx);
      }
    };
    const box = baseHandle(host, fig, kind, (handle) => ({
      light(ids) { lit = litTest(ids); paint(); return handle; },
      setState(id, state, tag) {
        const el = els.get(String(id));
        if (!el) throw new Error(`diagrams: no node has the id "${id}"`);
        setNodeState(el, map.get(String(id)), state, tag);
        return handle.redraw();
      },
    }));
    bindClicks(fig, spec, map, () => box.handle);
    return { handle: box.start(draw), nodes, edges };
  }

  const flow = (host, spec) => graph(host, spec, "flow").handle;

  function swimlanes(host, spec) {
    const lanes = spec.lanes || [];
    const nodes = (spec.nodes || []).map((n) => {
      const row = lanes.findIndex((l) => l.id === n.lane);
      if (row < 0) throw new Error(`diagrams: node "${n.id}" names the lane "${n.lane}", which does not exist`);
      return Object.assign({}, n, { row });
    });
    lanes.forEach((l, i) => { if (!nodes.some((n) => n.row === i)) throw new Error(`diagrams: the lane "${l.id}" has no nodes`); });
    return graph(host, Object.assign({}, spec, { nodes }), "swimlanes", { lanes }).handle;
  }

  function states(host, spec) {
    const { handle, nodes, edges } = graph(host, spec, "states", { round: true });
    const go = (id) => {
      const key = String(id);
      if (!nodes.some((n) => n.id === key)) throw new Error(`diagrams: no state has the id "${id}"`);
      nodes.forEach((n) => { if (n.state === "current" && n.id !== key) handle.setState(n.id, null); });
      handle.setState(key, "current");
      handle.light([key].concat(edges.filter((e) => e.from === key).flatMap((e) => [e.key])));
      return handle;
    };
    handle.go = go;
    handle.next = (id) => edges.filter((e) => e.from === String(id)).map((e) => ({ to: e.to, label: e.label }));
    if (spec.current != null) go(spec.current);
    return handle;
  }

  function tree(host, spec) {
    const nodes = (spec.nodes || []).map((n) => Object.assign({}, n, { id: String(n.id) }));
    const map = indexById(nodes);
    const edges = nodes.filter((n) => n.parent != null).map((n) => ({ from: String(n.parent), to: n.id, label: n.edge, dashed: n.dashed, key: `${n.parent}>${n.id}` }));
    normalEdges(edges, map);
    const placed = new Set();
    const branch = (n) => {
      placed.add(n.id);
      const kids = nodes.filter((k) => k.parent != null && String(k.parent) === n.id);
      return `<div class="dg-branch"><div class="dg-row">${n.edge && n.parent != null ? `<span class="dg-elabel" aria-hidden="true">${esc(n.edge)}</span>` : ""}${nodeHtml(n, "", !!spec.onSelect)}</div>${kids.length ? `<div class="dg-kids">${kids.map(branch).join("")}</div>` : ""}</div>`;
    };
    const html = nodes.filter((n) => n.parent == null).map(branch).join("");
    if (placed.size !== nodes.length) throw new Error("diagrams: the tree has a loop, so some nodes have no root");
    const fig = shell(host, spec, `<div class="dg-stage dg-tree"><svg class="dg-wires" aria-hidden="true"></svg>${html}</div><p class="dg-vh">${esc(describe(map, edges))}</p>`, "dg-tree-fig");
    const stage = fig.querySelector(".dg-stage"), wires = fig.querySelector(".dg-wires");
    const els = new Map([...stage.querySelectorAll(".dg-node")].map((el) => [el.dataset.id, el]));
    els.forEach((el) => { const i = el.querySelector(".dg-ico"); i.hidden = !i.innerHTML; });
    let lit = litTest([]);
    const paint = () => {
      els.forEach((el, id) => { el.classList.toggle("dg-lit", lit.any && lit.node(id)); el.classList.toggle("dg-dim", lit.any && !lit.node(id)); });
      const rank = (e) => (lit.edge(e) ? 2 : ["off", "pending"].includes(map.get(e.to).state) ? 0 : 1);
      const at = (el) => { const a = el.getBoundingClientRect(), b = stage.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, h: a.height }; };
      wires.innerHTML = edges.slice().sort((a, b) => rank(a) - rank(b)).map((e) => {
        const p = at(els.get(e.from)), c = at(els.get(e.to));
        return edgeHtml(e, [[p.x + 20, p.y + p.h + 6], [p.x + 20, c.y + c.h / 2], [c.x - CLEAR, c.y + c.h / 2]]);
      }).join("");
      const byKey = new Map(edges.map((e) => [e.key, e]));
      wires.querySelectorAll(".dg-edge").forEach((g) => {
        const e = byKey.get(g.dataset.key), r = rank(e);
        attr(g, "data-lit", r === 2); attr(g, "data-off", r === 0); attr(g, "data-met", r === 1 && !!map.get(e.to).state && !e.dashed);
      });
    };
    const depth = (n) => (n.parent == null ? 0 : 1 + depth(map.get(String(n.parent))));
    const deepest = spanOf(nodes, depth);
    const draw = () => {
      const W = stage.clientWidth;
      stage.removeAttribute("data-tight");
      const widths = [];
      stage.querySelectorAll(".dg-kids").forEach((k) => {
        const own = [...k.children].map((b) => b.querySelector(":scope > .dg-row > .dg-elabel")).filter(Boolean);
        own.forEach((l) => { l.style.width = "max-content"; });
        const w = own.length ? Math.min(172, Math.max(76, Math.ceil(spanOf(own, (l) => l.offsetWidth)) + 2)) : 48;
        own.forEach((l) => { l.style.width = ""; });
        widths.push([k, w]);
      });
      const tight = W - spanOf(widths, ([, w]) => w) * deepest < 230;
      attr(stage, "data-tight", tight);
      widths.forEach(([k, w]) => { const v = tight ? Math.min(44, Math.max(30, (W - 210) / Math.max(1, deepest))) : w; k.style.marginLeft = `${v}px`; k.style.setProperty("--dg-in", `${v}px`); });
      wires.setAttribute("width", W); wires.setAttribute("height", stage.clientHeight);
      paint();
    };
    const box = baseHandle(host, fig, "tree", (handle) => ({
      light(ids) { lit = litTest(ids); paint(); return handle; },
      setState(id, state, tag) {
        const el = els.get(String(id));
        if (!el) throw new Error(`diagrams: no node has the id "${id}"`);
        setNodeState(el, map.get(String(id)), state, tag);
        return handle.redraw();
      },
    }));
    bindClicks(fig, spec, map, () => box.handle);
    return box.start(draw);
  }

  function sequence(host, spec) {
    const actors = (spec.actors || []).map((a) => Object.assign({}, a, { id: String(a.id) }));
    const map = indexById(actors);
    const messages = normalEdges(spec.messages, map).map((m, i) => Object.assign(m, { key: m.id || String(i + 1) }));
    const col = new Map(actors.map((a, i) => [a.id, i]));
    const N = actors.length;
    const fig = shell(host, spec, `<div class="dg-seq"><svg class="dg-wires" aria-hidden="true"></svg><div class="dg-actors" aria-hidden="true" style="grid-template-columns:repeat(${N},minmax(0,1fr))">${actors.map((a) => nodeHtml(a)).join("")}</div>`
      + `<ol class="dg-msgs">${messages.map((m) => `<li class="dg-msg" data-key="${esc(m.key)}"><span class="dg-msg-who"><span>${esc(map.get(m.from).label)}</span>${svgIcon(m.from === m.to ? "loop" : "arrow-right")}${m.from === m.to ? "" : `<span>${esc(map.get(m.to).label)}</span>`}</span><span class="dg-msg-t">${esc(m.label)}${m.sub ? `<span class="dg-sub">${esc(m.sub)}</span>` : ""}</span></li>`).join("")}</ol></div>`, "dg-seq-fig");
    const seq = fig.querySelector(".dg-seq"), wires = fig.querySelector(".dg-wires");
    fig.querySelectorAll(".dg-actors .dg-ico").forEach((i) => { i.hidden = !i.innerHTML; });
    const rows = [...fig.querySelectorAll(".dg-msg")];
    let shown = messages.length, lit = new Set();
    const paint = () => {
      const edges = new Map([...wires.querySelectorAll(".dg-edge")].map((g) => [g.dataset.key, g]));
      messages.forEach((m, i) => {
        [rows[i], edges.get(m.key)].forEach((el) => { if (el) { attr(el, "data-hide", i >= shown); attr(el, "data-lit", lit.has(m.key)); } });
        attr(rows[i], "aria-hidden", i >= shown ? "true" : false);
      });
    };
    const draw = () => {
      const W = seq.clientWidth, cw = W / N, cx = (id) => (col.get(id) + 0.5) * cw;
      const stack = cw < (spec.minActor || 128);
      attr(seq, "data-stack", stack);
      if (!stack) {
        rows.forEach((row, i) => {
          const m = messages[i], t = row.lastChild, a = cx(m.from), b = cx(m.to), self = m.from === m.to, last = col.get(m.from) === N - 1;
          const w = self ? cw - 44 : Math.max(Math.abs(a - b), 120);
          t.style.width = `${w}px`;
          t.style.marginLeft = `${self ? (last ? a - w - 40 : a + 40) : (a + b) / 2 - w / 2}px`;
          t.style.textAlign = self ? (last ? "right" : "left") : "";
        });
        const origin = seq.getBoundingClientRect().top, H = seq.clientHeight;
        const headH = seq.querySelector(".dg-actors").offsetHeight;
        const left = seq.getBoundingClientRect().left, range = document.createRange();
        const texts = rows.map((row) => { range.selectNodeContents(row.lastChild); const b = range.getBoundingClientRect(); return { l: b.left - left - 6, r: b.right - left + 6, t: b.top - origin - 2, b: b.bottom - origin + 2 }; });
        const life = actors.map((a) => {
          const x = crisp(cx(a.id));
          const cuts = texts.filter((b) => b.l < x && b.r > x).map((b) => `V${b.t}M${x} ${b.b}`).join("");
          return `<path class="dg-life" d="M${x} ${headH + 8}${cuts}V${H}"/>`;
        }).join("");
        wires.setAttribute("width", W); wires.setAttribute("height", H);
        wires.innerHTML = life + messages.map((m, i) => {
          const r = rows[i].getBoundingClientRect(), y = r.bottom - origin - 8, a = cx(m.from), b = cx(m.to), dir = Math.sign(b - a) || (col.get(m.from) === N - 1 ? -1 : 1);
          const pts = m.from === m.to ? [[a + dir * 6, y - 26], [a + dir * 30, y - 26], [a + dir * 30, y - 6], [a + dir * 6, y - 6]] : [[a + dir * 6, y], [b - dir * 6, y]];
          return edgeHtml(Object.assign({}, m, { dashed: m.dashed || m.reply }), pts);
        }).join("");
      }
      paint();
    };
    const box = baseHandle(host, fig, "sequence", (handle) => ({
      light(keys) { lit = new Set((keys || []).map(String)); paint(); return handle; },
      show(count) { shown = Math.max(0, Math.min(messages.length, count)); lit = new Set(shown < messages.length && shown ? [messages[shown - 1].key] : []); paint(); return handle; },
      length: messages.length,
    }));
    return box.start(draw);
  }

  function layers(host, spec) {
    const list = (spec.layers || []).map((l) => Object.assign({}, l, { id: String(l.id), items: (l.items || []).map((i) => Object.assign({}, typeof i === "string" ? { id: i, label: i } : i)) }));
    const map = indexById(list.flatMap((l) => [l].concat(l.items)));
    const arrow = (two) => `<svg width="7" height="28" aria-hidden="true"><path class="dg-line" d="M3.5 ${two ? 6 : 0}V22"/><path class="dg-tip" d="M3.5 28l-3.5 -6h7z${two ? "M3.5 0l-3.5 6h7z" : ""}"/></svg>`;
    const fig = shell(host, spec, `<ol class="dg-layers">${list.map((l, i) => `<li><div class="dg-layer" data-layer="${esc(l.id)}"><div class="dg-layer-h"><span class="dg-ico"${l.icon ? "" : " hidden"}>${svgIcon(l.icon)}</span><span class="dg-text"><span class="dg-name">${esc(l.label)}</span>${l.sub ? `<span class="dg-sub">${esc(l.sub)}</span>` : ""}</span></div><div class="dg-items">${l.items.map((n) => nodeHtml(n, "", !!spec.onSelect)).join("")}</div></div>${i < list.length - 1 ? `<div class="dg-link">${arrow(l.twoWay)}<span>${esc(l.link)}</span></div>` : ""}</li>`).join("")}</ol>`, "dg-layers-fig");
    const els = new Map([...fig.querySelectorAll(".dg-node")].map((el) => [el.dataset.id, el]));
    els.forEach((el) => { const i = el.querySelector(".dg-ico"); i.hidden = !i.innerHTML; });
    const stacks = [...fig.querySelectorAll(".dg-layer")];
    const box = baseHandle(host, fig, "layers", (handle) => ({
      light(ids) {
        const set = new Set((ids || []).map(String)), any = set.size > 0;
        els.forEach((el, id) => { el.classList.toggle("dg-lit", set.has(id)); el.classList.toggle("dg-dim", any && !set.has(id)); });
        stacks.forEach((el) => { const l = map.get(el.dataset.layer); const on = set.has(l.id) || l.items.some((i) => set.has(String(i.id))); el.classList.toggle("dg-lit", on); el.classList.toggle("dg-dim", any && !on); });
        return handle;
      },
      setState(id, state, tag) {
        if (!els.has(String(id))) throw new Error(`diagrams: no layer item has the id "${id}"`);
        setNodeState(els.get(String(id)), map.get(String(id)), state, tag);
        return handle;
      },
    }));
    bindClicks(fig, spec, map, () => box.handle);
    return box.start(() => { stacks.forEach((el) => { el.style.gridTemplateColumns = fig.clientWidth < 560 ? "minmax(0, 1fr)" : ""; }); });
  }

  function timeline(host, spec) {
    const steps = (spec.steps || []).map((s) => Object.assign({}, s, { id: String(s.id) }));
    const map = indexById(steps);
    const word = (s) => (STATES[s.state || "pending"] || [0, s.state])[1];
    const dot = (s) => `<span class="dg-ico dg-s-${esc(s.state || "pending")}">${svgIcon((STATES[s.state || "pending"] || STATES.pending)[0])}</span>`;
    const tag = spec.onSelect ? "button" : "div";
    const fig = shell(host, spec, `<ol class="dg-time">${steps.map((s) => `<li class="dg-step" data-step="${esc(s.id)}" data-state="${esc(s.state || "pending")}"><span class="dg-step-dot" aria-hidden="true">${dot(s)}</span><${tag} class="dg-step-b" ${spec.onSelect ? `type="button" aria-pressed="false" data-id="${esc(s.id)}"` : ""}><span class="dg-name">${esc(s.label)}</span><span class="dg-vh dg-word">, ${esc(word(s))}</span>${s.when ? `<span class="dg-step-when">${esc(s.when)}</span>` : ""}${s.note ? `<span class="dg-step-note">${esc(s.note)}</span>` : ""}</${tag}></li>`).join("")}</ol>`, "dg-time-fig");
    const list = fig.querySelector(".dg-time");
    const box = baseHandle(host, fig, "timeline", (handle) => ({
      setState(id, state) {
        const s = map.get(String(id)), li = [...list.children].find((el) => el.dataset.step === String(id));
        if (!s) throw new Error(`diagrams: no step has the id "${id}"`);
        s.state = state;
        li.dataset.state = state || "pending";
        li.querySelector(".dg-step-dot").innerHTML = dot(s);
        li.querySelector(".dg-word").textContent = `, ${word(s)}`;
        return handle;
      },
      go(id) {
        const at = steps.findIndex((s) => s.id === String(id));
        if (at < 0) throw new Error(`diagrams: no step has the id "${id}"`);
        steps.forEach((s, i) => handle.setState(s.id, i < at ? "done" : i === at ? "current" : "pending"));
        return handle;
      },
    }));
    bindClicks(fig, spec, map, () => box.handle);
    return box.start(() => attr(list, "data-stack", fig.clientWidth / steps.length < 120));
  }

  function compare(host, spec) {
    const key = (e) => e.id || `${e.from}>${e.to}`;
    const mark = (own, other, word) => ({
      nodes: own.nodes.map((n) => Object.assign({}, n, other.nodes.some((m) => m.id === n.id) ? {} : { mark: word })),
      edges: own.edges.map((e) => Object.assign({}, e, other.edges.some((m) => key(m) === key(e)) ? {} : { mark: word })),
    });
    const sides = [mark(spec.before, spec.after, "removed"), mark(spec.after, spec.before, "added")];
    const titles = [spec.before.title || "Before", spec.after.title || "After"];
    const sample = (m) => `<svg width="28" height="7" aria-hidden="true"><g class="dg-edge" data-mark="${m}"><path class="dg-line" d="M0 3.5H22"/><path class="dg-tip" d="M28 3.5l-6-3.5v7z"/></g></svg>`;
    const has = (m) => sides.some((s) => s.nodes.concat(s.edges).some((x) => x.mark === m));
    const fig = shell(host, spec, `<div class="dg-pair">${titles.map((t) => `<div class="dg-half"><p class="dg-half-h">${esc(t)}</p><div class="dg-slot"></div></div>`).join("")}</div>`
      + `<ul class="dg-key">${has("removed") ? `<li>${sample("removed")}Removed</li>` : ""}${has("added") ? `<li>${sample("added")}New</li>` : ""}</ul>`, "dg-compare-fig");
    const pair = fig.querySelector(".dg-pair");
    const stackAt = () => attr(pair, "data-stack", fig.clientWidth < (spec.stackBelow || 860));
    stackAt();
    const slots = fig.querySelectorAll(".dg-slot");
    const halves = sides.map((s, i) => flow(slots[i], Object.assign({ label: titles[i], onSelect: spec.onSelect }, s)));
    const box = baseHandle(host, fig, "compare", (handle) => ({
      before: halves[0], after: halves[1],
      light(ids) { halves.forEach((h) => h.light(ids)); return handle; },
    }));
    const draw = () => {
      stackAt();
      const vertical = () => halves.some((h) => h.redraw().el.querySelector("[data-stack]"));
      if (vertical() && !pair.hasAttribute("data-stack")) { attr(pair, "data-stack", true); vertical(); }
    };
    const handle = box.start(draw), stop = handle.destroy;
    handle.destroy = () => { halves.forEach((h) => h.destroy()); stop(); };
    return handle;
  }

  window.diagrams = { flow, tree, sequence, layers, states, timeline, swimlanes, compare };
})();
