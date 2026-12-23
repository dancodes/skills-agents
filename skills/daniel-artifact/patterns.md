# Explanation patterns

Use these when a reader must understand how something works, and a paragraph
or a still picture leaves them guessing. `patterns.js` + `patterns.css` add one
global, `Pattern`. Every pattern takes an element and an options object, draws
into the element, and returns a handle.

## Pick a pattern

| The reader must understand | Pattern |
|---|---|
| Where a value comes from and what each stage does to it | `follow` |
| Which answers show, hide or require other fields | `playground` |
| How a line in one place becomes something in another place | `linked` |
| What happens after an action, how long it takes, how it fails | `simulate` |
| What a change does to a screen, a file or a rule | `compare` |
| How a state changes step by step over time | `scrubber` |
| How much an output moves when an input moves | `whatif` |
| A fact that most people guess wrong | `reveal` |
| What the parts of one picture or screen are | `annotate` |
| A system too big for one picture | `zoom` |

A list, a table or one still diagram is better when the reader only needs to
look something up. Use one pattern per question. Two or three on a page is
plenty.

## Rules

- **The first state already shows something.** Start on a filled item, a
  finished run or a middle frame. Never start on an empty panel with "Click to
  begin".
- **Use real names and values.** Take them from the code or data you explain.
  Read the real rule, delay and message, and do not invent them. The samples
  below are invented only because this file is generic.
- **Say every simplification on screen.** "This shows 3 of the 12 fields."
  `note` puts that line under the figure.
- **Label a simulation.** `simulate` always shows the tag "Simulation". When a
  delay is a guess, write that in `note`.
- **Follow one thing.** One order through seven stations teaches more than
  seven general descriptions. Offer 2 or 3 items that take different paths.
- **Mark what moved.** Put « » around the parts that came from an earlier
  stage. Mark a few, or the marks mean nothing.
- **Show the failure too.** Give `simulate` a refusal and give `follow` an item
  that takes the other branch.
- **Keep labels short.** A title names the thing. Do not add a slogan or a
  subtitle.

## Set up

Add `patterns` to the `use:` marker, and `icons` for the icons below.
The page needs the tokens from `base.html`. Give each
pattern an empty `<div>` in a visible container.

Text options are plain text: the pattern escapes them, turns `` `code` `` into
code and `**words**` into bold. Options named `html`, `body`, `figure`,
`render`, `idle` and `icon` take raw HTML (`html`, `body`, `figure` and
`render` also take a DOM node), so escape data there with `Pattern.esc`.
Functions may replace most of these values.

Helpers that return an HTML string:

- `Pattern.file({ path, note, code, foot })`: a file panel. `«x»` in `code`
  becomes a highlight.
- `Pattern.rows([[name, value, tone]])`: name and value rows. `tone` is `ok`,
  `warn` or `crit`.
- `Pattern.field(field, value)`: a labelled control. Inside a `follow` body it
  writes to `ctx.state`.
- `Pattern.esc(text)`: escapes text.

`Pattern.judge(rule, answers)` returns `"true"`, `"false"` or `"unanswered"`.

Every handle has `root`, `get()` and `destroy()`. Calling a pattern again on
the same element replaces the old one. `onChange` works on every pattern.

A **field** is `{ id, label, type, options, unit }`. `type` is `choice`,
`yesno`, `select`, `number` or `text`. An option is a value or
`[value, label]`. `yesno` stores `"yes"` or `"no"`.

## follow

One item moves through stations. The map lights the current station and the
links into it, the body shows the item there, and the side list says where each
part came from.

```js
Pattern.follow(document.getElementById("follow"), {
  label: "Follow one order",
  pickLabel: "Order",
  items: [
    { id: "mug", label: "Blue mug", kind: "in stock", about: "Ana orders a mug that sits on the shelf.", sku: "MUG-04", price: 12,
      state: { qty: 2 }, path: ["cart", "order", "stock", "parcel", "email"] },
    { id: "lamp", label: "Desk lamp", kind: "made to order", about: "Ben orders a lamp that the workshop must build first.", sku: "LMP-11", price: 80,
      state: { qty: 1 }, path: ["cart", "order", "workshop", "parcel", "email"] },
  ],
  stations: [
    { id: "cart", name: "Cart", icon: icon("cart"), text: "The buyer picks an amount. Change it, then go on.",
      body: (item, ctx) => Pattern.field({ id: "qty", label: item.label, options: [1, 2, 3] }, ctx.state.qty),
      from: item => [[item.sku, "from the product page"]] },
    { id: "order", name: "Order", icon: icon("receipt"), text: "The shop turns the cart into an order and fixes the price.",
      body: (item, ctx) => Pattern.file({ path: "order 1042", note: "JSON", code: `{\n  "sku": "«${item.sku}»",\n  "qty": «${ctx.state.qty}»,\n  "total": ${item.price * ctx.state.qty}\n}` }),
      from: (item, ctx) => [["qty", "from the cart"], ["total", `the shop computes ${item.price} x ${ctx.state.qty}`]] },
    { id: "stock", name: "Stock", tag: "on the shelf", icon: icon("box"), text: "The stock service holds the items for 30 minutes.",
      body: (item, ctx) => Pattern.rows([["Shelf", "B7"], ["Held", `«${ctx.state.qty}»`, "ok"]]),
      from: () => [["Held", "`qty` of the order"]] },
    { id: "workshop", name: "Workshop", lane: 1, tag: "build first", icon: icon("gear"), text: "The workshop builds the item, which takes 4 days.",
      body: (item, ctx) => Pattern.rows([["To build", `«${ctx.state.qty}»`], ["Ready", "in 4 days", "warn"]]),
      from: () => [["To build", "`qty` of the order"]] },
    { id: "parcel", name: "Parcel", icon: icon("package"), text: "A packer prints the label and closes the box.",
      body: (item, ctx) => Pattern.rows([["Contents", `«${ctx.state.qty} x ${item.sku}»`], ["Tracking", "PX 88 201"]]),
      from: () => [["Contents", "from the order"], ["Tracking", "the carrier gives this number"]] },
    { id: "email", name: "Email", icon: icon("mail"), text: "The buyer gets the tracking number.",
      body: () => Pattern.file({ path: "To the buyer", code: "Your parcel is on its way.\nTrack it with «PX 88 201»." }),
      from: () => [["PX 88 201", "from the parcel"]] },
  ],
  links: [["cart", "order"], ["order", "stock"], ["order", "workshop"], ["stock", "parcel"], ["workshop", "parcel"], ["parcel", "email"]],
  station: "order",
  minHeight: 220,
  note: "This demo leaves out payment. Order numbers are samples.",
});
```

| Option | Meaning |
|---|---|
| `items` | `{ id, label, kind, about, state, path }` and your own data. `path` lists the stations this item visits. The rest turn dashed. |
| `stations` | `{ id, name, icon, text, body, from, lane, col, tag }`. `body(item, ctx)`, `text(item, ctx)` and `from(item, ctx)` may read `ctx.state`. `from` gives `[[name, source]]`. |
| `links` | `[[from, to]]`. Default: each station to the next. |
| `lane` | 0 is the main row. 1 and 2 sit below it. |
| `col` | Column. The links decide it when you leave it out. |
| `tag` | A small label over or under the station. |
| `item`, `station` | Where to start. |
| `sideTitle`, `key` | Text of the side list. The highlight line shows only when the station body has a `«mark»`; `key: false` drops it. |
| `minHeight` | Height in px that stops the page from jumping between stations. |

`ctx` is `{ state, item, station, refresh }`. Each item keeps its own `state`. A
control writes text to it, so use `Number()` before you add.
The handle has `go(stationId)` and `pick(itemId)`. Limits: 8 stations, 3 lanes,
names of 12 letters. Links must go forward. Do not put a station directly under
a fork in a lane that a longer link passes. The map turns into a vertical list
when the names do not fit.

## playground

A live form next to a tree of what depends on what. The rule of the selected
field shows each clause as true, false or unanswered.

```js
Pattern.playground(document.getElementById("playground"), {
  label: "Delivery form",
  fields: [
    { id: "method", label: "Delivery", type: "choice", options: [["home", "Home"], ["locker", "Locker"], ["shop", "Shop pickup"]], required: true },
    { id: "street", label: "Street", type: "text", required: true, when: { op: "eq", field: "method", value: "home" } },
    { id: "floor", label: "Floor", type: "number", when: { op: "exists", field: "street" } },
    { id: "lift", label: "Is there a lift?", type: "yesno", when: { op: "gt", field: "floor", value: 2 },
      required: { op: "gt", field: "weight", value: 20 } },
    { id: "locker", label: "Locker size", type: "choice", options: ["Small", "Large"], required: true, when: { op: "eq", field: "method", value: "locker" } },
    { id: "weight", label: "Weight", type: "number", unit: "kg", required: true },
    { id: "helper", label: "Second driver", type: "yesno",
      when: { op: "and", args: [{ op: "ne", field: "method", value: "shop" }, { op: "or", args: [{ op: "gt", field: "weight", value: 30 }, { op: "eq", field: "lift", value: "no" }] }] } },
  ],
  answers: { method: "home", street: "12 Hill Road", floor: 4, weight: 24 },
  selected: "helper",
  hidden: "clear",
  note: "This demo has 7 of the form's fields. An answer clears when its field hides.",
});
```

| Option | Meaning |
|---|---|
| `fields` | A field plus `when` (rule that shows it) and `required` (`true` or a rule). |
| `answers` | Starting answers. Reset goes back to them. |
| `selected` | The field whose rule shows first. |
| `hidden` | `"keep"` (default) keeps a hidden field's answer but rules cannot see it. `"clear"` empties it and says so. |
| `titles` | `{ form, tree, rule }` pane titles. |
| `tag` | The label over the form. Default "Sample answers". |

Rules: `{ op: "and" | "or" | "not", args }`,
`{ op: "eq" | "ne" | "gt" | "lt" | "gte" | "lte" | "in", field, value }` (for
`in`, `value` is an array of the accepted answers) and
`{ op: "exists", field }`. A blank answer makes a comparison unanswered. `and`
is false when one part is false, and `or` is true when one part is true, even
if other parts are unanswered. `exists` is never unanswered. A
field that is off the form counts as blank, so a rule that reads it stays
unanswered. If the system you
explain treats blanks another way, say so in `note` or do not use this pattern.

A field sits in the tree under the first field its rule names. "also reads"
lists the others. The handle has `set(id, value)` and `select(id)`. Limits:
about 10 fields and 3 levels.

## linked

Two or three panes. Pick an item and its counterparts light up, with a
connector between them. One pane may let the reader switch entries off and
reorder them, and the other panes follow.

```js
const columns = [
  { id: "cover", title: "cover", code: "{ column: «cover», width: 40 }", label: "Cover" },
  { id: "title", title: "title", code: "{ column: «title», sort: true }", label: "Title" },
  { id: "due", title: "due", code: "{ column: «due_on», format: date }", label: "Due" },
];
const cells = { cover: "Blue cloth", title: "Birds of the Coast", due: "14 March" };
Pattern.linked(document.getElementById("linked"), {
  label: "Loan list",
  panes: [
    { title: "Record", note: "One loan in the library", items: [
      { id: "cover", title: "Cover", meta: "`cover`, text" },
      { id: "title", title: "Title", meta: "`title`, text" },
      { id: "due", title: "Due date", meta: "`due_on`, date" },
      { id: "fine", title: "Fine", meta: "`fine_cents`, number" }] },
    { title: "List settings", note: "Turn a line off, or move it", edit: true, width: 1.4, items: columns },
    { title: "On screen", note: "What the reader sees", empty: "The list does not show this",
      items: ({ active }) => active.map(c => ({ id: c.id, title: c.label, meta: cells[c.id] })) },
  ],
  selected: "due",
  note: "The real list has 9 columns. This shows 3.",
});
```

| Option | Meaning |
|---|---|
| `panes` | `{ title, icon, note, items, width, edit, empty }`. `width` is a share, default 1. |
| `items` | A list, or a function of `{ active, off, order }` that returns one. Each is `{ id, key, keys, title, meta, code, html }`. |
| `key`, `keys` | Items with the same key belong together. Default: the `id`. |
| `edit` | `true` on one pane adds switches and arrows. `"switch"` or `"order"` adds only one of them. That pane needs a list, not a function. |
| `off` | Ids that start switched off. |
| `selected` | The key that starts lit. |

The handle has `select(key)`. In a narrow space the panes stack, the connectors
go away and each lit item gets a "See it in" button. Do not put scrolling
panes inside: the connectors would point at hidden rows.

## simulate

A change moves through cards: it waits for a pause, then runs each stage, and
ends saved or refused. The reader can slow time down and pick the outcome.

```js
Pattern.simulate(document.getElementById("simulate"), {
  label: "Save an address",
  title: "Address form",
  fields: [
    { id: "city", label: "City", type: "text", value: "Porto" },
    { id: "gate", label: "Gate code", type: "text", value: "4471" },
  ],
  before: { gate: "2210" },
  debounce: 800,
  slow: 5,
  stages: [
    { id: "diff", name: "Find changes", ms: 200, body: c => Pattern.rows(c.changes.length ? c.changes.map(x => [x.label, `${x.from} to «${x.to}»`]) : [["Changes", "none"]]) },
    { id: "send", name: "Request", ms: 600, body: c => Pattern.file({ path: "PATCH /address/7", code: `{\n${c.changes.map(x => `  "${x.id}": "«${x.to}»"`).join(",\n")}\n}` }) },
    { id: "store", name: "Address book", ms: 300,
      idle: c => Pattern.rows([["City", c.stored.city], ["Gate code", c.stored.gate]]),
      body: (c, status) => { const v = status === "done" ? c.values : c.stored; return Pattern.rows([["City", v.city], ["Gate code", v.gate]]); } },
  ],
  refusals: [{ id: "locked", label: "Refuse", at: "store", message: "The parcel already left, so the address is locked.", back: "The address did not change. Your text stays in the form." }],
  note: "The 800 ms wait is real. The other times are samples.",
});
```

| Option | Meaning |
|---|---|
| `title`, `icon`, `fields` | The first card. Each field also has `value`. |
| `before` | Older stored values. The first state is a finished run from `before` to `value`. |
| `debounce` | Wait in ms after the last edit. Default 1000. |
| `stages` | `{ id, name, icon, ms, body(ctx, status), idle(ctx) }`. `status` is `running`, `done` or `refused`. `idle` draws a card that has not run. |
| `refusals` | `{ id, label, at, message, back }`. `at` is the stage that refuses, `message` shows there and `back` shows in the first card. |
| `slow` | Slow time factor. Default 5. |
| `cardWidth` | Smallest card width in px. Default 200. |
| `waitLabel`, `runLabel` | Text of the wait and of the run button. |

`ctx` is `{ values, before, changes, stored, outcome, phase }`. `changes` is
`[{ id, label, from, to }]`. "Send again" and the outcome pills replay the last
change when nothing new waits. An edit during a run waits for the run to end,
then starts a new wait. If the real system cancels or overlaps requests, say so
in `note`. Limits: 5 stages. The red line back to the first card shows only when
all cards fit in one row; the messages always show.

## compare

```js
const receipt = (rows, total) => Pattern.rows(rows.concat([["Total", total]]));
Pattern.compare(document.getElementById("compare"), {
  label: "Receipt",
  mode: "switch",
  before: { label: "Before", html: receipt([["Blue mug", "12.00"], ["Shipping", "4.90"]], "16.90") },
  after: { label: "After", html: receipt([["Blue mug", "12.00"], ["Shipping", "«0.00»"]], "«12.00»") },
  changes: ["Orders over 10.00 ship free.", "The shipping line stays, so the buyer sees the saving."],
});
```

| Option | Meaning |
|---|---|
| `before`, `after` | `{ label, html }` |
| `mode` | `"switch"` (default) has Before, After and Both. `"slider"` lays one over the other with a line to drag. |
| `start` | `"before"`, `"after"` or `"both"`, or 0 to 100 for the slider. |
| `changes` | A short list under the figure. |

Use the slider only when both sides have the same size and layout, such as two
screenshots or two drawings of one screen. Text that differs in length is
hard to read across the line. Buttons inside a slider do not work. The handle
has `set(value)`.

## scrubber

```js
const shelf = f => `<svg viewBox="0 0 600 120" style="display:block;width:100%;max-width:640px;margin:auto" role="img" aria-label="${f.free} of 6 lockers free">` +
  [0, 1, 2, 3, 4, 5].map(i => `<rect x="${i * 100 + 6}" y="10" width="88" height="100" rx="8" fill="${f.used.includes(i) ? "var(--accent-soft)" : "none"}" stroke="${f.used.includes(i) ? "var(--accent)" : "var(--line-strong)"}"/>`).join("") + "</svg>";
Pattern.scrubber(document.getElementById("scrubber"), {
  label: "Lockers over one day",
  rangeLabel: "Time of day",
  frames: [
    { at: "08:00", label: "Empty", used: [], free: 6, text: "The driver has not arrived." },
    { at: "09:30", label: "Drop", used: [0, 1, 2, 3], free: 2, text: "The driver leaves 4 parcels." },
    { at: "12:15", label: "Pickup", used: [1, 3], free: 4, text: "Two people collect at lunch." },
    { at: "17:40", label: "Second drop", used: [0, 1, 2, 3, 4, 5], free: 0, text: "Four more parcels fill the wall." },
    { at: "20:00", label: "Evening", used: [4], free: 5, text: "One parcel stays overnight." },
  ],
  start: 1,
  every: 1400,
  render: f => shelf(f),
});
```

| Option | Meaning |
|---|---|
| `frames` | `{ label, at, text }` and your own data. |
| `render(frame, index, previous)` | Returns the picture. Compare with `previous` to mark what changed. |
| `start`, `every`, `loop` | First frame, ms per frame, and whether play starts over. |
| `minHeight` | Height in px that stops jumps. |

The handle has `go(index)`, `play()` and `pause()`. Play never starts by
itself. Each step redraws the picture, so a CSS transition between frames does
not run. Limits: 3 to 30 frames.

## whatif

```js
Pattern.whatif(document.getElementById("whatif"), {
  label: "Shipping price",
  inputs: [
    { id: "weight", label: "Weight", min: 1, max: 30, step: 1, value: 8, unit: "kg" },
    { id: "distance", label: "Distance", min: 10, max: 800, step: 10, value: 240, unit: "km" },
  ],
  compute: v => { const price = 4 + v.weight * 0.6 + v.distance * 0.02; return { price, perKg: price / v.weight }; },
  formula: "price = 4 + weight x 0.6 + distance x 0.02",
  outputs: [
    { id: "price", label: "Price", format: n => n.toFixed(2), tone: n => n > 20 ? "warn" : "" },
    { id: "perKg", label: "Price per kg", format: n => n.toFixed(2) },
  ],
  chart: { x: "weight", y: "price", limit: { value: 20, label: "manager approves above 20" } },
  presets: [{ label: "Letter box", values: { weight: 1, distance: 40 } }, { label: "Heavy, far", values: { weight: 28, distance: 700 } }],
  note: "The formula is a sample.",
});
```

| Option | Meaning |
|---|---|
| `inputs` | `{ id, label, min, max, step, value, unit, format }`, all numbers. |
| `compute(values)` | Returns `{ outputId: number }`. Keep it pure and fast: the chart calls it 122 times per move. |
| `outputs` | `{ id, label, unit, format, tone }`. `tone(value, values)` returns `ok`, `warn`, `crit` or `""`. |
| `chart` | `{ x, y, label, limit: { value, label } }`. The curve sweeps input `x` and holds the others. A dashed curve shows the start. |
| `presets` | `{ label, values }`. Missing inputs go back to their start. |
| `formula` | The formula as text. Show it when it fits on 3 lines. |

The handle has `set(values)`. The reader can drag on the chart too. The chart
is one line; use a chart page for anything more.

## reveal

```js
Pattern.reveal(document.getElementById("reveal"), {
  label: "Library questions",
  questions: [
    { ask: "A reader returns a book 3 days late. What does the library charge?", options: ["Nothing", "One fee", "Three daily fees"], answer: 0, why: "The first 5 late days are free." },
    { ask: "How many of 100 loans come back late?", min: 0, max: 100, step: 1, unit: "loans", answer: 18, within: 4, why: "Most people renew online before the date." },
  ],
});
```

| Option | Meaning |
|---|---|
| `ask`, `why`, `html` | The question, the reason, and an optional figure shown with the answer. |
| `options`, `answer` | Choices and the index of the right one. |
| `min`, `max`, `step`, `unit`, `format`, `answer`, `within`, `start` | A number guess. `within` is how far off still counts as right. |

Use it for facts that surprise people. Do not hide something the reader needs
to do their work. The page source holds the answers.

## annotate

```js
Pattern.annotate(document.getElementById("annotate"), {
  label: "Parcel label",
  figure: `<svg viewBox="0 0 520 260" width="100%" role="img" aria-label="A parcel label" font-family="var(--sans)">
    <rect x="1" y="1" width="518" height="258" rx="10" fill="var(--panel)" stroke="var(--line-strong)"/>
    <g id="lb-to"><rect x="24" y="24" width="250" height="84" fill="transparent"/><text x="32" y="52" font-size="18" fill="var(--ink)">Ana Reis</text><text x="32" y="80" font-size="16" fill="var(--muted)">12 Hill Road, Porto</text></g>
    <g id="lb-zone"><rect x="396" y="24" width="98" height="70" rx="6" fill="none" stroke="var(--line-strong)"/><text x="445" y="70" font-size="30" text-anchor="middle" fill="var(--ink)">N4</text></g>
    <g id="lb-code">${Array.from({ length: 44 }, (_, i) => `<rect x="${32 + i * 10.4}" y="150" width="${i % 3 ? 3 : 6}" height="80" fill="var(--ink)"/>`).join("")}</g></svg>`,
  marks: [
    { at: "#lb-to", title: "Address", text: "The driver reads this at the door." },
    { at: "#lb-zone", title: "Zone", text: "The depot sorts by zone before it reads the street." },
    { at: "#lb-code", title: "Barcode", text: "Every scan of this code adds one tracking event." },
  ],
});
```

| Option | Meaning |
|---|---|
| `figure` | SVG, HTML, a DOM node, or `<img style="width:100%;display:block">`. |
| `marks` | `{ title, text }` plus a place: `at`, a CSS selector inside the figure, or `x` and `y` in percent, with optional `w` and `h` for the outline. |
| `pin` | `"right"` moves the number to the right corner of the outline. |
| `start` | Index of the first open note. |

Prefer `at`: the number stays on its target at every width. Limits: 7 marks,
and targets at least 24 px apart. The handle has `go(index)`.

## zoom

```js
Pattern.zoom(document.getElementById("zoom"), {
  label: "The shop",
  root: { id: "shop", label: "Shop", text: "Four services run the shop.", children: [
    { id: "web", label: "Store front", text: "Pages the buyer sees.", to: "orders", children: [
      { id: "search", label: "Search", text: "Finds products by name.", html: () => Pattern.rows([["Index refresh", "every 5 minutes"], ["Results per page", "24"]]) },
      { id: "cart", label: "Cart", text: "Holds items until checkout." }] },
    { id: "orders", label: "Orders", text: "Owns every order and its state.", to: ["stock", "mail"], children: [
      { id: "price", label: "Pricing", text: "Adds discounts and tax." },
      { id: "state", label: "State", text: "Moves an order from paid to sent.", html: () => Pattern.file({ path: "states", code: "new -> paid -> packed -> sent" }) }] },
    { id: "stock", label: "Stock", text: "Counts what is on the shelves." },
    { id: "mail", label: "Mail", text: "Sends the buyer updates." },
  ] },
  note: "This leaves out the admin pages.",
});
```

A node is `{ id, label, icon, text, summary, html, children, to }`. A box opens
when it has `children` or `html`. `summary` replaces `text` on the closed box.
`to` names siblings that this one sends to. `start: ["orders"]` opens on a
level. The handle has `go(["orders", "state"])`. Limits: 4 levels and about 9
boxes per level. For a drawn map of the same system, put a diagram in the
root's `html`.

## Combine patterns

A `body` or `html` may return a DOM node that holds another pattern:

```js
const node = document.createElement("div");
Pattern.compare(node, { before: { html: "Paper slip" }, after: { html: "Barcode" } });
Pattern.zoom(document.getElementById("nested"), { root: { id: "a", label: "Returns desk", html: node } });
```

## Test a pattern

1. Read the first state without touching anything. It must already teach
   something.
2. Click every item, outcome and preset. For `playground`, find a set of
   answers that makes each rule true, false and unanswered, and compare with
   the real system.
3. Use only the keyboard: Tab reaches every control, the ring shows, and focus
   stays put after each press. The arrow keys move along the `follow` map.
4. Screenshot dark and light, at 1280 and 390 wide.
   `document.documentElement.scrollWidth` must equal `innerWidth`.
5. Look at the console. It must be empty.
6. Compare every value on screen with its source.
