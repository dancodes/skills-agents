#!/usr/bin/env python3
"""Make impl run lint:fix before lint, and cap full lint and typecheck runs per round."""
import json
import re
import sys
from pathlib import Path

CHECK = re.compile(r"\byarn\s+(?:run\s+)?(?:lint|typecheck)\b")
LINT = re.compile(r"\byarn\s+(?:run\s+)?lint(?![:\w-])")
LINT_FIX = re.compile(r"\byarn\s+(?:run\s+)?lint:fix\b")
CD = re.compile(r"\bcd\s+['\"]?([^\s;&|'\"]+)")
MAX_RUNS = 2

FIX_FIRST_MESSAGE = (
    "Run yarn lint:fix before yarn lint, in the same command: "
    "yarn lint:fix > fix.log 2>&1; yarn lint > lint.log 2>&1. "
    "Lint, then fix, then lint again costs a full lint run."
)
CAP_MESSAGE = (
    "You already ran full lint or typecheck {count} times since the last "
    "message from Daniel or the coordinator. Run them once at the end, and "
    "once more after a fix. Do not run them again in this round. For a "
    "mid-work check, use the per-file lint commands from the repo notes. If "
    "lint or typecheck still fails, put the remaining failures in your report."
)


def has_lint_fix_script(command, cwd):
    dirs = [Path(m) if Path(m).is_absolute() else Path(cwd) / m for m in CD.findall(command)]
    for directory in reversed(dirs or [Path(cwd)]):
        package = directory / "package.json"
        if package.is_file():
            try:
                return "lint:fix" in json.loads(package.read_text()).get("scripts", {})
            except ValueError:
                return False
    return False


def lint_without_fix(command):
    lint = LINT.search(command)
    if not lint:
        return False
    fix = LINT_FIX.search(command)
    return not fix or fix.start() > lint.start()


def agent_transcript(event):
    path = event.get("transcript_path") or ""
    agent_id = event.get("agent_id")
    if not path or not agent_id or f"agent-{agent_id}" in path:
        return Path(path) if path else None
    return Path(path[: -len(".jsonl")]) / "subagents" / f"agent-{agent_id}.jsonl"


def is_round_start(entry):
    if entry.get("type") != "user":
        return False
    content = (entry.get("message") or {}).get("content")
    if not isinstance(content, str):
        return False
    origin = (entry.get("origin") or {}).get("kind")
    return origin == "coordinator" or not entry.get("isMeta")


def runs_this_round(lines, current_id):
    count = 0
    for line in lines:
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if is_round_start(entry):
            count = 0
            continue
        if entry.get("type") != "assistant":
            continue
        for block in (entry.get("message") or {}).get("content") or []:
            if (isinstance(block, dict) and block.get("type") == "tool_use"
                    and block.get("name") == "Bash" and block.get("id") != current_id
                    and CHECK.search((block.get("input") or {}).get("command", ""))):
                count += 1
    return count


def denial(command, cwd, transcript_lines, current_id):
    if lint_without_fix(command) and has_lint_fix_script(command, cwd):
        return FIX_FIRST_MESSAGE
    if not CHECK.search(command):
        return None
    count = runs_this_round(transcript_lines, current_id)
    return CAP_MESSAGE.format(count=count) if count >= MAX_RUNS else None


def main():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    command = (event.get("tool_input") or {}).get("command", "")
    if not CHECK.search(command):
        return 0
    transcript = agent_transcript(event)
    lines = transcript.read_text().splitlines() if transcript and transcript.is_file() else []
    message = denial(command, event.get("cwd", ""), lines, event.get("tool_use_id"))
    if not message:
        return 0
    print(message, file=sys.stderr)
    return 2


def test():
    import tempfile

    def bash(command, tool_id="t"):
        return json.dumps({"type": "assistant", "message": {"content": [
            {"type": "tool_use", "id": tool_id, "name": "Bash", "input": {"command": command}}]}})

    prompt = json.dumps({"type": "user", "message": {"content": "Workspace: x"}})
    coordinator = json.dumps({"type": "user", "isMeta": True, "origin": {"kind": "coordinator"},
                              "message": {"content": "The coordinator sent a message"}})
    notice = json.dumps({"type": "user", "isMeta": True, "origin": {"kind": "task-notification"},
                         "message": {"content": "[SYSTEM NOTIFICATION]"}})
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "package.json").write_text(json.dumps({"scripts": {"lint": "x", "lint:fix": "y"}}))
        other = Path(tmp) / "other"
        other.mkdir()
        (other / "package.json").write_text(json.dumps({"scripts": {"lint": "x"}}))
        assert denial("yarn lint > l.log 2>&1", tmp, [], "t") == FIX_FIRST_MESSAGE
        assert denial(f"cd {tmp} && yarn lint", "/", [], "t") == FIX_FIRST_MESSAGE
        assert denial("yarn lint && yarn lint:fix", tmp, [], "t") == FIX_FIRST_MESSAGE
        assert denial("yarn lint:fix > f.log 2>&1; yarn lint > l.log 2>&1", tmp, [], "t") is None
        assert denial("yarn lint", str(other), [], "t") is None
        assert denial("yarn lint:fix", tmp, [], "t") is None
        assert denial("yarn typecheck", tmp, [], "t") is None
        assert denial("yarn oxlint src/a.ts; yarn oxfmt --check src/a.ts", tmp, [prompt] + [bash("yarn typecheck", "a")] * 5, "t") is None
        two = [prompt, bash("yarn typecheck", "a"), bash("yarn lint:fix; yarn lint", "b")]
        assert denial("yarn typecheck", tmp, two, "t") == CAP_MESSAGE.format(count=2)
        assert denial("yarn typecheck", tmp, two + [bash("yarn typecheck", "t")], "t") == CAP_MESSAGE.format(count=2)
        assert denial("yarn typecheck", tmp, two + [notice], "t") == CAP_MESSAGE.format(count=2)
        assert denial("yarn typecheck", tmp, two[:2], "t") is None
        assert denial("yarn typecheck", tmp, two + [coordinator], "t") is None
        assert denial("yarn test --run a.test.ts", tmp, two, "t") is None
    assert agent_transcript({"transcript_path": "/p/s.jsonl", "agent_id": "a1"}) == Path("/p/s/subagents/agent-a1.jsonl")
    assert agent_transcript({"transcript_path": "/p/s/subagents/agent-a1.jsonl", "agent_id": "a1"}) == Path("/p/s/subagents/agent-a1.jsonl")
    print("ok")


if __name__ == "__main__":
    sys.exit(test() if "--test" in sys.argv else main())
