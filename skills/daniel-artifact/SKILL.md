---
name: daniel-artifact
description: House style and resource kit for every HTML Artifact page — explanation, explorer, document, report, dashboard, interface browser, plan, comparison. Ready icons, diagrams, tabs, components, app mock-ups and interactive patterns. Load before writing any HTML page, and when asked to describe an interface, its classes or its types.
---

# daniel-artifact

Every HTML page published as an Artifact uses this style: a near-black page,
hairline boxes, grey text levels, small stroke icons, right-angle connectors,
pill tabs, and a Dark / Light switch. Dark is the default.

Do not hand-draw what the kit has. Pick resources by name and let
`assemble.py` put them in the page. Never paste or read a resource's `.js` or
`.css`: read its `.md`.

## Steps

1. **Copy `<SKILL_DIR>/base.html`** to the scratchpad as `page.src.html`. Its
   CSS is long: read from `/* page */` to the end. Replace the ALL-CAPS
   placeholders, and the `claude:search` `<meta>` tag in the head too.
2. **Choose the layout.** `tool` is dense and wide, for explorers, dashboards
   and reports. `article` is one column, for explaining how something works.
   Keep that `.app` block, remove its `hidden` attribute, and delete the other.
3. **Decide what each part must show**, then pick from the tables below. One
   figure per question. Two or three interactive figures are plenty.
4. **Read only the docs of what you picked**, then write the page. Name the
   resources in the marker: `<!-- use: diagrams mocks -->`. Calls go in the
   script under it, page CSS under `/* page */`.
5. **Assemble.** Keep editing the source, never the output:
   ```bash
   python3 <SKILL_DIR>/assemble.py page.src.html page.html
   ```
   It adds what a resource depends on, stops on an unknown name, and warns
   about leftover placeholders. Fix every `WARN`.
6. **Check** with the list at the end, then publish `page.html`.

## What do you want to show

| The reader must see | Use |
|---|---|
| steps, forks, a request path, a pipeline | `diagrams.flow` |
| what depends on what | `diagrams.tree`; with live answers, `Pattern.playground` |
| who calls whom, in order | `diagrams.sequence` |
| the parts of a system | `diagrams.layers`; to open each part, `Pattern.zoom` |
| the statuses of one thing | `diagrams.states` |
| progress or dated events | `diagrams.timeline`; frame by frame, `Pattern.scrubber` |
| who does what in a process | `diagrams.swimlanes` |
| what a change does | `diagrams.compare`, `Pattern.compare`, `UI.diff` |
| where a value comes from, stage by stage | `Pattern.follow` |
| how a line in one place appears in another | `Pattern.linked` |
| what happens after an action, and how it fails | `Pattern.simulate` |
| how a result moves with its inputs | `Pattern.whatif` |
| a fact people guess wrong | `Pattern.reveal` |
| the parts of one picture or screen | `Pattern.annotate` |
| a row, screen, message or log that a person sees | `Mock.sheet`, `browser`, `phone`, `email`, `chat`, `log` and 9 more |
| a file, a request, a response | `UI.code`, `UI.json`, `.codeblock` |
| where each part of a figure comes from | `UI.from` |
| rows to sort, filter or open | `UI.table`; to only read, a plain `<table>` |
| views of one subject | `nav.seg` for the page, `UI.tabs` inside it |
| a walk through a figure | `UI.stepper` with `diagram.light(ids)` |
| nested types, schemas, config | `renderTree` |
| classes, models, DTOs, an API's types | Boxes + Tree page, `interface.md` |
| groups that hold items with a size | Map + List page, `treemap.md` |
| places, routes, moving things | Map page, `map.md` |
| two or three plain facts | a sentence, or `.rules` cells. No diagram |

## Resources

| Name in the marker | Gives | Read |
|---|---|---|
| `icons` | 148 stroke icons, `icon(name)` | `icons.md` |
| `diagrams` | 8 kinds of diagram, `diagrams.*`; brings `icons` | `diagrams.md` |
| `components` | tabs, pickers, stepper, forms, code, diff, JSON, table, dialog, toast, `UI.*` | `components.md` |
| `mocks` | 15 drawn apps, `Mock.*` | `mocks.md` |
| `patterns` | 10 interactive explanations, `Pattern.*` | `patterns.md` |
| `tree` | expandable type rows | `tree.md` |
| `boxes` | nested class boxes; brings `tree` | `interface.md` |
| `treemap` | area map of sized items; brings `tree` | `treemap.md` |
| `map` | streets, path and places; brings Leaflet | `map.md` |

`base.html` has the switches, view tabs, buttons, panels, fact cells,
callouts, code blocks, tables, tags and chips. `style.md` lists their markup.

See them all in `examples/gallery.html`: open or screenshot it, do not read
it. `examples/article.src.html` is a short, complete source to copy from.
`interface-boxes.html`, `change-treemap.html` and `order-pricing-dtos.html`
show the full-page shapes.

## Style

Read `style.md` before you add page CSS or draw your own figure. In brief:

- Colors come from the tokens only. Grey does the ranking. Color marks a
  status or the active path, once or twice per figure. `--faint` is never
  text that a reader needs.
- Inter for text, JetBrains Mono for code and names. No text under 11px.
- Boxes have a 1px border, no fill and an 8px radius. Connectors are 1px,
  horizontal and vertical, and stop 8 to 16px before a box.
- No gradients, glow, colored side borders, emoji or brand logos.
- Prefix page classes, such as `.pg-row`. A bare `.bar` or `section {}` leaks
  into the resources.
- **Theme switch.** Every page has it. It sets `data-mode` and saves in
  `daniel-artifact-mode`. `data-theme` belongs to the viewer.
- **Chips.** A name the reader must spot again is a `chip(name)`. List the
  names in a fixed `CHIP_ORDER`, so each keeps its color across pages. Pages
  with chips keep the Name style switch; other pages delete it.
- **Tabs.** In the tool layout, `nav.seg` is the last child of `header.top`,
  routed by `#hash`. An article page has section links in its top bar and uses
  `UI.tabs` inside a section.

## Words

- Titles are straightforward and name the thing: "How the parcel tracker
  works", not "Every parcel tells a story".
- No mottos, no slogans, no two-line slogan headings.
- No subtitle under a title. No section numbers.
- Active voice, and name who acts: "The driver scans the label", not "The
  label is scanned".
- Plain English, short sentences, one idea each. Labels are one to three words.
- Real values and names from the code or data. Say on the page what is a
  sample, a drawing, a simulation or left out.
- A caption has a bold lead, then one plain sentence.

## Check

1. Screenshot dark and light, at 1280 and 390 wide, every tab. Look at them.
2. No sideways page scroll, clipped text or overlap. The console is empty.
3. The first state of every figure already shows something.
4. Click each control once. Tab reaches it and the focus ring shows.
5. Every value on the page matches its source. Every mock-up has a caption.
6. No placeholder, secret or personal detail is left.
