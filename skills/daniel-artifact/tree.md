# Tree

Use `tree.js` for nested data that a reader opens row by row: types, schemas,
config, call trees, files in groups. For classes, read `interface.md` too.

Add `tree` to the `use:` marker. In the page script, define `TYPES`, then call
`renderTree`. It uses `chip()` from `base.html`.

```js
const TYPES = {
  Parcel: { doc: "One box on its way to a customer.", fields: [
    ["id", "str", "Printed on the label."],
    ["status", "ParcelStatus", "Where it is now.", { added: true }],
    ["scans", "list[Scan]", "Oldest first."],
  ] },
  ParcelStatus: { kind: "enum", doc: "The steps of a delivery.", values: [["sent", "Left the shop."], ["home", "At the door."]] },
  Scan: { doc: "One reading of the label.", fields: [["place", "str | None", "Empty when the van has no signal."]] },
};
renderTree(document.getElementById("tree"), [{ sep: "Delivery" }, { t: "Parcel" }]);
```

The element: `<div class="pane"><div class="pane-b" id="tree"></div></div>`.

## Globals

| Name | What it does |
|---|---|
| `renderTree(el, roots)` | draws the roots, each open one level. A root is `{ t: "TypeName" }` or a divider `{ sep: "label" }` |
| `openLevel(el)` | opens one more level everywhere |
| `typeChip(name)` | the chip of a type, as HTML |
| `typeHtml(typeString)` | the type string as HTML, with chips for known types |
| `chipCode(html)` | turns `<code>TypeName</code>` into chips |
| `refOf(typeString)` | the first type in the string that can open, or `null` |
| `treeEsc(text)` | escapes text for HTML |

## TYPES

| Key | Meaning |
|---|---|
| `doc` | one sentence, shown as the first row when it opens |
| `fields` | `[[name, type, description, options]]` |
| `values` | `[[value, description]]`, for an option set |
| `members` | `[[label, type]]`, for a union |
| `kind` | `enum`, `union` or `external`. Leave it out for a model |
| `title` | shown in the chip in place of the key |
| `label` | replaces the `3 fields` count |
| `change` | any text marks the type as changed, with a dot |

Field options: `opt`, `added`, `was: "old name"`, `base: "Parent"`, and
`tags: [[class, text]]`, where class is `""`, `a`, `ok`, `warn` or `crit`.

`list[X]` shows as `X []` and `X | None` as `X ?`.

## Keys and limits

Enter or Space opens a row, → opens it and ← closes it. Rows draw when they
open, so a type can contain itself. Type names are single identifiers.
Descriptions cut off on a wide screen when they do not fit, and wrap on a
phone. The styles apply only inside `.tree-view`, the class that
`renderTree` adds. Give a legend that shows `.dot` or `.m` that class too.
