#!/usr/bin/env python3
"""Usage: assemble.py SOURCE.html OUTPUT.html. Puts the resources named in <!-- use: ... --> into the page."""
import difflib
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ORDER = ["icons", "diagrams", "components", "mocks", "patterns", "tree", "boxes", "treemap", "map"]
NEEDS = {"diagrams": ["icons"], "boxes": ["tree"], "treemap": ["tree"]}
NEED_CHIP = ["tree", "boxes", "treemap"]
CALLS = {
    "icons": r"\bicon\(",
    "diagrams": r"\bdiagrams\.\w+\(",
    "components": r"\bUI\.\w+\(|\bdata-ui=|class=\"ui-",
    "mocks": r"\bMock\.\w+\(",
    "patterns": r"\bPattern\.\w+\(",
    "tree": r"\brenderTree\(",
    "boxes": r"\brenderBoxes\(",
    "treemap": r"\brenderTreemap\(",
    "map": r"\brenderMap\(",
}
PLACEHOLDERS = ["PAGE TITLE", "ONE OR TWO PLAIN SENTENCES", "SCOPE FACTS ONLY", "OPENING PARAGRAPH", "SECTION TITLE", "TABLE TITLE", "WHERE THE FACTS COME FROM"]
LEAFLET = '<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>\n'
MARKER = re.compile(r"<!--\s*use:([^>]*?)-->")


def fail(message):
    sys.exit("assemble: " + message)


def read(path):
    try:
        with open(path, encoding="utf-8") as f:
            return f.read()
    except OSError as e:
        fail(f"cannot read {path}: {e.strerror}")


def pick(text):
    names = [n for n in re.split(r"[\s,]+", text.strip()) if n]
    for name in names:
        if name not in ORDER:
            near = difflib.get_close_matches(name, ORDER, 1)
            fail(f"unknown resource '{name}'." + (f" Did you mean '{near[0]}'?" if near else "") + f" Known: {', '.join(ORDER)}.")
    wanted = set(names)
    for name in names:
        wanted.update(NEEDS.get(name, []))
    return [n for n in ORDER if n in wanted]


def resource(name, kind):
    path = os.path.join(HERE, f"{name}.{kind}")
    if kind == "css" and not os.path.exists(path):
        return ""
    text = read(path)
    closing = "</script" if kind == "js" else "</style"
    if closing in text.lower():
        fail(f"{name}.{kind} contains '{closing}', which would end its block early. Split that string in the resource.")
    return text.strip() + "\n"


def assemble(page):
    markers = list(MARKER.finditer(page))
    if len(markers) != 1:
        fail(f"the page has {len(markers)} '<!-- use: ... -->' markers. It needs one, between the script of base.html and the page script.")
    mark = markers[0]
    names = pick(mark[1])
    before, after = page[:mark.start()], page[mark.end():]
    if any(n in NEED_CHIP for n in names) and "const CHIP_ORDER" not in before:
        fail("tree, boxes and treemap need chip(). Put the marker after the script of base.html.")
    if names and "<script" not in after:
        print("WARN: no page script after the marker, so nothing calls the resources", file=sys.stderr)

    css = "".join(f"/* {n}.css */\n{text}\n" for n in names if (text := resource(n, "css")))
    if css:
        spot = before.find("/* page */")
        if spot >= 0:
            before = before[:spot] + css + before[spot:]
        elif "</head>" in before:
            before = before.replace("</head>", f"<style>\n{css}</style>\n</head>", 1)
        else:
            fail("found no '/* page */' line and no </head> for the styles. Start the page from base.html.")
    js = "".join(f"<script>\n/* {n}.js */\n{resource(n, 'js')}</script>\n" for n in names)
    if "map" in names and "leaflet.js" not in page:
        js = LEAFLET + js
    return before + js.rstrip("\n") + after, names


def warn(page, names):
    text = re.sub(r"<!--.*?-->", "", page, flags=re.S)
    code = "\n".join(re.findall(r"<script\b[^>]*>(.*?)</script>", text, flags=re.S)) + "\n".join(re.findall(r"<[a-z][^>]*>", text))
    for name, call in CALLS.items():
        if name not in names and re.search(call, code):
            print(f"WARN: the page uses {name}, but the marker does not name it", file=sys.stderr)
    for word in PLACEHOLDERS:
        if word in text:
            print(f"WARN: placeholder still in the page: {word}", file=sys.stderr)
    if len(re.findall(r'<div class="app"', text)) > 1:
        print("WARN: the page has both layouts. Keep one .app block", file=sys.stderr)


def main():
    if len(sys.argv) != 3:
        fail("usage: assemble.py SOURCE.html OUTPUT.html")
    source, output = sys.argv[1:]
    if os.path.realpath(source) == os.path.realpath(output):
        fail("the output would replace the source. Give another output path.")
    page = read(source)
    built, names = assemble(page)
    warn(page, names)
    with open(output, "w", encoding="utf-8") as f:
        f.write(built)
    print(f"{output}: {len(built.encode()) / 1024:.0f} KB, resources: {' '.join(names) or 'none'}")


if __name__ == "__main__":
    main()
