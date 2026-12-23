# Mock-ups of apps

`mocks.js` and `mocks.css` draw apps from your data: a spreadsheet, a browser,
a terminal and 12 more. Use one when the reader must see where a value comes
from or what a person sees on the screen. Use a plain table or code block when
only the content matters.

## Rules

1. **Give every mock-up a caption.** Say that it is a drawing, and say which
   parts are real: "This is a drawing of `orders.xlsx`. The rows and row
   numbers are real. It shows 4 of 11 columns." Without `caption` the mock-up
   prints "This is a drawing. Its content is invented."
2. **Never pass off invented content as evidence.** Do not draw a chat, email,
   log, test result or review that nobody wrote and present it as real. When
   you prove a claim, copy the real text and name its source in the caption, or
   use a real screenshot.
3. **Never build a login or payment form that could collect real details.**
   Text fields here are drawn boxes and nobody can type in them. Keep it so: no
   `<input>` or `<form>` through the `html` block.
4. **No logos or product names.** A mock-up may look like its kind of app, such
   as a typical spreadsheet, and never like one company's branded page. Name the
   file or the invented app in the title.
5. **No secrets or personal details.** Write `Bearer <your token>`, and cut real
   names, emails and keys.

## Example

Add `mocks` to the `use:` marker, then:

```html
<div id="orders"></div>
<script>
const orders = Mock.sheet("#orders", {
  file: "parcel-orders.xlsx",
  cols: { A: "Order", B: "Customer", D: "Status", G: "Total" },
  rows: {
    41: ["SO-1041", "Mara Finch", "Waiting", 84],
    42: ["SO-1042", "Ivo Brandt", "On the van", { v: 238, f: "=E42*F42" }],
    43: ["SO-1043", "Lena Osei", "Returned", 56],
  },
  lit: 43,
  tabs: ["Orders", "Couriers"],
  caption: "This is a drawing. The orders are invented. Click a cell to read it.",
});
</script>
```

Light another row later, for example on the next step of a stepper:
`orders.update({ lit: 41 })`.

## API

`Mock.<kind>(element or selector, data)` replaces the element's content and
returns `{ el, update(patch) }`. `update` merges the patch into the data, draws
again, clears what the reader clicked and scrolls the lit part into view inside
the mock-up.

Every kind takes:

| Option | Does |
|---|---|
| `caption` | Text under the drawing. `` `code` `` and `**bold**` work. |
| `title` | Name in the title bar (`file` for `sheet` and `paper`; `browser` shows its tabs; `phone` and `diff` print it as a heading). |
| `width` | Widest size in pixels. Each kind has a sensible one. |
| `height` | Height in pixels at which the content scrolls inside. |
| `tone` | `"page"` follows the page, `"light"` and `"dark"` stay fixed. `terminal` starts dark. `sheet` and `paper` are always light. |
| `label` | Name for screen readers. |

`lit` marks what the reader must look at. Numbers start at 1 and match the
numbers on screen. A list and ranges work: `lit: [3, "5-8"]`. Objects such as
a message, an event or a list row take `lit: true`.

A tag is a string or `[text, tone]`. Tones: `ok`, `warn`, `crit`, `accent`.

## Kinds

| Kind | Data |
|---|---|
| `sheet` | `cols: {letter: heading}`, `rows: {number: [values]}`. Leave out letters and numbers to skip them; a double line shows the gap. A value is text, a number, or `{v, f}` for a formula. `lit`: row `43` or cell `"D43"`. `cell` selects the first cell, `headRow` (1): the `cols` titles fill that row, so `rows` must start after it, `widths: {D: 220}`, `lines` per cell (2), `tabs`, `tab`, `ribbon: false`, `filters: false`. |
| `browser` | `url`, `tabs: [names]`, `tab`, `content` (blocks). For tabs that switch, give `tabs: [{title, url, content}]`. |
| `terminal` | `lines`: `{cmd}`, `{out, tone}`, `{err}` or a string for output, each with `lit`. `prompt` (`$`). `type: true` types the commands when the reader reaches them and adds Replay. |
| `code` | `files: [{path, code, lit, notes: {line: text}, from, lang, tag}]`. A file without `code` only shows in the tree. `active`, `open: [paths]` for tabs, `branch`, `tree: false`. |
| `database` | `tables: [name or {name, rows}]`, `table`, `sql`, `head: [name or [name, type]]`, `rows: [[...]]` (`null` prints NULL), `lit`: row `2` or cell `"2:status"`, `status`. |
| `api` | `method`, `url`, `headers`, `body`, `status`, `statusText`, `time`, `size`, `responseHeaders`, `response`. Bodies are text or objects. `lit` marks response lines, `bodyLit` request lines. |
| `chat` | `channel`, `topic`, `channels`, `messages: [{who, time, text, code, app, reactions: [[name, count]], replies: [messages], lit}]`. |
| `email` | `from`, `to`, `cc`, `date`, `subject`, `body` (blocks), `attachments: [[name, size]]`, `inbox: [{from, time, subject, on, lit}]`. |
| `board` | `columns: [{title, tone, count, cards: [{id, title, tags, who}]}]`, `lit`: card id. |
| `phone` | `title`, `back`, `time`, `content` (blocks), `tabs`, `tab`. |
| `paper` | `file`, `page`, `pages`, `title`, `code` (form number), `content` (blocks), `footer`. |
| `log` | `lines: [[time, level, source, text]]` or `{time, level, source, text, detail}`. Levels with a color: `error`, `fatal`, `warn`, `info`. The reader can switch levels off. `query`, `lit`: line number. |
| `calendar` | `days: ["Mon 4"]`, `today`, `events: [{day, start: "09:00", end: "10:30", title, tone, lit}]`, `from`, `to`, `hourHeight` (52). `day` must match a name in `days`. |
| `diff` | `title`, `id`, `state`, `author`, `from`, `into`, `checks: [tags]`, `files: [{path, diff, lit, comments: [{line, who, time, text, state}]}]`. `diff` is unified text with its `@@` lines. `line` and `lit` use new line numbers; `old: 12` puts a comment on a removed line. |
| `settings` | `nav`, `page`, `groups: [{title, rows: [{label, note, kind, value, options, lit}]}]`, `buttons`. `kind`: `switch`, `select`, `choice`, `text`, `button`. |

## Blocks

`browser`, `phone`, `paper` and `email` take a list of blocks. A string is a
paragraph.

```js
[
  { h: "Parcel PX-204" },
  "It is on the van.",
  { p: "It arrives today.", lit: true },
  { note: "The courier is 4 stops away.", tone: "ok" },
  { fields: [["To", "12 Mill Lane", 4], { label: "Weight", value: "3.4 kg", span: 2, lit: true }] },
  { checks: [["Leave at the door", true], ["Call first", false]] },
  { list: [{ title: "Sorted", note: "Hub 3", value: "02:40", tag: ["Done", "ok"] }] },
  { cards: [{ title: "Desk lamp", note: "In stock", value: "$38", image: "Desk lamp" }] },
  { table: { head: ["Item", "Count"], rows: [["Bulb", 2]], lit: 1 } },
  { buttons: ["Change delivery", "Get help"], lit: "Get help" },
  { image: "Map of the route" },
  { sign: [["Signature", "L. Osei"], ["Date", "4 March 2030"]] },
]
```

A field's `span` is out of 6. The first button is the main one. `image` draws a
gray box with that label. `{ html: "..." }` prints your own markup and escapes
nothing: never put outside text in it.

## Limits

- What works: cell selection by click and arrow keys, browser tabs with content,
  files in the editor, log levels, settings switches and Replay. Everything
  else is a drawing.
- Code color is per line and simple. It misses strings and comments that span
  lines. `lang` comes from the file name.
- Draw tens of rows, not thousands. Cut to the rows near the one that matters
  and say so in the caption.
- A spreadsheet cell shows `lines` lines. The formula bar shows the full text.
- Cell text, log text and code print as they are. Messages, notes and titles
  read `` `code` `` and `**bold**`.
- `calendar` cuts text in short or overlapping events; the full text shows on
  hover. Keep titles short or raise `hourHeight`.
- Do not style `.mk` classes from the page. Change `width`, `height` and `tone`.
