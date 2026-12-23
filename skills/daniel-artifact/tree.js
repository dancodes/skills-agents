const { renderTree, openLevel, typeChip, typeHtml, chipCode, refOf, treeEsc, readTypes } = (() => {
  document.head.insertAdjacentHTML("beforeend", `<style>
:where(.tree-view) .row { display: flex; align-items: center; gap: 7px; min-height: 26px; padding-inline: 6px 10px; white-space: nowrap; font-family: var(--mono); font-size: 12.5px; letter-spacing: 0; border-radius: var(--radius-sm); min-width: 0; }
:where(.tree-view) .row.x { cursor: pointer; transition: background-color 0.15s; }
:where(.tree-view) .row.x:hover { background: var(--surface); }
:where(.tree-view) .row.x:focus-visible { outline-offset: -2px; }
:where(.tree-view) .row.root { font-weight: 500; }
:where(.tree-view) .row.doc { font-family: var(--sans); font-size: 12px; color: var(--muted); }
:where(.tree-view) .row.doc .g { font-family: var(--mono); font-size: 12.5px; }
:where(.tree-view) .car { width: 16px; flex: none; color: var(--muted); font-size: 13px; line-height: 1; text-align: center; }
:where(.tree-view) .g { color: var(--line-strong); white-space: pre; }
:where(.tree-view) .f { color: var(--ink); }
:where(.tree-view) .ty { color: var(--muted); }
:where(.tree-view) .row.root .chip { font-weight: 600; }
:where(.tree-view) .m { color: var(--accent); font-size: 11.5px; }
:where(.tree-view) .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); flex: none; display: inline-block; }
:where(.tree-view) .d { color: var(--muted); font-family: var(--sans); font-size: 12px; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
:where(.tree-view) .row > :not(.d) { flex: none; }
:where(.tree-view) .row.doc > span:last-child { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
:where(.tree-view) .cnt { margin-left: auto; padding-left: 14px; color: var(--muted); font-family: var(--sans); font-size: 11.5px; font-variant-numeric: tabular-nums; }
:where(.tree-view) .sep { margin: 14px 10px 6px; padding-top: 12px; border-top: 1px dashed var(--line-strong); font-size: 12px; color: var(--muted); }
:where(.tree-view) .sep:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
@media (max-width: 760px) {
  :where(.tree-view) .row { white-space: normal; flex-wrap: wrap; padding-block: 3px; gap: 2px 7px; }
  :where(.tree-view) .row > :not(.g, .car) { min-width: 0; overflow-wrap: anywhere; flex-shrink: 1; }
  :where(.tree-view) .row.doc { flex-wrap: nowrap; align-items: flex-start; }
  :where(.tree-view) .d { order: 2; flex: 1 0 100%; padding-left: 52px; }
  :where(.tree-view) .cnt { margin-left: auto; padding-left: 0; }
}
</style>`);

  const treeEsc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let ready = null;
  function readTypes() {
    if (ready === TYPES) return;
    ready = TYPES;
    for (const t of Object.values(TYPES)) {
      t.fields = t.fields || [];
      t.changed = !!t.change || t.fields.some(f => f[3] && (f[3].was || f[3].added));
    }
  }

  function typeChip(name) { const t = TYPES[name]; const c = chip(name, t && t.kind || "model"); return t && t.title ? c.replace(/>[^<]*<\/b>$/, ">" + treeEsc(t.title) + "</b>") : c; }
  function typeHtml(s) { return treeEsc(s).replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, w => TYPES[w] ? typeChip(w) : w); }
  function chipCode(html) { return html.replace(/<code>([A-Za-z_][A-Za-z0-9_]*)<\/code>/g, (m, w) => TYPES[w] ? typeChip(w) : m); }

  function refOf(typeStr) {
    readTypes();
    const words = String(typeStr).match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) || [];
    return words.find(w => TYPES[w] && (TYPES[w].fields.length || TYPES[w].values || TYPES[w].members)) || null;
  }
  const count = (list, word) => `${list.length} ${word}${list.length === 1 ? "" : "s"}`;
  function countOf(name) {
    const t = TYPES[name];
    if (t.label) return t.label;
    if (t.values) return count(t.values, "value");
    if (t.members) return count(t.members, "member");
    return count(t.fields, "field");
  }
  function childrenOf(name) {
    const t = TYPES[name];
    if (t.values) return t.values.map(([k, v]) => ({ f: k, ty: "", d: v }));
    if (t.members) return t.members.map(([label, m]) => ({ f: label, ty: m, d: "" }));
    return t.fields.map(([f, ty, d, fl]) => ({ f, ty, d, fl: fl || {} }));
  }

  function makeNode(item, prefix, last, root) {
    const node = document.createElement("div");
    const ref = refOf(item.ty);
    const fl = item.fl || {};
    const list = /^list\[/.test(item.ty);
    const nullable = /\| None/.test(item.ty);
    const shown = item.ty.replace(/^list\[(.*)\]$/, "$1").replace(/ \| None$/, "");
    const row = document.createElement("div");
    row.className = "row" + (root ? " root" : "") + (ref ? " x" : "");
    row.innerHTML = `<span class="car">${ref ? "▸" : ""}</span><span class="g">${root ? "" : prefix + (last ? "└─ " : "├─ ")}</span>`
      + (item.f ? `<span class="f">${treeEsc(item.f)}</span>` : "")
      + (shown ? `<span class="ty">${typeHtml(shown)}</span>` : "")
      + (list ? `<span class="m">[]</span>` : "")
      + (nullable ? `<span class="m">?</span>` : "")
      + (ref && TYPES[ref].changed ? `<i class="dot" title="Changed"></i>` : "")
      + (fl.opt ? `<span class="fl">optional</span>` : "")
      + (fl.base ? `<span class="fl">from ${treeEsc(fl.base)}</span>` : "")
      + (fl.added ? `<span class="fl a">added</span>` : "")
      + (fl.was ? `<span class="fl a">was ${treeEsc(fl.was)}</span>` : "")
      + (fl.tags ? fl.tags.map(([c, t]) => `<span class="fl ${c}">${treeEsc(t)}</span>`).join("") : "")
      + (item.d ? `<span class="d">${treeEsc(item.d)}</span>` : "")
      + (ref ? `<span class="cnt">${countOf(ref)}</span>` : "");
    node.appendChild(row);
    if (!ref) return node;
    row.tabIndex = 0;
    row.setAttribute("role", "button");
    row.setAttribute("aria-expanded", "false");
    const kids = document.createElement("div");
    kids.hidden = true;
    node.appendChild(kids);
    const childPrefix = root ? "" : prefix + (last ? "   " : "│  ");
    node.toggle = open => {
      const want = open ?? kids.hidden;
      if (want && !kids.childElementCount) {
        const t = TYPES[ref];
        if (t.doc) {
          const doc = document.createElement("div");
          doc.className = "row doc";
          doc.innerHTML = `<span class="car"></span><span class="g">${childPrefix}│  </span><span>${treeEsc(t.doc)}</span>`;
          kids.appendChild(doc);
        }
        const items = childrenOf(ref);
        items.forEach((it, i) => kids.appendChild(makeNode(it, childPrefix, i === items.length - 1, false)));
      }
      kids.hidden = !want;
      row.setAttribute("aria-expanded", String(want));
      row.querySelector(".car").textContent = want ? "▾" : "▸";
    };
    row.addEventListener("click", () => node.toggle());
    row.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); node.toggle(); }
      if (e.key === "ArrowRight") node.toggle(true);
      if (e.key === "ArrowLeft") node.toggle(false);
    });
    return node;
  }

  function renderTree(el, roots) {
    readTypes();
    el.classList.add("tree-view");
    el.innerHTML = "";
    for (const r of roots) {
      if (r.sep) { el.insertAdjacentHTML("beforeend", `<div class="sep">${treeEsc(r.sep)}</div>`); continue; }
      const n = makeNode({ f: "", ty: r.t, d: "" }, "", true, true);
      el.appendChild(n);
      n.toggle(true);
    }
  }

  function openLevel(el) {
    const closed = [];
    const walk = parent => {
      for (const n of parent.children) {
        if (!n.toggle) continue;
        const kids = n.children[1];
        if (kids.hidden) closed.push(n); else walk(kids);
      }
    };
    walk(el);
    closed.forEach(n => n.toggle(true));
  }

  return { renderTree, openLevel, typeChip, typeHtml, chipCode, refOf, treeEsc, readTypes };
})();
