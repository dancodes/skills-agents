# Style

The reference for every page. `base.html` already applies it. Read this when
you add page CSS, draw a diagram or write the words.

The look: a near-black page, hairline boxes, grey text levels, small stroke
icons, a lot of empty space, and color only where it says something.

## Layouts

Set `data-layout` on `.app`. `base.html` has one block for each. Keep one.

| | `tool` | `article` |
|---|---|---|
| Use it for | explorers, dashboards, reports, tables | explaining how something works |
| Width | 1480px, 24px gutters | 1040px column, 640px prose |
| Header | `.top`: title, switches, tabs | `.art-bar`: sticky, with section links |
| Page title | 22/28, weight 590 | 44/48, weight 590, -0.02em |
| Section title | 18/26 in `.prose h2` | 32/40, weight 590 |
| Smaller title | 15/22 in `.prose h3` | 20/27, weight 590 |
| Opening paragraph | none | 18/28, `--muted` |
| Prose | 14/23 | 16/26 |
| Caption | 13/21 | 15/24 |
| Tables | 13/20, cells 8×16 | 14/22, cells 12×24, left-aligned |
| Space between blocks | 16px | 40px, sections 96px (64px on a phone) |

Both layouts: small UI text 12 to 13px, tags 11px, code and names in JetBrains
Mono 12 to 13px. No text under 11px. Weights are 400, 510 and 590.

## Color

| Token | Use |
|---|---|
| `--bg` | the page, and the fill of every box and diagram node |
| `--panel` | idle pills, an inner frame, a mock-up window |
| `--surface` | hover, the active pill, neutral tags |
| `--ink` | titles, names, bold leads, values |
| `--muted` | body text, captions, labels, table headers |
| `--faint` | icons, arrow heads, separators. Never text a reader needs |
| `--line` | box borders and dividers |
| `--line-strong` | connectors that carry meaning, active borders |
| `--accent` | links in a diagram, the active path, focus ring |
| `--ok --warn --crit` | a status dot, icon or word |
| `--*-soft` | the fill behind a tag or a marked code line |

- Use the tokens and nothing else. A mock-up of another app can have its own
  fixed colors.
- Grey does the ranking: `--ink`, then `--muted`. Color shows once or twice in
  a figure.
- Show status with a 7px dot or a small icon plus a word. Leave the box
  border grey.
- `--sans`, `--mono`, `--radius` (8px boxes), `--radius-sm` (4px tags, small
  tiles) and `--shadow` (floating things only: tooltips, mock-up windows).
- Dark is the default. `data-mode` on `<html>` selects the theme. Check both.

## Parts in base.html

| Part | Markup |
|---|---|
| Pill switch | `<div class="seg" role="radiogroup" aria-label="Size"><button role="radio" aria-checked="true">`. Arrow keys work inside any `.seg` |
| View tabs | `nav.seg` with `data-view="x"` buttons, and `<section class="view" id="v-x">` |
| Button | `.btn`, and `.btn.primary` for the one main action |
| Panel | `.pane` or `.card`, with `.pane-h`, `.pane-b` or `.body`, `.foot` |
| Fact cells | `ul.rules > li > b + span`. Four columns, or `.c2`, `.c3` |
| Figure | `figure.fig`, then `figcaption` or `p.cap` with a bold lead. Wide art goes in `.fig-scroll` |
| Callout | `.callout`, plus `.ok`, `.warn` or `.crit`, with `<span class="label">` and a `p` |
| Code | `.codeblock > .file + pre > code`. Mark lines with `.add`, `.del`, `.hl`, `.cmt` |
| Table | plain `<table>` in `.body` or, in an article, `.art-table`. `.l`, `.r`, `.mono`, `.wrap`, `.n` on cells |
| Tag | `.fl`, plus `.a`, `.ok`, `.warn`, `.crit` |
| Key and value | `.kv > div > i + span` |
| Legend | `.legend > span` |
| Name | `chip("Parcel")` or `<b data-chip="Parcel">`. Kinds: `model`, `enum`, `union`, `external` |

The base table and code rules skip any `<table>` or `<code>` that has a class
with a hyphen in it. A resource such as `<table class="xl-grid">` starts clean.

The script exposes `chip`, `chipStyle`, `show`, `setMode`, `setChips` and
`CHIP_ORDER`. Everything else in it is private, so page names such as `tabs` are free.

## Chips

A chip marks a name that the reader has to spot again: a type, a service, a
person. List the names in `CHIP_ORDER` so that each keeps its color. The mark
shows the kind: a round dot is a thing, a square an option set, a diamond an
alternative, a ring something external. Pages with chips have the Name style
switch. Pages without chips drop it.

## Diagrams

- **Nodes.** 1px `--line-strong` outline, 8px radius, `--bg` fill. Text starts
  at the left, 14 to 15px at weight 510, with an optional mono line of 11 to
  12px in `--muted` under it. Leave 16 to 28px inside.
- **Connectors.** 1px, horizontal and vertical only. Round the elbows, 8 to
  16px. One shared trunk for branches.
- **Gaps.** A line stops 8 to 16px before each box. It never touches one.
- **Heads.** A small solid triangle, 6×7px, in `--faint`.
- **Trees.** Children hang from a vertical line near the parent's left edge.
- **Labels.** Put them beside a line, 12px in `--muted`, never on top of it.
- **Active path.** `--accent`, 1 to 1.5px. Other nodes go to 40% opacity.
- **Optional or conditional.** `stroke-dasharray: 3 3`, on the line or box.
- **Container.** Split one outlined box into cells with 1px lines. Do not put
  separate cards side by side for parts of one thing.
- Keep strokes at 1px when the SVG scales: `vector-effect: non-scaling-stroke`.
- Give a wide diagram a `min-width` inside `.fig-scroll`, or a stacked layout,
  on a phone. Do not shrink its text under 11px.

## Controls

- Pills are 28px high, 24px in a header, with a 4 to 6px gap and no track.
- The active pill has a `--surface` fill, `--ink` text and a `--line-strong`
  border. It has no accent color.
- The primary button is `--ink` on `--bg`. Use one per group.
- Every control works with the keyboard. The focus ring is 2px `--accent`
  with a 2px offset.
- Listen for keys on the resource's own element. Do not listen on `document`,
  except for keys pressed inside your element.

## Motion

- Hover and color: 150ms. A step or a panel: 200 to 250ms.
- Fade, or move up to 4px. No bounce.
- `base.html` turns CSS transitions and animations off under
  `prefers-reduced-motion`. Check that setting yourself before a script
  animates.
- The reader starts every step. Do not autoplay and do not take over scroll.

## Avoid

- Gradients, glow, glass blur, colored node fills and colored side borders.
- Thick borders, large arrow heads, diagonal or curved connectors.
- Emoji, filled icon sets, brand logos.
- More than two colors of emphasis in one figure.
- Centered text in nodes, and text that fades out while it still matters.
- Generic class names such as `.bar`, `.row` or bare `section {}` in page CSS.
  Prefix page classes, so they cannot hit a resource.

## Words

| Rule | Bad | Good |
|---|---|---|
| Straight titles that name the thing | Every parcel tells a story | How the parcel tracker works |
| No mottos | Ship fast. Track faster. | Delivery times |
| One-line headings, no slogan pairs | One scan. Endless answers. | What a scan records |
| No subtitle under a title | Returns / A closer look at how returns work | Returns |
| No section numbers | 03. Returns | Returns |
| Active voice, name who acts | The label is scanned at the depot | The driver scans the label at the depot |
| Short labels | Click here to view all of the orders | All orders |
| Real facts, with numbers | Most parcels arrive quickly | 9 of 10 parcels arrive in two days |
| Caption: bold lead, then a plain sentence | Fig. 2: Overview of the architecture | **Late parcels.** The shop sees them first. |
| Plain verbs | Leverages the cache to surface results | Reads the results from the cache |

The mono line under a tool title (`.sub`) is not a subtitle. It holds facts:
the branch, the id, the counts. Leave it out when there are none. An
article's opening paragraph says what the thing is and what the page covers.
