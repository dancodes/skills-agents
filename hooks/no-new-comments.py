#!/usr/bin/env python3
"""Block an Edit or Write that adds code comments, so impl deletes them at once."""
import json
import re
import sys

CODE_FILE = re.compile(r"\.(?:[cm]?[jt]sx?|css|scss|less|java|kt|go|rs|swift|c|h|cc|cpp|hpp|cs|php)$")
COMMENT = re.compile(r"^(?://|/\*)")
BLOCK_LINE = re.compile(r"^\*(?:\s|/|$)")
ALLOWED = re.compile(
    r"^(?://|/\*)\s*(?:eslint-|oxlint-|prettier-ignore|biome-ignore|@ts-|istanbul ignore|c8 ignore"
    r"|@vitest-environment)|^///\s*<reference"
)
MESSAGE = (
    "This edit added code comments. Delete them now, with another Edit:\n\n{lines}\n\n"
    "Code here has no comments. Name things so the code explains itself. "
    "Only lint and type directives (eslint-disable, oxlint-disable, @ts-) may stay."
)


def added_lines(tool_input, tool_response):
    if "new_string" in tool_input:
        pairs = [(tool_input.get("old_string", ""), tool_input["new_string"])]
    elif "edits" in tool_input:
        pairs = [(e.get("old_string", ""), e.get("new_string", "")) for e in tool_input["edits"]]
    else:
        original = (tool_response or {}).get("originalFile") if isinstance(tool_response, dict) else None
        pairs = [(original or "", tool_input.get("content", ""))]
    added = []
    for old, new in pairs:
        before = {line.strip() for line in old.splitlines()}
        opens_block = "/*" in new
        for line in new.splitlines():
            text = line.strip()
            if text in before or ALLOWED.search(text):
                continue
            if COMMENT.search(text) or (opens_block and BLOCK_LINE.search(text)):
                added.append(text)
    return added


def block_reason(event):
    tool_input = event.get("tool_input") or {}
    if not CODE_FILE.search(tool_input.get("file_path", "")):
        return None
    lines = added_lines(tool_input, event.get("tool_response"))
    if not lines:
        return None
    return MESSAGE.format(file=tool_input["file_path"], lines="\n".join(f"    {line}" for line in lines))


def main():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    reason = block_reason(event)
    if reason:
        print(json.dumps({"decision": "block", "reason": reason}))
    return 0


def test():
    def edit(old, new, path="src/a.ts"):
        return {"tool_input": {"file_path": path, "old_string": old, "new_string": new}}

    def write(content, path="src/a.tsx", original=None):
        return {"tool_input": {"file_path": path, "content": content},
                "tool_response": {"originalFile": original}}

    assert block_reason(edit("const a = 1;", "// why\nconst a = 1;"))
    assert "/** The skip reason. */" in block_reason(edit("x", "/** The skip reason. */\nx"))
    reason = block_reason(write("/**\n * Doc line.\n */\nexport const a = 1;\n"))
    assert "* Doc line." in reason and "*/" in reason
    assert block_reason(edit("a", "a // trailing\n  // note")) and "// note" in block_reason(edit("a", "a\n  // note"))
    assert block_reason(edit("// kept\nconst a = 1;", "// kept\nconst a = 2;")) is None
    assert block_reason(edit("a", "// eslint-disable-next-line no-x\na")) is None
    assert block_reason(edit("a", "// oxlint-disable-next-line\na")) is None
    assert block_reason(edit("a", "// @ts-expect-error\na")) is None
    assert block_reason(edit("a", "/// <reference types=\"vite/client\" />\na")) is None
    assert block_reason(edit("a", "const b = a\n  * 2;")) is None
    assert block_reason(edit("a", "// note", path="docs/a.md")) is None
    assert block_reason(edit("a", "# note", path="src/a.py")) is None
    assert block_reason(write("// old\nconst a = 1;\n", original="// old\nconst a = 0;\n")) is None
    assert block_reason(write("const a = 1;\n")) is None
    assert block_reason({"tool_input": {"file_path": "src/a.ts", "edits": [
        {"old_string": "a", "new_string": "a\n// two"}]}})
    print("ok")


if __name__ == "__main__":
    sys.exit(test() if "--test" in sys.argv else main())
