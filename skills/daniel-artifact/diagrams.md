# Diagrams

`diagrams.js` draws diagrams from plain objects: outlined boxes, small icons and
right-angle connectors that stop short of the boxes. It measures the text, places
everything, and redraws when the width changes.

Add `diagrams` to the `use:` marker. It brings `icons` with it.

The only global is `diagrams`. Every kind has the same call:

```
const d = diagrams.flow(element, spec);
```

## Pick a kind

| What you want to show | Kind |
|---|---|
| Steps, forks, joins, a request path, a data pipeline | `flow` |
| What depends on what, with a condition on each branch | `tree` |
| Who calls whom, in order | `sequence` |
| The parts of a system, stacked from user to storage | `layers` |
| The statuses one thing can have, and what moves it between them | `states` |
| Progress through steps, or dated events | `timeline` |
| A process that passes between people or teams | `swimlanes` |
| What a change adds and removes | `compare` |
| Two or three plain steps | A sentence. Skip the diagram |
| Numbers | A chart. See `chart-*` in `icons.md` for icons only |

## Options every kind takes

| Option | Meaning |
|---|---|
| `label` | Name of the figure for screen readers. Always set it. |
| `caption` | One plain sentence under the figure. |
| `frame` | `true` puts an outline around the figure. |
| `onSelect(id, node)` | Makes boxes into buttons. Not in `sequence`. |

Boxes, called nodes, take:

| Field | Meaning |
|---|---|
| `id` | Required, unique. |
| `label` | Required. Two to four words. |
| `sub` | Second line in mono, for a file, a path or a command. |
| `icon` | A name from `icons.md`. |
| `state` | `current`, `done`, `warn`, `error`, `pending` or `off`. A status icon replaces the icon, except for `current`. |
| `tag` | Short word at the right end of the box. |
| `href` | Makes the box a link, such as `#payments`. |

Edges take `from`, `to`, `label`, `dashed: true` for an optional step, and `id`
when two edges join the same two nodes.

## Methods every handle has

| Method | What it does |
|---|---|
| `light(ids)` | Lights nodes, and the edges between them. Pass edge keys such as `"cart>order"` to choose the edges yourself. `light([])` clears it. |
| `setState(id, state, tag)` | Changes one node. `null` clears the state. Leave out `tag` to keep it. |
| `select(id)` | Outlines one box. |
| `update(spec)` | Draws a new spec in the same element. |
| `redraw()` / `destroy()` | Measures again / removes the figure. |

`timeline` has no `light`. `sequence` has no `setState` or `select`. In `compare`, call `setState`
and `select` on `d.before` or `d.after`.

## flow

Leave out `col` and `row` and the renderer places the nodes: columns follow the
edges, and rows share the height. Set `col` and `row` on a node to move it.
`row: 0.5` sits between two rows.

```js
const d = diagrams.flow(document.getElementById("order-flow"), {
  label: "How the shop handles an order",
  nodes: [
    { id: "cart", label: "Cart", icon: "cart" },
    { id: "order", label: "Create order", sub: "POST /orders", icon: "server" },
    { id: "pay", label: "Take payment", icon: "card" },
    { id: "stock", label: "Reserve stock", icon: "box" },
    { id: "ship", label: "Ship parcel", icon: "truck" },
  ],
  edges: [
    { from: "cart", to: "order" },
    { from: "order", to: "pay" },
    { from: "order", to: "stock" },
    { from: "pay", to: "ship" },
    { from: "stock", to: "ship" },
  ],
  onSelect: (id) => d.light([id]),
});
d.light(["cart", "order", "pay", "ship"]);
```

`stack: true` forces the vertical layout. Without it, the figure turns vertical
when the boxes no longer fit side by side.

To step through a flow, keep a list of stops and call `light` for each one:

```js
const stops = [["read"], ["read", "check"], ["read", "check", "save"]];
const box = document.getElementById("import-flow");
const steps = diagrams.flow(box, {
  label: "Import a book list",
  nodes: [
    { id: "read", label: "Read file", sub: "books.csv", icon: "csv" },
    { id: "check", label: "Check rows", icon: "check-circle" },
    { id: "save", label: "Save books", icon: "database" },
  ],
  edges: [{ from: "read", to: "check" }, { from: "check", to: "save" }],
});
let at = 0;
const next = document.createElement("button");
next.textContent = "Next";
next.onclick = () => { at = (at + 1) % stops.length; steps.light(stops[at]); };
box.after(next);
steps.light(stops[0]);
```

## tree

Give each node a `parent`. `edge` is the condition on the line to it. Branches to
`off` and `pending` nodes turn dashed.

```js
const fields = diagrams.tree(document.getElementById("delivery-fields"), {
  label: "Which delivery questions the form asks",
  nodes: [
    { id: "method", label: "Delivery method", sub: "method", state: "done", tag: "required" },
    { id: "address", parent: "method", edge: "is Courier", label: "Address", state: "warn", tag: "required" },
    { id: "door", parent: "address", edge: "is a flat", label: "Door code", state: "pending", tag: "optional" },
    { id: "store", parent: "method", edge: "is Pick up", label: "Store", state: "off", tag: "hidden" },
  ],
});
fields.setState("address", "done");
```

## sequence

`reply: true` draws a dashed line. A message from an actor to itself draws a small
loop. `light` takes message numbers, starting at 1, or the `id` you give a message.
`show(n)` shows the first `n` messages, and `d.length` is how many there are. When
actors get less than 128px each, the figure becomes a list. Change that with `minActor`.

```js
const calls = diagrams.sequence(document.getElementById("loan-calls"), {
  label: "A reader borrows a book",
  actors: [
    { id: "reader", label: "Reader", icon: "user" },
    { id: "site", label: "Library site", icon: "browser" },
    { id: "loans", label: "Loans", icon: "database" },
  ],
  messages: [
    { from: "reader", to: "site", label: "Borrow this book" },
    { from: "site", to: "loans", label: "Create a loan", sub: "POST /loans" },
    { from: "loans", to: "site", label: "Due date", reply: true },
    { from: "site", to: "reader", label: "Show the due date", reply: true },
  ],
});
calls.light([2]);
```

## layers

Items can be node objects or plain strings. `link` names what passes to the layer
below. `twoWay: true` puts an arrow head on both ends. `onSelect` and `setState`
work on items.

```js
const system = diagrams.layers(document.getElementById("shop-layers"), {
  label: "Parts of the shop",
  layers: [
    { id: "web", label: "Browser", icon: "browser", link: "JSON over HTTPS", items: [{ id: "list", label: "Catalog" }, { id: "checkout", label: "Checkout" }] },
    { id: "api", label: "API", icon: "server", link: "SQL", items: [{ id: "orders", label: "Orders" }, { id: "prices", label: "Prices" }] },
    { id: "data", label: "Storage", icon: "database", items: ["Postgres", "Files"] },
  ],
});
system.light(["checkout", "orders", "Postgres"]);
```

## states

Takes the same nodes and edges as `flow`. `end: true` draws the double outline of a
final state. `current` sets the starting state. `go(id)` moves to a state and lights
the ways out. `next(id)` returns those ways as `[{ to, label }]`.

```js
const parcel = diagrams.states(document.getElementById("parcel-states"), {
  label: "Statuses of a parcel",
  current: "created",
  nodes: [
    { id: "created", label: "Created" },
    { id: "moving", label: "On the way", icon: "truck" },
    { id: "door", label: "At the door", icon: "home" },
    { id: "done", label: "Delivered", icon: "check", end: true },
  ],
  edges: [
    { from: "created", to: "moving", label: "pick up" },
    { from: "moving", to: "door", label: "arrive" },
    { from: "door", to: "moving", label: "nobody home" },
    { from: "door", to: "done", label: "sign" },
  ],
});
parcel.go("moving");
```

## timeline

Steps take `id`, `label`, `when`, `note` and `state`. A step without a state is
pending. `go(id)` marks the steps before it done and the steps after it pending.

```js
const trip = diagrams.timeline(document.getElementById("parcel-trip"), {
  label: "Where the parcel is",
  steps: [
    { id: "placed", label: "Order placed", when: "Mon 09:12", state: "done" },
    { id: "packed", label: "Packed", when: "Mon 14:40", state: "done", note: "2 boxes" },
    { id: "depot", label: "At the depot", when: "Tue 06:05", state: "current" },
    { id: "home", label: "Delivered" },
  ],
});
trip.go("home");
```

## swimlanes

Each node names its `lane`. The rest works like `flow`. Every lane needs at least
one node, and one lane can hold one node per column. On narrow screens, each box
shows the name of its lane.

```js
const refund = diagrams.swimlanes(document.getElementById("refund-lanes"), {
  label: "Who does what in a refund",
  lanes: [
    { id: "customer", label: "Customer", icon: "user" },
    { id: "support", label: "Support", icon: "chat" },
    { id: "finance", label: "Finance", icon: "money" },
  ],
  nodes: [
    { id: "ask", lane: "customer", label: "Ask for a refund" },
    { id: "check", lane: "support", label: "Check the order" },
    { id: "send", lane: "finance", label: "Send the money" },
    { id: "get", lane: "customer", label: "Get the money" },
  ],
  edges: [
    { from: "ask", to: "check" },
    { from: "check", to: "send", label: "approved" },
    { from: "send", to: "get" },
  ],
});
refund.light(["check", "send"]);
```

## compare

Give two flows. The renderer finds the nodes and edges that exist on one side only
and marks them: red and dashed for removed, green for new. Use the same ids on both
sides. The sides sit next to each other from 860px, or `stackBelow`, when both fit.

```js
const change = diagrams.compare(document.getElementById("mail-change"), {
  label: "Order mail before and after the queue",
  before: {
    nodes: [{ id: "orders", label: "Orders", icon: "receipt" }, { id: "mail", label: "Mail", icon: "mail" }],
    edges: [{ from: "orders", to: "mail" }],
  },
  after: {
    title: "With a queue",
    nodes: [{ id: "orders", label: "Orders", icon: "receipt" }, { id: "queue", label: "Queue", icon: "queue" }, { id: "mail", label: "Mail", icon: "mail" }],
    edges: [{ from: "orders", to: "queue" }, { from: "queue", to: "mail" }],
  },
});
```

## Limits

- Keep a flow to about 7 columns and 15 nodes. Past that, split it into two figures.
- With more than 6 columns, use short labels and no `sub`, since boxes get narrow.
- Keep edge labels to three words. Long labels turn the figure vertical early.
- Tree nodes have one parent. Use `flow` when a node depends on two others.
- Lines can cross when many nodes link to many nodes. Move nodes with `row`, or
  group them.
- An edge that skips columns runs under the figure when a node blocks its row.
- Light one path at a time. If everything is lit, nothing stands out.
- An edge that names a missing node, or a repeated id, throws an error with the id.
- The renderer escapes all text, so labels cannot hold HTML.
