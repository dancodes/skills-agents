# Interface components

`components.css` and `components.js` give a page its tabs, controls, code, tables, dialogs and messages. All classes start with `ui-`, and the script adds one global, `UI`. Both read the page tokens, so dark and light work without extra code.

Add `components` to the `use:` marker. Many components are markup only.

## Pick a component

| You need to | Use | How |
|---|---|---|
| switch between views of one subject | [Pill tabs](#tabs) | `UI.tabs`, look `pill` |
| switch parts inside a panel | [Underline tabs](#tabs) | look `line` |
| switch between 5 or more parts with long names | [Vertical tabs](#tabs) | look `side` |
| pick the example that a diagram shows | [Picker pills](#choices) | `UI.choice`, look `pick` |
| flip between 2 or 3 modes | [Segmented switch](#choices) | look `segment` |
| answer a question in a form mock-up | [Radio pills](#choices) | look `answer` |
| walk through a diagram | [Stepper](#stepper) | `UI.stepper` |
| collect or show input | [Form fields](#form-fields) | markup, `UI.field` |
| start an action | [Buttons](#buttons) | markup |
| copy text | [Copy button](#buttons) | `data-ui="copy"` |
| show a status | [Tag, dot](#status) | markup |
| show how far, or how long is left | [Progress, countdown](#progress-and-countdown) | `UI.progress`, `UI.countdown` |
| show 2 to 4 short facts side by side | [Cells](#cells-and-cards) | markup |
| link to several pages or parts | [Cards](#cells-and-cards) | markup |
| show a few numbers | [Stats](#stats) | markup |
| hide detail until asked | [Accordion](#accordion), or `expand` in a [table](#table) | markup |
| show a file or a snippet | [Code](#file-panel-and-code) | `UI.code` |
| compare two versions of a text | [Diff](#diff) | `UI.diff` |
| show a request or a response | [JSON](#json) | `UI.json` |
| list the fields of one thing | [Key-value list](#key-value-list) | markup |
| say where each part of a figure comes from | [Side list](#side-list) | `UI.from` |
| say that nothing is here, or that something failed | [Empty, error, notice](#messages) | markup |
| explain one term | [Tooltip](#messages) | `data-tip` |
| ask before an action, or show a detail | [Dialog](#dialog-and-toast) | `UI.dialog` |
| confirm an action | [Toast](#dialog-and-toast) | `UI.toast` |
| list rows that a reader sorts or filters | [Table](#table) | `UI.table` |
| show a path, a key, a person, a color code | [Small parts](#small-parts) | markup, `UI.avatar` |

`base.html` already has `.seg`, `.chip`, `.pane`, `.callout` and plain tables. Use a plain table when nobody needs to sort or filter it.

## Rules for every helper

- The first argument is an element or a selector. Each call fills that element.
- `label`, `title`, `text`, `path`, `note`, `code` and `data` are plain text. The helper escapes them.
- `html` options, `icon`, and the results of `html` and `expand` functions go in as HTML. Wrap outside text in `UI.esc(text)`.
- `icon` takes an SVG string: one from `icons.js`, or `UI.icon(name)`. It has `arrow` `check` `close` `copy` `chevron` `search` `info` `alert` `plus` `reset` `sort`, and every name in `icons.md` when the page also uses `icons`. In markup, write `<i data-ui-icon="info"></i>`.
- `tone` is `accent`, `ok`, `warn` or `crit`. Leave it out for grey. Use one or two tones per figure.
- Tabs, choices and steppers also send a bubbling `ui-change` event. Read `event.detail.value`.
- The page wires `data-ui` markup when it loads. After you add markup later, call `UI.init(element)`.
- Call each helper once per element, then use the object it returns.

## Tabs

Markup, when the panels already exist:

```html
<div data-ui="tabs" data-look="line" aria-label="Order">
  <button data-panel="p-items" aria-selected="true">Items</button>
  <button data-panel="p-parcel">Parcel</button>
</div>
<div class="ui-panels">
  <div id="p-items">Two books and a lamp.</div>
  <div id="p-parcel" hidden>Left the depot at 09:20.</div>
</div>
```

Script, when you want icons, counts or a dim second label:

```html
<div id="order-tabs"></div>
<script>
const tabs = UI.tabs("#order-tabs", {
  label: "Order views",
  items: [
    { id: "items", label: "Items", count: 3, icon: UI.icon("search"), text: "Two books and a lamp." },
    { id: "parcel", label: "Parcel", hint: "in transit", html: "<p>Left the depot at <b>09:20</b>.</p>" }
  ],
  onChange: id => console.log(id)
});
</script>
```

| Option | Default | Meaning |
|---|---|---|
| `items` | the buttons in the markup | `{ id, label, hint, count, icon, disabled }` plus one of `text`, `html` or `panel` (the id of an element) |
| `look` | `"pill"` | `"pill"`, `"line"`, `"side"` |
| `value` | first tab | id of the open tab. In markup, the panel id |
| `label` | none | name for screen readers. Always give one |
| `onChange(id)` | none | runs on each change and once at the start |

With `text` or `html`, the panels render in a `.ui-panels` element placed right after the target element. Returns `{ el, value, select(id) }`. Leave out `text`, `html` and `panel` to draw the content yourself in `onChange`.

For vertical tabs, wrap both parts so they sit side by side. Below 720px the tabs move on top.

```html
<div class="ui-side"><div id="help-tabs"></div></div>
<script>
UI.tabs("#help-tabs", { look: "side", label: "Help", items: [
  { id: "loan", label: "Borrow a book", text: "Take it to the desk." },
  { id: "late", label: "Late returns", count: 2, text: "Pay online or at the desk." }
] });
</script>
```

## Choices

One helper covers picker pills, the segmented switch and radio pills.

```html
<div id="example"></div>
<script>
UI.choice("#example", {
  label: "Example order",
  value: "gift",
  items: [
    { id: "plain", label: "Plain order", hint: "one item" },
    { id: "gift", label: "Gift order", hint: "two addresses" }
  ],
  onChange: id => console.log(id)
});
</script>
```

```html
<div data-ui="choice" data-look="segment" aria-label="Units">
  <button value="kg" aria-checked="true">Metric</button>
  <button value="lb">Imperial</button>
</div>
```

| Option | Default | Meaning |
|---|---|---|
| `items` | the buttons in the markup | strings, or `{ id, label, hint, count, icon, disabled }` |
| `look` | `"pick"` | `"pick"`, `"segment"`, `"answer"` |
| `value` | none | selected id, or a list of ids with `multi` |
| `multi` | `false` | several answers. In markup, `data-multi` and `aria-pressed="true"` |
| `label` | none | name for screen readers |
| `onChange(value)` | none | runs on each change, not at the start |

Returns `{ el, value, set(value, quiet) }`. Keep a segmented switch to 3 short labels: it does not wrap.

## Stepper

A bar with a title, `1 / 3`, Previous and Next. It holds no picture. Your `onChange` draws the step.

```html
<div id="walk"></div>
<script>
UI.stepper("#walk", {
  label: "Order steps",
  steps: [
    { title: "Order", text: "The shop stores the cart." },
    { title: "Pack", text: "The warehouse prints a label." },
    { title: "Ship", text: "The courier scans the parcel." }
  ],
  onChange: (i, step) => { document.title = step.title; }
});
</script>
```

Options: `steps` (a list, or a number for a bar without text), `index`, `label`, `onChange(i, step)`, which also runs at the start. Returns `{ el, index, go(i), next(), prev() }`. Call `go(i)` when a reader clicks a node of your diagram.

## Form fields

```html
<div class="ui-form">
  <div class="ui-field" data-state="required">
    <label class="ui-label" for="name">Name <code>buyer.name</code></label>
    <input class="ui-input" id="name" value="Ana Reyes" aria-required="true">
    <p class="ui-help">As printed on the parcel.</p>
  </div>
  <div class="ui-field" data-state="optional">
    <label class="ui-label" for="note">Note for the courier</label>
    <textarea class="ui-input" id="note"></textarea>
  </div>
  <div class="ui-field">
    <label class="ui-label" for="speed">Speed</label>
    <span class="ui-select"><select class="ui-input" id="speed"><option>Standard</option><option>Next day</option></select></span>
  </div>
  <div class="ui-field">
    <label class="ui-label" for="weight">Weight</label>
    <span class="ui-unit"><input class="ui-input" id="weight" type="number" value="2.4"><span>kg</span></span>
  </div>
  <div class="ui-field" id="locker">
    <label class="ui-label" for="locker-code">Locker code</label>
    <input class="ui-input" id="locker-code">
  </div>
  <div class="ui-field">
    <span class="ui-label" id="gift-l">Gift wrap</span>
    <div data-ui="choice" data-look="answer" aria-labelledby="gift-l"><button value="yes">Yes</button><button value="no">No</button></div>
  </div>
  <label class="ui-switch"><input type="checkbox" role="switch" checked><span>Email updates</span></label>
  <label class="ui-check"><input type="checkbox"><span>Leave at the door</span></label>
  <label class="ui-check"><input type="radio" name="pay"><span>Pay by card</span></label>
</div>
<script>
UI.field("#locker", { state: "hidden", text: "Shows when the delivery goes to a locker." });
</script>
```

`UI.field(el, { state, text })` sets one field to `required`, `optional`, `hidden`, `error` or `""`, writes the reason under it, and keeps the ARIA attributes right. `hidden` leaves the label and the reason in view and removes the control. The rules stay in your code: the helper does not validate.

## Buttons

```html
<div class="ui-row">
  <button type="button" class="ui-btn ui-btn-primary">Place order</button>
  <button type="button" class="ui-btn">Save cart</button>
  <button type="button" class="ui-btn ui-btn-ghost">Cancel</button>
  <button type="button" class="ui-btn ui-btn-danger">Delete</button>
  <button type="button" class="ui-icon-btn" aria-label="Reset"><i data-ui-icon="reset"></i></button>
  <button data-ui="copy" class="ui-btn" data-copy="PX-2041"></button>
  <button data-ui="copy" class="ui-icon-btn" data-copy-from="#some-code" aria-label="Copy the code"></button>
</div>
```

- Use one primary button per view. `ui-btn` also works on `<a>`.
- `.ui-row` puts items in a line that wraps. Add `ui-end` to an item to push it to the right.
- `UI.copy(button, textOrFunction)` wires a button from script. `UI.copyText(text)` copies and resolves to `true` or `false`.

## Status

```html
<span class="ui-tag" data-tone="ok">Delivered</span>
<span class="ui-tag">Draft</span>
<span class="ui-dot" data-tone="warn">Late</span>
<span class="ui-dot" data-tone="none">Not started</span>
```

Always write the status in words. The color only repeats it.

## Progress and countdown

```html
<div id="load"></div>
<div id="hold"></div>
<script>
const load = UI.progress("#load", { label: "Parcels sorted", value: 32, max: 80, format: (v, max) => `${v} of ${max}` });
load.set(60, "ok");
const hold = UI.countdown("#hold", { label: "The shop holds the cart", ms: 5000, start: true, onDone: () => UI.toast("The cart expired") });
</script>
```

- `UI.progress` options: `label`, `value`, `max` (100), `tone`, `format(value, max)`. Returns `{ el, value, set(value, tone) }`. `set(null)` shows a busy bar for unknown length.
- `UI.countdown` options: `label`, `ms`, `start`, `onDone`. Returns `{ el, left, running, start(), stop(), reset() }`. It shows tenths under 10 seconds and minutes above.

## Cells and cards

Cells share one outline. Use them for facts of equal weight.

```html
<div class="ui-cells">
  <div><code>orders.json</code><p>One entry per order.</p></div>
  <div><b>Courier</b><p>Scans each parcel twice.</p></div>
  <div><b>Library</b><p>Sends a reminder after 14 days.</p></div>
</div>
```

Cards hold a picture, a caption and an arrow. Give the arrow an `aria-label`.

```html
<div class="ui-cards">
  <article class="ui-card">
    <div class="ui-card-art"><svg width="120" height="60" viewBox="0 0 120 60" fill="none" stroke="currentColor" aria-hidden="true"><rect x=".5" y="10.5" width="44" height="39" rx="6"/><rect x="75.5" y="10.5" width="44" height="39" rx="6"/></svg></div>
    <div class="ui-card-foot"><p><b>Returns.</b> See how a parcel comes back.</p><a class="ui-arrow" href="#returns" aria-label="Open returns"></a></div>
  </article>
</div>
```

Set `style="--ui-min: 300px"` on the grid to change the least column width. A row that does not fill leaves an empty space, so choose a number of cells that fits.

## Stats

```html
<dl class="ui-stats">
  <div><dt>Orders today</dt><dd>1,204 <small data-tone="ok">+4%</small></dd></div>
  <div><dt>Late</dt><dd>17 <small>of 1,204</small></dd></div>
</dl>
```

## Accordion

It uses `<details>`, so it needs no script. Give every `<details>` the same `name` to keep one open at a time.

```html
<div class="ui-acc">
  <details open><summary>Return window <span class="ui-end">30 days</span></summary><div class="ui-acc-body">Count from the day of delivery.</div></details>
  <details><summary>Damaged parcel</summary><div class="ui-acc-body">Send a photo first.</div></details>
</div>
```

For rows that open inside a table, use `expand` in [Table](#table).

## File panel and code

```html
<div id="src"></div>
<script>
UI.code("#src", {
  path: "shop/pricing.py",
  note: "lines 12 to 15",
  start: 12,
  code: "def total(cart):\n    # Shipping is free above 50\n    fee = 0 if cart.sum > 50 else 4.9\n    return cart.sum + fee",
  lit: ["fee", { text: "50", tone: "warn", ref: "limit" }],
  mark: [14],
  notes: { 14: "The limit comes from the settings table." },
  comment: "#",
  copy: true
});
</script>
```

| Option | Default | Meaning |
|---|---|---|
| `code` | required | the text |
| `path`, `note` | none | left and right side of the header |
| `start` | `1` | number of the first line |
| `mark` | none | lines to mark, by shown number: `14`, `[14, 16]` or `{ from, to, tone }` |
| `lit` | none | text to highlight at every match: a string or `{ text, tone, ref }` |
| `notes` | none | `{ line: text }`, printed under the line |
| `comment` | none | prefix of comment lines, which turn grey |
| `numbers` | `true` | line numbers. A copied selection leaves them out |
| `wrap` | `true` | `false` keeps long lines and scrolls inside the panel |
| `copy` | `false` | copy button |

Returns `{ el, mark(lines) }`, so a stepper can move the marked line. The view has no syntax colors: highlight what the text talks about.

For other content in the same frame:

```html
<div class="ui-file">
  <div class="ui-file-head"><span class="ui-file-path">orders.csv</span><span class="ui-file-note">row 41</span></div>
  <div class="ui-file-body">The row has <mark class="ui-lit">3 items</mark>.</div>
</div>
```

## Diff

```html
<div id="change"></div>
<script>
UI.diff("#change", {
  path: "shop/shipping.yml",
  before: "country: ES\nfree_above: 50\nfee: 4.90\n",
  after: "country: ES\nfree_above: 40\nfee: 4.90\npickup: true\n",
  split: true
});
</script>
```

Options: `before`, `after`, `path`, `note` (default: the count of added and removed lines), `context` (3 lines), `split` (two columns, one column under 640px), `copy` (copies the new version). Returns `{ el, added, removed }`. It compares whole lines. Above about 2,000 changed lines on each side it shows one block removed and one added.

## JSON

```html
<div id="req"></div>
<script>
const req = UI.json("#req", {
  path: "POST /orders",
  note: "request",
  data: { id: "PX-2041", items: [{ sku: "LAMP", qty: 1 }], ship: { city: "Porto", express: false } },
  lit: ["ship.city", "sku"],
  open: 2
});
</script>
```

Options: `data`, `lit`, `open` (levels open at the start, all by default), `path`, `note`, `copy`. A `lit` entry is a full path such as `items[0].sku`, or a key name, which lights every key with that name. Returns `{ el, light(list) }`: `req.light(["items[0].qty"])` moves the highlight and opens the folds around it. Keep it under about 1,000 lines.

## Key-value list

```html
<dl class="ui-kv">
  <div><dt>Parcel</dt><dd>PX-2041</dd></div>
  <div><dt>Status</dt><dd><span class="ui-tag" data-tone="ok">Delivered</span></dd></div>
</dl>
```

It fits inside `.ui-file`. Set `style="--ui-key: 120px"` to change the width of the names.

## Side list

It says what each part of a figure is and where it comes from. An item with `ref` lights every element with the same `data-ref`.

```html
<div class="ui-split" id="label-figure">
  <div>
    <p>Parcel <mark class="ui-lit" data-ref="id">PX-2041</mark> goes to <mark class="ui-lit" data-ref="city">Porto</mark>.</p>
  </div>
  <div id="label-from"></div>
</div>
<script>
UI.from("#label-from", {
  title: "Where each part comes from",
  scope: "#label-figure",
  key: "links to an entry in this list",
  items: [
    { name: "PX-2041", text: "parcel number", source: "the label printer", ref: "id" },
    { name: "Porto", text: "delivery city", source: "the order form", ref: "city" }
  ]
});
</script>
```

Options: `items` (`{ name, text, source, ref }`), `title`, `scope` (default: the whole page), `key` (explains the highlight), `onChange(ref)`, which gets `null` when a reader clears the selection. Returns `{ el, light(ref) }`.

`.ui-split` works alone for any figure with a side column.

## Messages

```html
<div class="ui-empty"><b>No parcels yet</b>Add an order to see it here.</div>

<p class="ui-error" role="alert"><i data-ui-icon="alert"></i>The postcode needs 5 digits.</p>

<div class="ui-notice" data-tone="warn"><i data-ui-icon="alert"></i><div><b>The depot closes at 18:00.</b> Later parcels leave tomorrow.</div></div>

<p>The courier scans the <span data-tip="Stock keeping unit: one code per product">SKU</span>.</p>
<button type="button" class="ui-icon-btn" aria-label="Sync" data-tip="Sync now"><i data-ui-icon="reset"></i></button>
```

A tooltip opens on hover and on focus, and Escape closes it. Put only extra help in it, never a fact that the page needs.

## Dialog and toast

```html
<button type="button" class="ui-btn" id="del">Delete order</button>
<script>
document.getElementById("del").addEventListener("click", async () => {
  const answer = await UI.dialog({
    title: "Delete order PX-2041?",
    text: "The shop refunds the buyer today.",
    actions: [{ label: "Keep", value: "no" }, { label: "Delete", value: "yes", kind: "danger" }]
  }).result;
  if (answer === "yes") UI.toast("Order deleted", { tone: "ok", action: { label: "Undo", onClick: () => UI.toast("Order restored") } });
});
</script>
```

- `UI.dialog` options: `title`, `text` or `html`, `actions` (`{ label, value, kind }`, kind `primary`, `danger` or `ghost`), `wide`. Returns `{ el, close(value), result }`. `result` resolves to the value, or `null` when the reader leaves with Escape or a click outside. The last action gets the focus, or the first one when there is a `danger` action. Put `autofocus` on an input in `html` to change that.
- `UI.dialog("#my-dialog")` opens your own `<dialog id="my-dialog" aria-label="...">`. An element with `data-close="value"` closes it.
- `UI.toast(text, { tone, ms, action })` stays 4 seconds. `ms: 0` keeps it until the reader closes it. Returns `{ el, close() }`.

## Table

```html
<div id="orders"></div>
<script>
UI.table("#orders", {
  label: "Orders",
  filter: "Filter orders",
  facet: "status",
  sort: { key: "total", dir: "desc" },
  columns: [
    { key: "id", label: "Order", mono: true },
    { key: "buyer", label: "Buyer" },
    { key: "status", label: "Status", html: r => `<span class="ui-tag" data-tone="${r.status === "Late" ? "warn" : "ok"}">${UI.esc(r.status)}</span>` },
    { key: "total", label: "Total", align: "right", format: v => v.toFixed(2) }
  ],
  rows: [
    { id: "PX-2041", buyer: "Ana Reyes", status: "Delivered", total: 48.5, note: "Left with a neighbor." },
    { id: "PX-2042", buyer: "Tom Okafor", status: "Late", total: 120, note: "The van broke down." }
  ],
  expand: r => UI.esc(r.note)
});
</script>
```

| Option | Default | Meaning |
|---|---|---|
| `columns` | required | `{ key, label, align: "right", mono, wrap, sort: false, value(row), format(value), html(row) }` |
| `rows` | required | plain objects |
| `filter` | `false` | `true`, or the placeholder text. Every typed word must match some column |
| `facet` | none | a key. Its values become pills above the table |
| `sort` | none | `{ key, dir }` at the start |
| `expand(row)` | none | HTML for a row that opens |
| `pageSize` | all | rows before a "Show more" button |
| `empty` | `"No rows match"` | text for an empty result |
| `label` | `"Table"` | name for screen readers |

Returns `{ el, rows, setRows(rows) }`. Filter and sort read `value(row)` or `row[key]`, not the HTML. A wide table scrolls inside its frame. `setRows` does not rebuild the facet pills. Set `pageSize` above 300 rows.

## Small parts

```html
<nav class="ui-crumbs" aria-label="Breadcrumb"><ol><li><a href="#shop">Shop</a></li><li><a href="#orders">Orders</a></li><li aria-current="page">PX-2041</li></ol></nav>

<ul class="ui-legend">
  <li style="--ui-c: var(--accent)">Selected</li>
  <li data-mark="box">Step</li>
  <li data-mark="line">Always runs</li>
  <li data-mark="dash">Runs on error</li>
</ul>

<p>Press <kbd class="ui-kbd">Esc</kbd> to close.</p>

<span class="ui-avatars" id="team"></span>
<script>
document.getElementById("team").innerHTML = UI.avatar("Ana Reyes") + UI.avatar("Tom Okafor", { tone: "accent" });
</script>
```

Legend marks: a dot by default, or `box`, `fill`, `line`, `dash`. Set the color with `--ui-c`.

## Keyboard

- Tabs and single choices take one Tab stop. Arrow keys, Home and End move and select.
- `Tab` goes from a tab to its panel.
- A dialog keeps the focus inside, closes on Escape and gives the focus back.
- No component listens to keys on the whole page, except Escape while a tooltip is open.
