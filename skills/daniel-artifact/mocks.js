window.Mock = (() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rich = (v) => esc(v).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  const list = (v) => (v == null || v === false ? [] : Array.isArray(v) ? v : [v]);
  const cx = (...names) => names.filter(Boolean).join(" ");
  const tone = (t) => (["ok", "warn", "crit", "accent"].includes(t) ? `mk-t-${t}` : "");
  const initials = (name) => String(name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  let serial = 0;

  const PATHS = {
    back: "M10 3.500l-4.500 4.500 4.500 4.500", next: "M6 3.500l4.500 4.500-4.500 4.500", down: "M4 6l4 4 4-4", reload: "M12.500 5.500a5 5 0 1 0 .5 3.500M12.800 2.500v3.200h-3.200",
    lock: "M4 7.500h8v6h-8zM5.500 7.500v-2a2.500 2.500 0 0 1 5 0v2", page: "M4 2.500h5.500l2.500 2.500v8.500h-8zM9.500 2.500v2.500h2.500", folder: "M2 4h4l1.500 1.500h6.500v7.500h-12z",
    table: "M2.500 3h11v10h-11zM2.500 6.500h11M6.500 6.500v6.500", search: "M7 11.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM10.300 10.300l3.200 3.200", close: "M4.500 4.500l7 7M11.500 4.500l-7 7",
    min: "M3.500 8h9", max: "M3.500 3.500h9v9h-9z", check: "M3.500 8.500l3 3 6-7", clip: "M11.500 7l-4 4a2 2 0 0 1-3-3l5-5a3 3 0 0 1 4.200 4.200l-5.200 5.200", mail: "M2 3.500h12v9h-12zM2 4l6 5 6-5",
    save: "M3 2.500h8l2.500 2.500v8.500h-10.500zM5.500 2.500v3.500h4.500v-3.500M5 13.500v-4.500h6v4.500", undo: "M4 3.500v3.500h3.500M4.200 7a4.500 4.500 0 1 1 .8 4", redo: "M12 3.500v3.500h-3.500M11.800 7a4.500 4.500 0 1 0-.8 4",
    paste: "M5 3.500h-1.500v10h9v-10h-1.500M5.500 2.500h5v2.500h-5z", left: "M3 4h10M3 7h6M3 10h10M3 13h6", mid: "M3 4h10M5 7h6M3 10h10M5 13h6", right: "M3 4h10M7 7h6M3 10h10M7 13h6", filter: "M2.500 3.500h11l-4.200 5v4.500l-2.600-1.500v-3z",
    branch: "M5 5v6M5 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM5 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM11 7a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM11 7c0 2.500-6 1.500-6 4", image: "M2.500 3h11v10h-11zM2.500 11l3.500-3.500 2.500 2.500 2-2 3 3M10 6h.01",
    signal: "M3 12v-2M6.300 12v-4M9.600 12v-6M13 12v-8", battery: "M2 5.500h10v5h-10zM14 7v2M4 7.500h6v1h-6z", play: "M5 3.500l7 4.500-7 4.500z",
  };
  const icon = (name) => `<svg class="mk-i" viewBox="0 0 16 16" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

  const numbers = (v) => {
    const set = new Set();
    list(v).forEach((item) => {
      const range = /^(\d+)-(\d+)$/.exec(item);
      if (!range) return set.add(String(item));
      for (let n = +range[1]; n <= +range[2]; n++) set.add(String(n));
    });
    return set;
  };

  const chrome = (title, extra = "") => `<div class="mk-chrome"><span class="mk-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="mk-title">${esc(title)}</span><span class="mk-chrome-end">${extra}</span></div>`;
  const scroller = (label, html, cls = "", style = "") => `<div class="${cx("mk-scroll", cls)}" data-mk-scroll="${esc(label)}"${style ? ` style="${style}"` : ""}>${html}</div>`;
  const maxHeight = (data, fallback) => `max-height:${Number(data.height) || fallback}px`;
  const tag = (text, t) => `<span class="${cx("mk-tag", tone(t))}">${esc(text)}</span>`;
  const tagOf = (v) => (Array.isArray(v) ? tag(v[0], v[1]) : tag(v));

  const grid = ({ head = [], rows = [], lit, numbered }) => {
    const on = numbers(lit);
    const names = head.map((h) => (Array.isArray(h) ? h : [h]));
    const cell = (v, r, c) => {
      const name = names[c] ? names[c][0] : c;
      const body = v === null ? '<i class="mk-null">NULL</i>' : rich(v);
      return `<td class="${cx(typeof v === "number" && "mk-num", on.has(`${r}:${name}`) && "mk-lit")}">${body}</td>`;
    };
    const top = names.map(([name, type], c) => `<th scope="col" class="${rows.length && rows.every((row) => typeof row[c] === "number" || row[c] === null) ? "mk-num" : ""}">${esc(name)}${type ? `<small>${esc(type)}</small>` : ""}</th>`).join("");
    return `<table class="mk-grid"><thead><tr>${numbered ? '<th class="mk-rn"></th>' : ""}${top}</tr></thead><tbody>${rows
      .map((row, i) => `<tr class="${on.has(String(i + 1)) ? "mk-lit" : ""}">${numbered ? `<th scope="row" class="mk-rn">${i + 1}</th>` : ""}${row.map((v, c) => cell(v, i + 1, c)).join("")}</tr>`)
      .join("")}</tbody></table>`;
  };

  const BLOCKS = {
    h: (b) => `<p class="mk-h">${rich(b.h)}</p>`,
    p: (b) => list(b.p).map((text) => `<p class="${cx("mk-p", b.lit && "mk-lit")}">${rich(text)}</p>`).join(""),
    note: (b) => `<p class="${cx("mk-note", tone(b.tone))}">${rich(b.note)}</p>`,
    fields: (b) => `<div class="mk-fields">${b.fields.map((f) => {
      const { label, value, span = 3, lit } = Array.isArray(f) ? { label: f[0], value: f[1], span: f[2] } : f;
      return `<div class="${cx("mk-field", lit && "mk-lit")}" style="--mk-span:${Math.min(6, Math.max(1, Number(span) || 3))}"><span>${esc(label)}</span><b>${rich(value) || "&nbsp;"}</b></div>`;
    }).join("")}</div>`,
    checks: (b) => `<div class="mk-checks">${b.checks.map(([label, on, lit]) => `<span class="${cx(lit && "mk-lit")}"><i class="${on ? "mk-on" : ""}" role="img" aria-label="${on ? "checked" : "not checked"}">${on ? icon("check") : ""}</i>${rich(label)}</span>`).join("")}</div>`,
    table: (b) => scroller("Table", grid(b.table), "mk-inset"),
    list: (b) => `<div class="mk-list">${b.list.map((r) => `<div class="${cx("mk-li", r.lit && "mk-lit")}"><span><b>${rich(r.title)}</b>${r.note ? `<small>${rich(r.note)}</small>` : ""}</span><span class="mk-li-end">${r.value != null ? `<em>${rich(r.value)}</em>` : ""}${r.tag ? tagOf(r.tag) : ""}</span></div>`).join("")}</div>`,
    cards: (b) => `<div class="mk-cards">${b.cards.map((c) => `<div class="${cx("mk-card", c.lit && "mk-lit")}">${c.image ? `<div class="mk-img">${icon("image")}<span>${esc(c.image)}</span></div>` : ""}<b>${rich(c.title)}</b>${c.note ? `<small>${rich(c.note)}</small>` : ""}${c.value != null ? `<em>${rich(c.value)}</em>` : ""}</div>`).join("")}</div>`,
    buttons: (b) => `<div class="mk-btns">${list(b.buttons).map((name, i) => `<span class="${cx("mk-btn", i === 0 && "mk-btn-main", b.lit === name && "mk-btn-lit")}">${esc(name)}</span>`).join("")}</div>`,
    image: (b) => `<div class="mk-img mk-img-big">${icon("image")}<span>${esc(b.image)}</span></div>`,
    sign: (b) => `<div class="mk-sign">${b.sign.map(([label, value]) => `<div><b>${esc(value) || "&nbsp;"}</b><span>${esc(label)}</span></div>`).join("")}</div>`,
    html: (b) => b.html,
  };
  const blocks = (v) => list(v).map((b) => {
    if (typeof b === "string") return BLOCKS.p({ p: b });
    const kind = Object.keys(BLOCKS).find((k) => k in b);
    return kind ? BLOCKS[kind](b) : "";
  }).join("");

  const KEYWORDS = new Set("abstract and as async await break case catch class const continue def default del do elif else enum except export extends extern false False finally fn for from func function if impl import in interface is lambda let match mod mut new nil none None not null or package pass private pub public raise return self select SELECT FROM WHERE JOIN LEFT ON AND OR NOT ORDER GROUP BY LIMIT INSERT INTO VALUES UPDATE SET DELETE AS DESC ASC NULL IN CREATE TABLE static struct super switch this throw trait true True try type typeof undefined use var void when while with yield".split(" "));
  const HASH = ["py", "sh", "bash", "yaml", "yml", "toml", "rb"];
  const PLAIN = ["text", "txt", "md", "csv", "log"];
  const paint = (line, lang) => {
    if (!lang || PLAIN.includes(lang)) return esc(line);
    const comment = HASH.includes(lang) ? "(?:^|(?<=\\s))#.*" : lang === "sql" ? "--.*" : lang === "json" ? "(?!)" : "\\/\\/.*|\\/\\*.*?(?:\\*\\/|$)";
    const token = new RegExp(`("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)(\\s*:)?|(${comment})|\\b(\\d[\\d._]*)\\b|\\b([A-Za-z_]\\w*)\\b`, "g");
    let out = "", at = 0;
    for (const m of line.matchAll(token)) {
      const [all, str, colon, note, num, word] = m;
      out += esc(line.slice(at, m.index));
      at = m.index + all.length;
      if (str) out += `<span class="${lang === "json" && colon ? "mk-key" : "mk-str"}">${esc(str)}</span>${esc(colon)}`;
      else if (note) out += `<span class="mk-com">${esc(note)}</span>`;
      else if (num) out += `<span class="mk-dig">${esc(num)}</span>`;
      else out += KEYWORDS.has(word) ? `<span class="mk-kw">${esc(word)}</span>` : esc(word);
    }
    return out + esc(line.slice(at));
  };
  const codeLines = (text, { lang, lit, from = 1, notes = {} } = {}) => {
    const on = numbers(lit);
    return `<div class="mk-code">${String(text ?? "").replace(/\n$/, "").split("\n").map((line, i) => {
      const n = from + i;
      return `<div class="${cx("mk-ln", on.has(String(n)) && "mk-lit")}"><span class="mk-no" aria-hidden="true">${n}</span><span class="mk-tx">${paint(line, lang) || " "}</span>${notes[n] ? `<span class="mk-ln-note">${esc(notes[n])}</span>` : ""}</div>`;
    }).join("")}</div>`;
  };
  const langOf = (path) => (/\.(\w+)$/.exec(path || "") || [])[1];
  const jsonText = (v) => (typeof v === "string" ? v : JSON.stringify(v, null, 2));
  const bodyLang = (v) => (typeof v !== "string" || /^\s*[[{]/.test(v) ? "json" : "text");

  const RIBBON = ["File", "Home", "Insert", "Page Layout", "Formulas", "Data", "Review", "View"];
  const letterIndex = (col) => [...col].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const sheetCell = (data, n, i) => {
    const head = Number(data.headRow ?? 1);
    const raw = n === head ? Object.values(data.cols)[i] : (data.rows[n] || [])[i];
    return raw && typeof raw === "object" ? { show: raw.v, full: raw.f ?? raw.v, right: raw.f != null && raw.v !== "" && !isNaN(raw.v) } : { show: raw, full: raw };
  };
  const sheet = {
    label: "Spreadsheet", tone: "light", fixed: true, width: 1200,
    render(data) {
      const cols = Object.keys(data.cols), head = Number(data.headRow ?? 1), on = numbers(data.lit);
      const order = [head, ...Object.keys(data.rows).map(Number).filter((n) => n !== head).sort((a, b) => a - b)];
      const lit = [...on][0];
      const first = data.cell || (lit ? (/^\d+$/.test(lit) ? cols[0] + lit : lit) : cols[0] + (order[1] ?? head));
      const skipCol = cols.map((c, i) => i > 0 && letterIndex(c) - letterIndex(cols[i - 1]) > 1);
      const widths = cols.map((c) => Number((data.widths || {})[c]) || 130);
      const lines = Number(data.lines) || 2;
      const td = (n, c, i) => {
        const { show, right } = sheetCell(data, n, i), ref = c + n;
        return `<td role="gridcell" data-mk-cell="${ref}" data-mk-n="${n}" data-mk-c="${i}" tabindex="${ref === first ? 0 : -1}" aria-selected="${ref === first}" class="${cx(on.has(ref) && "mk-lit", (right || typeof show === "number") && "mk-num")}"><div>${esc(show)}</div>${n === head && data.filters !== false ? '<i class="mk-x-filter" aria-hidden="true"></i>' : ""}</td>`;
      };
      const tr = (n, i) => `<tr class="${cx(n === head && "mk-x-head", on.has(String(n)) && "mk-lit", i > 0 && n - order[i - 1] > 1 && "mk-x-skip")}"><th scope="row">${n}</th>${cols.map((c, k) => td(n, c, k)).join("")}</tr>`;
      const box = (text, wide) => `<span class="${cx("mk-x-box", wide && "mk-x-wide")}">${text}</span>`;
      const group = (name, html) => `<div><p>${html}</p><em>${name}</em></div>`;
      const ribbon = data.ribbon === false ? "" : `<div class="mk-x-menu" aria-hidden="true">${RIBBON.map((name) => `<span class="${name === "Home" ? "mk-on" : ""}">${name}</span>`).join("")}</div>
        <div class="mk-x-ribbon" aria-hidden="true">${group("Clipboard", `<b class="mk-x-paste">${icon("paste")}</b><span>Paste</span>`)}${group("Font", `${box("Arial", true)}${box("11")}<b>B</b><b><i>I</i></b><b><u>U</u></b>`)}${group("Alignment", `<b>${icon("left")}</b><b>${icon("mid")}</b><b>${icon("right")}</b><span>Wrap Text</span>`)}${group("Number", `${box("General", true)}<b>$</b><b>%</b><b>,</b>`)}${group("Editing", `<b>${icon("filter")}</b><span>Sort &amp; Filter</span>`)}</div>`;
      const tabs = list(data.tabs), tab = data.tab ?? tabs[0];
      return `<div class="mk-x-title"><span class="mk-x-quick" aria-hidden="true">${icon("save")}${icon("undo")}${icon("redo")}</span><span class="mk-x-name">${esc(data.file || "Workbook")}</span><span class="mk-x-win" aria-hidden="true">${icon("min")}${icon("max")}${icon("close")}</span></div>${ribbon}
        <div class="mk-x-formula"><output class="mk-x-ref"></output><span class="mk-x-fx" aria-hidden="true">fx</span><output class="mk-x-value"></output></div>
        ${scroller("", `<table class="mk-x-grid" role="grid" aria-label="${esc(data.file || "Workbook")}, cells" style="min-width:${widths.reduce((a, b) => a + b, 44)}px;--mk-lines:${lines}"><colgroup><col style="width:44px">${widths.map((w) => `<col style="width:${w}px">`).join("")}</colgroup><thead><tr><th class="mk-x-corner"></th>${cols.map((c, i) => `<th scope="col" data-mk-col="${i}" class="${skipCol[i] ? "mk-x-gap" : ""}">${esc(c)}</th>`).join("")}</tr></thead><tbody>${order.map(tr).join("")}</tbody></table>`, "mk-x-scroll", maxHeight(data, 420))}
        ${tabs.length ? `<div class="mk-x-sheets" data-mk-scroll="Sheet tabs">${tabs.map((name) => `<span class="${name === tab ? "mk-on" : ""}">${esc(name)}</span>`).join("")}</div>` : ""}
        <div class="mk-x-status" aria-hidden="true"><span>Ready</span><span>100%</span></div>`;
    },
    wire(root, data) {
      const pick = (td, focus) => {
        root.querySelectorAll("[data-mk-cell]").forEach((other) => {
          other.tabIndex = other === td ? 0 : -1;
          other.setAttribute("aria-selected", String(other === td));
        });
        root.querySelectorAll("[data-mk-col]").forEach((th) => th.classList.toggle("mk-on", th.dataset.mkCol === td.dataset.mkC));
        root.querySelectorAll("tbody tr").forEach((tr) => tr.classList.toggle("mk-x-at", tr === td.parentElement));
        root.querySelector(".mk-x-ref").textContent = td.dataset.mkCell;
        root.querySelector(".mk-x-value").textContent = sheetCell(data, +td.dataset.mkN, +td.dataset.mkC).full ?? "";
        if (focus) td.focus({ preventScroll: true }), reveal(td.closest(".mk-scroll"), td, 46, 22);
      };
      const start = root.querySelector('[data-mk-cell][aria-selected="true"]') || root.querySelector("[data-mk-cell]");
      if (start) pick(start);
      const table = root.querySelector("table");
      table.addEventListener("click", (e) => {
        const td = e.target.closest("[data-mk-cell]");
        if (td) pick(td, true);
      });
      table.addEventListener("keydown", (e) => {
        const td = e.target.closest("[data-mk-cell]");
        if (!td || e.ctrlKey || e.metaKey || e.altKey) return;
        const line = td.parentElement, body = line.parentElement;
        const row = [...body.rows].indexOf(line), last = line.cells.length - 1;
        const to = { ArrowLeft: [row, td.cellIndex - 1], ArrowRight: [row, td.cellIndex + 1], ArrowUp: [row - 1, td.cellIndex], ArrowDown: [row + 1, td.cellIndex], Home: [row, 1], End: [row, last] }[e.key];
        if (!to) return;
        e.preventDefault();
        const next = body.rows[to[0]] && body.rows[to[0]].cells[to[1]];
        if (next && next.dataset.mkCell) pick(next, true);
      });
    },
  };

  const browser = {
    label: "Browser window", width: 1000,
    render(data, state) {
      const tabs = list(data.tabs).map((t) => (typeof t === "string" ? { title: t } : t));
      const live = tabs.some((t) => t.content);
      const active = tabs.find((t) => t.title === (state.tab ?? data.tab)) || tabs[0] || {};
      const url = active.url || data.url || "", parts = /^(\w+:\/\/)?([^/]*)(.*)$/.exec(url);
      const one = (t) => (live && t.content
        ? `<button type="button" role="tab" data-mk-key="tab:${esc(t.title)}" data-mk-tab="${esc(t.title)}" aria-selected="${t === active}" tabindex="${t === active ? 0 : -1}">${esc(t.title)}</button>`
        : `<span class="${t === active ? "mk-on" : ""}">${esc(t.title)}</span>`);
      return `<div class="mk-b-tabs"><span class="mk-dots" aria-hidden="true"><i></i><i></i><i></i></span><div class="mk-b-strip"${live ? ' role="tablist" aria-label="Browser tabs"' : ""} data-mk-scroll="Browser tabs">${tabs.map(one).join("")}</div></div>
        <div class="mk-b-bar"><span class="mk-b-nav" aria-hidden="true">${icon("back")}${icon("next")}${icon("reload")}</span><span class="mk-b-url">${icon("lock")}<span>${esc(parts[1] || "")}<b>${esc(parts[2])}</b>${esc(parts[3])}</span></span></div>
        ${scroller("Page in the browser", blocks(active.content || data.content), "mk-pad mk-flow", maxHeight(data, 480))}`;
    },
    wire(root, data, state, redraw) {
      const go = (name) => {
        state.tab = name;
        redraw(true, `tab:${name}`);
      };
      const strip = root.querySelector('[role="tablist"]');
      if (!strip) return;
      strip.addEventListener("click", (e) => e.target.dataset.mkTab && go(e.target.dataset.mkTab));
      strip.addEventListener("keydown", (e) => {
        const all = [...strip.querySelectorAll("[data-mk-tab]")], at = all.indexOf(e.target);
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (at < 0 || !step) return;
        e.preventDefault();
        go(all[(at + step + all.length) % all.length].dataset.mkTab);
      });
    },
  };

  const terminal = {
    label: "Terminal", tone: "dark", width: 800,
    render(data) {
      const prompt = data.prompt || "$";
      const entry = (l) => {
        if (typeof l === "string") l = { out: l };
        if (l.cmd != null) return `<div class="${cx("mk-s-cmd", l.lit && "mk-lit")}"><span class="mk-s-prompt">${esc(l.prompt || prompt)}</span> <span class="mk-s-typed">${esc(l.cmd)}</span></div>`;
        const isErr = l.err != null;
        return `<div class="${cx("mk-s-out", isErr && "mk-t-crit", tone(l.tone), l.lit && "mk-lit")}">${esc(isErr ? l.err : l.out) || " "}</div>`;
      };
      const replay = data.type ? `<button type="button" class="mk-replay" data-mk-key="replay">${icon("play")}Replay</button>` : "";
      return `${chrome(data.title || "Terminal", replay)}${scroller("Terminal output", `<div class="mk-s">${list(data.lines).map(entry).join("")}</div>`, "mk-pad", maxHeight(data, 380))}`;
    },
    wire(root, data) {
      if (!data.type) return;
      const rows = [...root.querySelector(".mk-s").children], calm = matchMedia("(prefers-reduced-motion: reduce)");
      let timer = 0;
      const end = () => {
        clearTimeout(timer);
        rows.forEach((row) => {
          const typed = row.querySelector(".mk-s-typed");
          if (typed && typed.dataset.full != null) typed.textContent = typed.dataset.full, delete typed.dataset.full;
          row.classList.remove("mk-s-wait");
        });
      };
      const play = () => {
        end();
        if (calm.matches) return;
        rows.forEach((row) => row.classList.add("mk-s-wait"));
        const step = (r) => {
          const row = rows[r];
          if (!row || !root.isConnected) return end();
          row.classList.remove("mk-s-wait");
          const typed = row.querySelector(".mk-s-typed");
          if (!typed) return void (timer = setTimeout(step, 180, r + 1));
          const full = typed.textContent;
          typed.dataset.full = full;
          const key = (n) => {
            typed.innerHTML = `${esc(full.slice(0, n))}<i class="mk-caret"></i><span class="mk-s-rest">${esc(full.slice(n))}</span>`;
            timer = n < full.length ? setTimeout(key, 28, n + 1) : setTimeout(() => {
              typed.textContent = full;
              delete typed.dataset.full;
              step(r + 1);
            }, 300);
          };
          key(0);
        };
        step(0);
      };
      root.querySelector(".mk-replay").addEventListener("click", play);
      const seen = new IntersectionObserver((hits) => {
        if (!hits.some((h) => h.isIntersecting)) return;
        seen.disconnect();
        play();
      }, { threshold: 0.3 });
      seen.observe(root);
      return () => {
        seen.disconnect();
        end();
      };
    },
  };

  const fileTree = (files, active) => {
    const top = { dirs: new Map(), files: [] };
    files.forEach((f) => {
      const parts = f.path.split("/");
      const name = parts.pop();
      let at = top;
      parts.forEach((p) => {
        if (!at.dirs.has(p)) at.dirs.set(p, { dirs: new Map(), files: [] });
        at = at.dirs.get(p);
      });
      at.files.push({ ...f, name });
    });
    const draw = (node, depth) => {
      const pad = `style="padding-left:${10 + depth * 14}px"`;
      return [...node.dirs].map(([name, dir]) => `<span class="mk-f-dir" ${pad}>${icon("down")}${icon("folder")}${esc(name)}</span>${draw(dir, depth + 1)}`).join("")
        + node.files.map((f) => {
          const inner = `${icon("page")}<span>${esc(f.name)}</span>${f.tag ? tagOf(f.tag) : ""}`;
          return f.code == null ? `<span class="mk-f" ${pad}>${inner}</span>` : `<button type="button" class="${cx("mk-f", f.path === active && "mk-on")}" ${pad} data-mk-key="tree:${esc(f.path)}" data-mk-file="${esc(f.path)}" aria-pressed="${f.path === active}">${inner}</button>`;
        }).join("");
    };
    return draw(top, 0);
  };
  const code = {
    label: "Code editor", width: 1080,
    render(data, state) {
      const files = list(data.files), withCode = files.filter((f) => f.code != null);
      const active = withCode.find((f) => f.path === (state.file ?? data.active)) || withCode[0] || { path: "", code: "" };
      const open = data.open ? withCode.filter((f) => data.open.includes(f.path) || f === active) : withCode;
      const lang = active.lang || langOf(active.path);
      const tab = (f) => `<button type="button" class="${f === active ? "mk-on" : ""}" aria-pressed="${f === active}" data-mk-key="open:${esc(f.path)}" data-mk-file="${esc(f.path)}">${esc(f.path.split("/").pop())}</button>`;
      return `${chrome(data.title || "Editor")}<div class="${cx("mk-split", data.tree === false && "mk-solo")}">
        ${data.tree === false ? "" : `<div class="mk-side" data-mk-scroll="Files">${fileTree(files, active.path)}</div>`}
        <div class="mk-main"><div class="mk-e-tabs" data-mk-scroll="Open files">${open.map(tab).join("")}</div><div class="mk-e-path">${esc(active.path)}</div>
        ${scroller(active.path || "Code", codeLines(active.code, { lang, lit: active.lit, from: Number(active.from) || 1, notes: active.notes }), "mk-e-body", maxHeight(data, 400))}</div></div>
        <div class="mk-foot"><span>${icon("branch")}${esc(data.branch || "main")}</span><span>${esc(lang || "text")}</span></div>`;
    },
    wire(root, data, state, redraw) {
      root.addEventListener("click", (e) => {
        const hit = e.target.closest("[data-mk-file]");
        if (!hit) return;
        state.file = hit.dataset.mkFile;
        redraw(true, hit.dataset.mkKey);
      });
    },
  };

  const database = {
    label: "Database client", width: 1080,
    render(data) {
      const tables = list(data.tables).map((t) => (typeof t === "string" ? { name: t } : t));
      return `${chrome(data.title || "Database")}<div class="${cx("mk-split", !tables.length && "mk-solo")}">
        ${tables.length ? `<div class="mk-side" data-mk-scroll="Tables">${tables.map((t) => `<span class="${cx("mk-f", t.name === data.table && "mk-on")}">${icon("table")}<span>${esc(t.name)}</span>${t.rows != null ? `<small>${esc(t.rows)}</small>` : ""}</span>`).join("")}</div>` : ""}
        <div class="mk-main">${data.sql ? `<div class="mk-d-sql" data-mk-scroll="Query">${codeLines(data.sql, { lang: "sql" })}</div>` : ""}
        ${scroller("Query result", grid({ head: data.head, rows: list(data.rows), lit: data.lit, numbered: true }), "", maxHeight(data, 340))}</div></div>
        <div class="mk-foot"><span>${esc(data.status || `${list(data.rows).length} rows`)}</span></div>`;
    },
  };

  const pairs = (v) => (Array.isArray(v) ? v : Object.entries(v || {}));
  const api = {
    label: "API request client", width: 960,
    render(data) {
      const status = Number(data.status) || 0;
      const t = status >= 500 || status === 0 ? "crit" : status >= 400 ? "warn" : "ok";
      const heads = (v) => `<div class="mk-a-heads">${pairs(v).map(([k, val]) => `<span>${esc(k)}</span><span>${esc(val)}</span>`).join("")}</div>`;
      const part = (name, html) => `<div class="mk-a-part"><p>${name}</p>${html}</div>`;
      const body = (label, v, lit) => scroller(label, codeLines(jsonText(v), { lang: bodyLang(v), lit }), "mk-a-body", maxHeight(data, 280));
      return `${chrome(data.title || "API client")}<div class="mk-a-url"><b class="mk-a-method">${esc(data.method || "GET")}</b><span>${esc(data.url)}</span><i class="mk-btn mk-btn-main" aria-hidden="true">Send</i></div>
        <div class="mk-a-cols"><div>${pairs(data.headers).length ? part("Request headers", heads(data.headers)) : ""}${data.body != null ? part("Request body", body("Request body", data.body, data.bodyLit)) : ""}${data.body == null && !pairs(data.headers).length ? part("Request body", '<div class="mk-a-none">No body</div>') : ""}</div>
        <div><div class="mk-a-status">${tag(`${data.status ?? "No answer"} ${data.statusText || ""}`.trim(), t)}${data.time ? `<span>${esc(data.time)}</span>` : ""}${data.size ? `<span>${esc(data.size)}</span>` : ""}</div>${pairs(data.responseHeaders).length ? part("Response headers", heads(data.responseHeaders)) : ""}${data.response != null ? part("Response body", body("Response body", data.response, data.lit)) : ""}</div></div>`;
    },
  };

  const avatar = (name) => `<span class="mk-av" aria-hidden="true">${esc(initials(name))}</span>`;
  const chat = {
    label: "Chat thread", width: 820,
    render(data) {
      const rooms = list(data.channels);
      const message = (m) => `<div class="${cx("mk-m", m.lit && "mk-lit")}">${avatar(m.who)}<div><p class="mk-m-who"><b>${esc(m.who)}</b>${m.app ? tag("App") : ""}<time>${esc(m.time)}</time></p><p class="mk-m-tx">${rich(m.text)}</p>${m.code ? `<pre class="mk-m-code" data-mk-scroll="Code in the message">${esc(m.code)}</pre>` : ""}${list(m.reactions).length ? `<p class="mk-m-re">${m.reactions.map(([name, n]) => tag(`${name} ${n}`)).join("")}</p>` : ""}${m.replies ? `<div class="mk-m-sub">${m.replies.map(message).join("")}</div>` : ""}</div></div>`;
      return `${chrome(data.title || "Chat")}<div class="${cx("mk-split", !rooms.length && "mk-solo")}">${rooms.length ? `<div class="mk-side" data-mk-scroll="Channels">${rooms.map((r) => `<span class="${cx("mk-f", r === data.channel && "mk-on")}"><span># ${esc(r)}</span></span>`).join("")}</div>` : ""}
        <div class="mk-main"><div class="mk-m-head"><b># ${esc(data.channel || "general")}</b>${data.topic ? `<span>${esc(data.topic)}</span>` : ""}</div>${scroller("Messages", list(data.messages).map(message).join(""), "mk-m-list", maxHeight(data, 420))}</div></div>`;
    },
  };

  const email = {
    label: "Email", width: 960,
    render(data) {
      const inbox = list(data.inbox);
      const line = (k, v) => (v ? `<span>${k}</span><span>${esc(v)}</span>` : "");
      return `${chrome(data.title || "Mail")}<div class="${cx("mk-split mk-split-wide", !inbox.length && "mk-solo")}">${inbox.length ? `<div class="mk-side mk-n-list" data-mk-scroll="Inbox">${inbox.map((m) => `<div class="${cx("mk-n", m.on && "mk-on", m.lit && "mk-lit")}"><p><b>${esc(m.from)}</b><time>${esc(m.time)}</time></p><span>${esc(m.subject)}</span></div>`).join("")}</div>` : ""}
        <div class="mk-main">${scroller("Email", `<p class="mk-n-subject">${esc(data.subject)}</p><div class="mk-n-meta">${avatar(data.from)}<div>${line("From", data.from)}${line("To", data.to)}${line("Cc", data.cc)}${line("Date", data.date)}</div></div><div class="mk-flow">${blocks(data.body)}</div>${list(data.attachments).length ? `<div class="mk-n-files">${data.attachments.map(([name, size]) => `<span>${icon("clip")}${esc(name)}<small>${esc(size)}</small></span>`).join("")}</div>` : ""}`, "mk-pad", maxHeight(data, 520))}</div></div>`;
    },
  };

  const board = {
    label: "Issue board", width: 1200,
    render(data) {
      const on = numbers(data.lit);
      const card = (c) => `<div class="${cx("mk-k-card", (c.lit || on.has(String(c.id))) && "mk-lit")}"><p><span>${esc(c.id)}</span>${c.who ? avatar(c.who) : ""}</p><b>${rich(c.title)}</b>${list(c.tags).length ? `<div>${c.tags.map(tagOf).join("")}</div>` : ""}</div>`;
      return `${chrome(data.title || "Board")}${scroller("Board columns", `<div class="mk-k" style="--mk-cols:${list(data.columns).length}">${list(data.columns).map((col) => `<div class="mk-k-col"><p class="mk-k-top"><i class="${cx("mk-dot", tone(col.tone))}"></i><b>${esc(col.title)}</b><span>${col.count ?? list(col.cards).length}</span></p>${list(col.cards).map(card).join("") || '<p class="mk-k-none">No cards</p>'}</div>`).join("")}</div>`, "", maxHeight(data, 560))}`;
    },
  };

  const phone = {
    label: "Phone screen", width: 340,
    render(data) {
      const tabs = list(data.tabs);
      return `<div class="mk-p-in"><div class="mk-p-top" aria-hidden="true"><span>${esc(data.time || "10:24")}</span><i></i><span>${icon("signal")}${icon("battery")}</span></div>
        <div class="mk-p-head">${data.back ? icon("back") : "<span></span>"}<b>${esc(data.title)}</b><span></span></div>
        ${scroller("Phone screen", blocks(data.content), "mk-pad mk-flow mk-p-body", `height:${Number(data.height) || 460}px`)}
        ${tabs.length ? `<div class="mk-p-tabs">${tabs.map((t) => `<span class="${t === (data.tab ?? tabs[0]) ? "mk-on" : ""}">${esc(t)}</span>`).join("")}</div>` : ""}<div class="mk-p-home" aria-hidden="true"></div></div>`;
    },
  };

  const paper = {
    label: "Paper form", tone: "light", fixed: true, width: 860,
    render: (data) => `<div class="mk-r-bar"><span class="mk-title">${esc(data.file || "Document")}</span><span>Page ${esc(data.page || 1)} of ${esc(data.pages || 1)}</span></div>${scroller("Page of the document", `<div class="mk-r"><div class="mk-r-top"><b>${esc(data.title)}</b>${data.code ? `<span>${esc(data.code)}</span>` : ""}</div><div class="mk-flow">${blocks(data.content)}</div>${data.footer ? `<p class="mk-r-foot">${esc(data.footer)}</p>` : ""}</div>`, "mk-r-scroll", maxHeight(data, 640))}`,
  };

  const LEVELS = { error: "crit", fatal: "crit", warn: "warn", warning: "warn", info: "accent", debug: "", trace: "" };
  const log = {
    label: "Log viewer", width: 1080,
    render(data, state) {
      const on = numbers(data.lit), off = (state.off ||= new Set());
      const rows = list(data.lines).map((l) => (Array.isArray(l) ? { time: l[0], level: l[1], source: l[2], text: l[3] } : l));
      const count = {};
      rows.forEach((r) => (count[r.level] = (count[r.level] || 0) + 1));
      const shown = rows.map((r, i) => ({ ...r, n: i + 1 })).filter((r) => !off.has(r.level));
      return `${chrome(data.title || "Logs")}<div class="mk-l-bar"><span class="mk-l-q">${icon("search")}<span>${esc(data.query || "All lines")}</span></span><div role="group" aria-label="Levels to show">${Object.keys(count).map((l) => `<button type="button" aria-pressed="${!off.has(l)}" data-mk-key="level:${esc(l)}" data-mk-level="${esc(l)}"><i class="${cx("mk-dot", tone(LEVELS[l]))}"></i>${esc(l)} ${count[l]}</button>`).join("")}</div></div>
        ${scroller("Log lines", `<div class="mk-l">${shown.map((r) => `<div class="${cx("mk-l-row", (r.lit || on.has(String(r.n))) && "mk-lit")}"><time>${esc(r.time)}</time><b class="${tone(LEVELS[r.level])}">${esc(r.level)}</b><span class="mk-l-src">${esc(r.source)}</span><span class="mk-l-tx">${esc(r.text)}${r.detail ? `<small>${esc(r.detail)}</small>` : ""}</span></div>`).join("") || '<p class="mk-k-none">No lines at these levels</p>'}</div>`, "", maxHeight(data, 380))}
        <div class="mk-foot"><span>${shown.length} of ${rows.length} lines</span></div>`;
    },
    wire(root, data, state, redraw) {
      root.addEventListener("click", (e) => {
        const hit = e.target.closest("[data-mk-level]");
        if (!hit) return;
        const l = hit.dataset.mkLevel;
        state.off.has(l) ? state.off.delete(l) : state.off.add(l);
        redraw(false, hit.dataset.mkKey);
      });
    },
  };

  const hours = (t) => {
    const [h, m] = String(t).split(":").map(Number);
    return h + (m || 0) / 60;
  };
  const lanes = (events) => {
    const out = [];
    let group = [], until = -1;
    const close = () => {
      const n = Math.max(0, ...group.map((e) => e.lane + 1));
      group.forEach((e) => (e.of = n));
      group = [];
    };
    [...events].sort((a, b) => a.a - b.a || b.b - a.b).forEach((e) => {
      if (e.a >= until) close();
      const busy = new Set(group.filter((o) => o.b > e.a).map((o) => o.lane));
      e.lane = 0;
      while (busy.has(e.lane)) e.lane++;
      group.push(e);
      until = Math.max(until, e.b);
      out.push(e);
    });
    close();
    return out;
  };
  const calendar = {
    label: "Calendar week", width: 1080,
    render(data) {
      const H = Number(data.hourHeight) || 52, days = list(data.days);
      const all = list(data.events).map((e) => ({ ...e, a: hours(e.start), b: hours(e.end) }));
      const from = Math.floor(data.from != null ? hours(data.from) : Math.min(9, ...all.map((e) => e.a)));
      const to = Math.ceil(data.to != null ? hours(data.to) : Math.max(17, ...all.map((e) => e.b)));
      const span = Array.from({ length: to - from }, (_, i) => from + i);
      const event = (e) => {
        const tall = (e.b - e.a) * H;
        return `<div class="${cx("mk-c-ev", tone(e.tone), e.lit && "mk-lit", tall < 40 && "mk-c-short")}" title="${esc(`${e.start} to ${e.end} ${e.title}`)}" style="top:${(e.a - from) * H + 1}px;height:${Math.max(18, tall - 3)}px;left:calc(${(e.lane / e.of) * 100}% + 2px);width:calc(${100 / e.of}% - 5px)"><b>${esc(e.title)}</b><span>${esc(e.start)} to ${esc(e.end)}</span></div>`;
      };
      return `${chrome(data.title || "Calendar")}${scroller("Calendar", `<div class="mk-c" style="--mk-days:${days.length};--mk-hour:${H}px"><div class="mk-c-corner"></div>${days.map((d) => `<div class="${cx("mk-c-day", d === data.today && "mk-on")}">${esc(d)}</div>`).join("")}<div class="mk-c-hours">${span.map((h) => `<span>${String(h).padStart(2, "0")}:00</span>`).join("")}</div>${days.map((d) => `<div class="mk-c-col" style="height:${span.length * H}px" role="group" aria-label="${esc(d)}">${lanes(all.filter((e) => e.day === d && e.b > from && e.a < to)).map(event).join("")}</div>`).join("")}</div>`, "", maxHeight(data, 520))}`;
    },
  };

  const diffRows = (text) => {
    let a = 1, b = 1;
    return String(text).replace(/\n$/, "").split("\n").map((line) => {
      const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
      if (hunk) {
        a = +hunk[1];
        b = +hunk[2];
        return { kind: "hunk", text: line };
      }
      const body = line.slice(1);
      if (line[0] === "+") return { kind: "add", b: b++, text: body };
      if (line[0] === "-") return { kind: "del", a: a++, text: body };
      return { kind: "same", a: a++, b: b++, text: body };
    });
  };
  const diff = {
    label: "Merge request", width: 1080,
    render(data) {
      const file = (f) => {
        const rows = diffRows(f.diff), on = numbers(f.lit), lang = f.lang || langOf(f.path);
        const talk = (r) => list(f.comments).filter((c) => (c.old != null ? r.a === c.old && r.kind !== "add" : r.b != null && r.b === c.line));
        const sum = (k) => rows.filter((r) => r.kind === k).length;
        const line = (r) => (r.kind === "hunk" ? `<div class="mk-g-ln mk-g-hunk"><span></span><span></span><span></span><span>${esc(r.text)}</span></div>`
          : `<div class="${cx("mk-g-ln", `mk-g-${r.kind}`, r.b != null && on.has(String(r.b)) && "mk-lit")}"><span class="mk-no">${r.a ?? ""}</span><span class="mk-no">${r.b ?? ""}</span><span>${{ add: "+", del: "-" }[r.kind] || " "}</span><span class="mk-tx">${paint(r.text, lang) || " "}</span></div>`);
        const cut = [];
        let run = [];
        const flush = () => {
          if (run.length) cut.push(`<div class="mk-g-run" data-mk-scroll="Changed lines"><div class="mk-g">${run.join("")}</div></div>`);
          run = [];
        };
        rows.forEach((r) => {
          run.push(line(r));
          const said = talk(r);
          if (!said.length) return;
          flush();
          cut.push(`<div class="mk-g-talk">${said.map((c) => `<div class="${cx("mk-m", c.lit && "mk-lit")}">${avatar(c.who)}<div><p class="mk-m-who"><b>${esc(c.who)}</b><time>${esc(c.time)}</time>${c.state ? tagOf(c.state) : ""}</p><p class="mk-m-tx">${rich(c.text)}</p></div></div>`).join("")}</div>`);
        });
        flush();
        return `<div class="mk-g-file"><p class="mk-g-path">${icon("page")}<b>${esc(f.path)}</b><span class="mk-t-ok">+${sum("add")}</span><span class="mk-t-crit">-${sum("del")}</span></p>${cut.join("")}</div>`;
      };
      return `<div class="mk-g-top"><p class="mk-g-title"><b>${rich(data.title)}</b>${data.id ? `<span>${esc(data.id)}</span>` : ""}</p><p class="mk-g-meta">${data.state ? tagOf(data.state) : ""}${data.author ? `<span>${esc(data.author)}</span>` : ""}${data.from ? `<span class="mk-g-br">${icon("branch")}${esc(data.from)} into ${esc(data.into || "main")}</span>` : ""}${list(data.checks).map(tagOf).join("")}</p></div>${scroller("Changed files", list(data.files).map(file).join(""), "mk-g-files", maxHeight(data, 560))}`;
    },
  };

  const settings = {
    label: "Settings form", width: 860,
    render(data) {
      const nav = list(data.nav);
      const control = (r, id) => {
        if (r.kind === "switch") return `<button type="button" role="switch" aria-checked="${!!r.value}" aria-labelledby="${id}" class="mk-sw"><i></i></button>`;
        if (r.kind === "select") return `<select aria-labelledby="${id}">${list(r.options).map((o) => `<option${o === r.value ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
        if (r.kind === "choice") return `<span class="mk-choice" role="radiogroup" aria-labelledby="${id}">${list(r.options).map((o) => `<label><input type="radio" name="${id}"${o === r.value ? " checked" : ""}>${esc(o)}</label>`).join("")}</span>`;
        if (r.kind === "button") return `<span class="mk-btn">${esc(r.value)}</span>`;
        return `<span class="mk-box">${esc(r.value) || "&nbsp;"}</span>`;
      };
      const row = (r) => {
        const id = `mk-set-${++serial}`;
        return `<div class="${cx("mk-row", r.lit && "mk-lit")}"><div><b id="${id}">${esc(r.label)}</b>${r.note ? `<span>${rich(r.note)}</span>` : ""}</div>${control(r, id)}</div>`;
      };
      return `${chrome(data.title || "Settings")}<div class="${cx("mk-split", !nav.length && "mk-solo")}">${nav.length ? `<div class="mk-side" data-mk-scroll="Settings pages">${nav.map((n) => `<span class="${cx("mk-f", n === data.page && "mk-on")}"><span>${esc(n)}</span></span>`).join("")}</div>` : ""}
        <div class="mk-main">${scroller("Settings", `${data.page ? `<p class="mk-h">${esc(data.page)}</p>` : ""}${list(data.groups).map((g) => `<div class="mk-group">${g.title ? `<p>${esc(g.title)}</p>` : ""}<div>${list(g.rows).map(row).join("")}</div></div>`).join("")}${data.buttons ? BLOCKS.buttons({ buttons: data.buttons }) : ""}`, "mk-pad", maxHeight(data, 520))}</div></div>`;
    },
    wire(root) {
      root.addEventListener("click", (e) => {
        const sw = e.target.closest(".mk-sw");
        if (sw) sw.setAttribute("aria-checked", String(sw.getAttribute("aria-checked") !== "true"));
      });
    },
  };

  const reveal = (box, item, padLeft = 0, padTop = 0) => {
    if (!box || !item) return;
    const a = box.getBoundingClientRect(), b = item.getBoundingClientRect();
    if (b.top < a.top + padTop) box.scrollTop -= a.top + padTop - b.top;
    else if (b.bottom > a.bottom) box.scrollTop += b.bottom - a.bottom + 8;
    if (b.width > a.width - padLeft) return;
    if (b.left < a.left + padLeft) box.scrollLeft -= a.left + padLeft - b.left;
    else if (b.right > a.right) box.scrollLeft += b.right - a.right + 8;
  };

  const make = (kind, spec) => (target, input = {}) => {
    const host = typeof target === "string" ? document.querySelector(target) : target;
    if (!host) throw new Error(`Mock.${kind}: no element for ${target}`);
    const figure = document.createElement("figure");
    let data = { ...input }, state = {}, undo = null, wantLit = true;
    const boxes = () => [...figure.querySelectorAll("[data-mk-scroll]")];
    const settle = () => {
      if (!figure.clientWidth) return;
      if (wantLit) boxes().reverse().forEach((box) => reveal(box, box.querySelector(".mk-lit"), 0, 28));
      wantLit = false;
      boxes().forEach((box) => {
        const over = box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1;
        if (!over || box.querySelector("button, select, input, [tabindex='0']")) return box.removeAttribute("tabindex");
        box.tabIndex = 0;
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", box.dataset.mkScroll);
      });
    };
    const draw = (toLit, focusKey) => {
      const kept = boxes().map((box) => [box.scrollLeft, box.scrollTop]);
      if (undo) undo();
      const look = !spec.fixed && ["light", "dark", "page"].includes(data.tone) ? data.tone : spec.tone || "page";
      figure.className = cx("mk", `mk-${kind}`, `mk-look-${look}`);
      figure.style.maxWidth = `${Number(data.width) || spec.width}px`;
      const caption = data.caption || "This is a drawing. Its content is invented.";
      figure.innerHTML = `<div class="mk-win" role="group" aria-label="Drawing: ${esc(data.label || spec.label)}">${spec.render(data, state)}</div><figcaption>${rich(caption)}</figcaption>`;
      if (!toLit) boxes().forEach((box, i) => kept[i] && ([box.scrollLeft, box.scrollTop] = kept[i]));
      undo = (spec.wire && spec.wire(figure.firstElementChild, data, state, draw)) || null;
      wantLit = !!toLit;
      settle();
      const again = focusKey && [...figure.querySelectorAll("[data-mk-key]")].find((el) => el.dataset.mkKey === focusKey);
      if (again) again.focus({ preventScroll: true });
    };
    host.replaceChildren(figure);
    draw(true);
    new ResizeObserver(settle).observe(figure);
    return {
      el: figure,
      update(patch = {}) {
        data = { ...data, ...patch };
        state = {};
        draw(true);
      },
    };
  };

  const kinds = { sheet, browser, terminal, code, database, api, chat, email, board, phone, paper, log, calendar, diff, settings };
  return Object.freeze(Object.fromEntries(Object.entries(kinds).map(([kind, spec]) => [kind, make(kind, spec)])));
})();
