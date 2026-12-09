#!/usr/bin/env python3
"""Deny jj git push in a repo where /fix-conflict ran until a passing check has run there since the last edit or rewrite."""
import json
import os
import re
import sys

PUSH = re.compile(r"\bjj\s+(?:[^\s|;&]+\s+)*?git\s+push\b")
CHANGE = re.compile(r"\bjj\s+(?:[^\s|;&]+\s+)*?(?:squash|rebase|resolve|new|edit|restore|absorb|converge|file\s+delete)\b")
CHECK = re.compile(r"\b(?:typecheck|tsc|test|tests|pytest|vitest|lint)\b")
CD = re.compile(r"(?:^|&&|;|\|\||\{)\s*cd\s+(\"[^\"]+\"|'[^']+'|[^\s;&|)]+)")
REPO_FLAG = re.compile(r"\bjj\s+(?:-R|--repository)\s+(\"[^\"]+\"|'[^']+'|[^\s;&|)]+)")
FIX_COMMAND = "<command-name>/fix-conflict</command-name>"
EDITS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
MESSAGE = (
    "Push denied: no passing check ran after the last conflict edit or jj "
    "rewrite. Run the typecheck and the lint of the files you touched at the "
    "stack tip, in the foreground, after the last jj new, squash or rebase, "
    "then push in its own call. A simple fix is no exception."
)


def repo_of(path):
    if not path:
        return None
    path = os.path.abspath(path)
    while True:
        store = os.path.join(path, ".jj", "repo")
        if os.path.isdir(store):
            return os.path.realpath(store)
        if os.path.isfile(store):
            with open(store) as pointer:
                target = pointer.read().strip()
            return os.path.realpath(os.path.join(path, ".jj", target))
        parent = os.path.dirname(path)
        if parent == path:
            return None
        path = parent


def place(command, cwd):
    flags = REPO_FLAG.findall(command)
    dirs = CD.findall(command)
    target = (flags or dirs or [None])[-1]
    if target is None:
        return cwd
    target = os.path.expandvars(os.path.expanduser(target.strip("\"'")))
    if "$" in target:
        return cwd
    return target if os.path.isabs(target) else os.path.join(cwd or "", target)


def entries(lines):
    for line in lines:
        try:
            yield json.loads(line)
        except ValueError:
            continue


def blocks(entry):
    content = (entry.get("message") or {}).get("content")
    return content if isinstance(content, list) else []


def calls(lines):
    failed = {block.get("tool_use_id") for entry in entries(lines) for block in blocks(entry)
              if block.get("type") == "tool_result" and block.get("is_error")}
    for entry in entries(lines):
        if entry.get("type") != "assistant":
            continue
        for block in blocks(entry):
            if block.get("type") == "tool_use":
                yield (block.get("name"), block.get("input") or {}, entry.get("cwd"),
                       block.get("id") in failed)


def fix_conflict_repos(lines):
    repos = set()
    for entry in entries(lines):
        content = (entry.get("message") or {}).get("content")
        text = content if isinstance(content, str) else json.dumps(content)
        skill_call = any(block.get("type") == "tool_use" and block.get("name") == "Skill"
                         and (block.get("input") or {}).get("skill") == "fix-conflict"
                         for block in blocks(entry))
        if skill_call or (entry.get("type") == "user" and FIX_COMMAND in text):
            repos.add(repo_of(entry.get("cwd")))
    return repos


def last(pattern, text):
    return max((match.end() for match in pattern.finditer(text)), default=-1)


def effect(command, failed):
    push = PUSH.search(command)
    text = command[:push.start()] if push else command
    change, check = last(CHANGE, text), last(CHECK, text)
    if check > change:
        return not failed
    return False if change >= 0 else None


def denial(command, lines, cwd=None):
    if not PUSH.search(command):
        return None
    target = repo_of(place(command[:PUSH.search(command).end()], cwd))
    fixed = fix_conflict_repos(lines)
    if target is not None and fixed and target not in fixed:
        return None
    checked = True
    for name, tool_input, entry_cwd, failed in calls(lines):
        if name in EDITS:
            where, state = tool_input.get("file_path"), False
        elif name == "Bash":
            command_text = tool_input.get("command", "")
            where, state = place(command_text, entry_cwd), effect(command_text, failed)
        else:
            continue
        if state is None or (target is not None and repo_of(where) != target):
            continue
        checked = state
    if effect(command, False) is False:
        checked = False
    return None if checked else MESSAGE


def main():
    try:
        event = json.load(sys.stdin)
        with open(event.get("transcript_path") or "") as transcript:
            lines = transcript.readlines()
    except (ValueError, OSError):
        return 0
    message = denial((event.get("tool_input") or {}).get("command", ""), lines, event.get("cwd"))
    if not message:
        return 0
    print(message, file=sys.stderr)
    return 2


def test():
    import tempfile

    def use(i, name, command="", cwd=None, **extra):
        return json.dumps({"type": "assistant", "cwd": cwd, "message": {"content": [
            {"type": "tool_use", "id": i, "name": name, "input": {"command": command, **extra}}]}})

    def result(i, error=False):
        return json.dumps({"type": "user", "message": {"content": [
            {"type": "tool_result", "tool_use_id": i, "is_error": error}]}})

    push = "jj git push -b feat"
    assert denial("jj log", [use("1", "Edit")]) is None
    assert denial(push, []) is None
    assert denial(push, [use("1", "Edit")]) == MESSAGE
    assert denial(push, [use("1", "Bash", "jj squash -u"), result("1")]) == MESSAGE
    assert denial(push, [use("1", "Edit"), use("2", "Bash", "yarn typecheck"), result("2")]) is None
    assert denial(push, [use("1", "Edit"), use("2", "Bash", "yarn typecheck"),
                         result("2", error=True)]) == MESSAGE
    assert denial(push, [use("1", "Bash", "make test"), result("1"),
                         use("2", "Bash", "jj squash -u")]) == MESSAGE
    assert denial(push, [use("1", "Edit"), use("2", "Bash", "yarn test --run a.test.ts"),
                         use("3", "Bash", "jj log -r 'conflicts()'")]) is None
    assert denial(push, ["not json", use("1", "Bash", "jj new abc")]) == MESSAGE
    assert denial(push, [use("1", "Edit"), use("2", "Bash", "jj new abc && yarn typecheck && yarn lint"),
                         result("2")]) is None
    assert denial(push, [use("1", "Bash", "yarn typecheck && jj squash -u"), result("1")]) == MESSAGE
    assert denial("jj squash -u && jj git push -b feat", []) == MESSAGE
    assert denial("jj file edit -r abc a.ts && jj git push -b feat", []) == MESSAGE

    with tempfile.TemporaryDirectory() as root:
        app, skills, workspace = (os.path.join(root, name) for name in ("app", "skills", "ws"))
        for repo in (app, skills):
            os.makedirs(os.path.join(repo, ".jj", "repo"))
        os.makedirs(os.path.join(workspace, ".jj"))
        with open(os.path.join(workspace, ".jj", "repo"), "w") as pointer:
            pointer.write(os.path.join(app, ".jj", "repo"))
        fix = use("0", "Skill", cwd=app, skill="fix-conflict")
        rewrite = use("1", "Bash", "jj squash -u", cwd=app)
        assert denial(push, [fix, rewrite], app) == MESSAGE
        assert denial(push, [fix, rewrite], workspace) == MESSAGE
        assert denial(push, [fix, rewrite], skills) is None
        assert denial(f"cd {skills} && {push}", [fix, rewrite], app) is None
        assert denial(f"jj -R {skills} git push -b main", [fix, rewrite], app) is None
        assert denial(f"cd {app} && {push}", [fix, rewrite], skills) == MESSAGE
        assert denial(push, [fix, rewrite, use("2", "Bash", f"cd {skills} && jj new"),
                             use("3", "Edit", file_path=os.path.join(skills, "a.md"))], app) == MESSAGE
        assert denial(push, [fix, rewrite, use("2", "Bash", "yarn lint", cwd=app), result("2"),
                             use("3", "Bash", f"cd {skills} && jj new", cwd=app),
                             use("4", "Edit", file_path=os.path.join(skills, "a.md"))], app) is None
        typed = json.dumps({"type": "user", "cwd": app, "message": {"content": FIX_COMMAND}})
        assert denial(push, [typed, rewrite], skills) is None
        assert denial(push, [typed, rewrite], app) == MESSAGE
    print("ok")


if __name__ == "__main__":
    sys.exit(test() if "--test" in sys.argv else main())
