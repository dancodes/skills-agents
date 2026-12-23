# Icons

`icons.js` holds 148 line icons on a 16px grid. They take the color of the text
around them. Use one before a label, in a box, on a button or as a status. Don't
decorate headings or paragraphs with them.

Add `icons` to the `use:` marker.

```js
document.getElementById("save").innerHTML = icon("save") + " Save";
document.getElementById("close").innerHTML = icon("cross", { label: "Close" });
```

`icon(name, options)` returns an SVG string.

| Option | Default | Meaning |
|---|---|---|
| `size` | `16` | Width and height in px. |
| `stroke` | `1.2`, or `1` above 32px | Line width on the 16px grid. |
| `label` | none | Text for screen readers. Without it, the icon is hidden from them. Set it when no text sits next to the icon. |
| `class` | none | Class on the `<svg>`. |

`iconNames()` returns every name. `iconNames("Flow")` returns one group, and
`iconNames.groups` lists the groups.

## Color

Set `color` on the parent. Use `var(--muted)` for plain icons and a status color,
such as `var(--ok)`, only for a status.

## Names

### Files and data

`table`, `sheet`, `database`, `json`, `csv`, `file`, `document`, `files`, `folder`, `code`, `image`, `archive`, `cube`, `list`, `layout`, `input`, `text`, `number`, `clipboard`, `barcode`

### Flow

`arrow-right`, `arrow-left`, `arrow-up`, `arrow-down`, `arrow-up-right`, `arrows-both`, `swap`, `turn-right`, `turn-down`, `chevron-right`, `chevron-left`, `chevron-down`, `chevron-up`, `fork`, `merge`, `branch`, `loop`, `repeat`, `queue`, `split`, `decision`, `tree`, `enter`, `exit`

### Systems

`server`, `browser`, `window`, `cloud`, `api`, `webhook`, `worker`, `cache`, `lock`, `unlock`, `key`, `terminal`, `robot`, `chip`, `network`, `globe`, `plug`, `shield`, `mobile`, `layers`, `bug`, `package`

### Actions

`edit`, `save`, `search`, `filter`, `sort`, `copy`, `undo`, `redo`, `refresh`, `download`, `upload`, `link`, `external`, `plus`, `minus`, `trash`, `play`, `pause`, `stop`, `send`, `eye`, `eye-off`, `expand`, `collapse`, `pin`, `attach`, `cursor`, `wand`

### Status

`check`, `cross`, `check-circle`, `cross-circle`, `warning`, `warning-circle`, `info`, `help`, `blocked`, `pending`, `clock`, `circle`, `dashed-circle`, `half`, `three-quarters`, `dot`, `target`, `loading`

### People and things

`user`, `team`, `calendar`, `mail`, `chat`, `phone`, `cart`, `box`, `truck`, `home`, `store`, `building`, `map-pin`, `map`, `money`, `card`, `receipt`, `chart-bar`, `chart-line`, `chart-pie`, `activity`, `gauge`, `book`, `bookmark`, `flag`, `tag`, `star`, `bell`, `gear`, `sliders`, `bulb`, `gift`, `heart`, `idcard`, `sun`, `moon`

## Limits

- An unknown name draws a dashed circle and logs a warning.
- Align an icon with text through `display: inline-flex; align-items: center; gap: 8px` on the parent.
- Use 16, 20 or 24px next to text. 48px suits an empty state.
- The set has no brand logos. Write the name of the product instead.
