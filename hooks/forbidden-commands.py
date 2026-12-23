#!/usr/bin/env python3
"""Block risky Bash commands, and Monitor in subagents: --global in every session, --daniel in /daniel.

Matches the command text directly rather than through an `if: "Bash(x:*)"`
filter. That filter uses the permission-rule matcher, which cannot prove what a
command containing $(...) expands to and matches conservatively, so every rule
fired on any command using command substitution.
"""
import json
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path

GLOBAL_RULES = [
    (r"\bjj\s+op(?:eration)?\s+restore\b",
     "jj op restore is forbidden: it rewinds the whole repo operation log, "
     "which un-registers the workspaces other agents are working in. Correct "
     "your work forward with another squash, or apply the inverse of one named "
     "operation with jj op revert <operation-id>."),
    (r"\bjj\s+(?:undo|redo)\b",
     "jj undo and jj redo are forbidden: they take no target and act on "
     "whichever operation landed last. jj refuses one from another workspace, "
     "but agents sharing this workspace still undo each other's work. Correct "
     "your work forward with another squash, "
     "or apply the inverse of one named operation with jj op revert "
     "<operation-id>, taking the id from jj op log."),
    (r"\bjj\s+op(?:eration)?\s+abandon\b",
     "jj op abandon is forbidden: it discards operation history, and a "
     "workspace whose recorded operation is discarded goes stale. jj workspace "
     "update-stale then rebuilds that workspace as a recovery commit, which "
     "leaves the change divergent and makes the work look lost. Nothing here "
     "needs to prune the operation log."),
    (r"\bjj\s+op(?:eration)?\s+revert\b(?![^;&|]*\b[0-9a-f]{4,}\b)",
     "jj op revert with no operation id defaults to @, the newest operation in "
     "this shared repository, which is usually another agent's. Pass the id of "
     "your own operation, read from jj op log."),
    (r"\bgit\s+stash\b",
     "git stash is forbidden. This repository uses jj, and stashing moves files "
     "out from under every other agent working here."),
    (r"(?<![-\w.])g?(?:sleep\s+[\"']?(?:\.?\d|\$|inf)|timeout\s+(?:-\S+\s+(?:[A-Z]+\s+)?)*[\d$])"
     r"|\bsleep\(\s*\.?\d",
     "sleep, timeout and polling loops are forbidden. Run the command once and "
     "read its output: in the foreground with timeout: 600000 for a long run, "
     "or with run_in_background, which tells you when it exits. To write or "
     "change a file whose text holds sleep, use the Write or Edit tool."),
]

DANIEL_RULES = [
    (r"\bjj\s+diff\b(?![^;&|]*(?:--git|--summary|--stat|--name-only|--types|(?:^|\s)-s(?=\s|$)))",
     "jj diff must be run with --git. Its default format cannot be pasted as a "
     "unified-diff hunk, which is what the report has to contain. Use jj diff "
     "--git <path>, or --summary/--stat/--name-only when you only need the list "
     "of files."),
    (r"\bjj\s+new\b(?![^;&|]*--no-edit\b)",
     "jj new without --no-edit moves the working copy of whichever workspace it "
     "runs in, and workspaces here belong to other agents. To make room for a "
     "commit that has to be new, run\n\n"
     "    jj new --no-edit --insert-before @ -m \"<message>\"\n\n"
     "from the integration workspace: it creates the commit at the branch tip, "
     "rebases @ on top of it, and moves no working copy. Then squash the "
     "handoff's files into it."),
    (r"\bjj\s+(?:abandon|restore)\b",
     "jj abandon and jj restore are forbidden: both discard content that only "
     "exists in a working copy or a commit another agent is sitting on. Correct "
     "work forward with another squash instead."),
]
RULES = GLOBAL_RULES + DANIEL_RULES


SQUASH_WITHOUT_MESSAGE = re.compile(
    r"\bjj\s+squash\b(?![^;&|]*(?:--use-destination-message\b|"
    r"(?:^|\s)-u(?=\s|$)|(?:^|\s)-m(?=\s|$)|--message(?:=|\s)))"
)
SQUASH_MESSAGE = (
    "jj squash must pass -u (--use-destination-message) so it does not open "
    "an editor or replace the destination description. If the destination has "
    "no description, pass -m with the requested message instead."
)


EDIT = re.compile(r"\bjj\s+edit\b")
EDIT_MESSAGE = (
    "jj edit is forbidden in a /daniel workspace: it moves that workspace's "
    "working copy, and the workspace belongs to another agent. Work is parked "
    "with skills/daniel/park-workspace.sh and integrated by /daniel-integrate, "
    "neither of which needs to move a working copy. The integration workspace "
    "may run it, to sit on a conflicted commit and resolve it."
)


UPDATE_STALE = re.compile(r"\bjj\s+workspace\s+update-stale\b")
UPDATE_STALE_MESSAGE = (
    "jj workspace update-stale is forbidden in a /daniel workspace. It "
    "rewrites the files on disk to match a commit, so every edit made since "
    "the last snapshot is discarded, and it can leave the change divergent, so "
    "jj status and jj diff in this directory then report the empty side and "
    "the work looks lost. The workspace going stale is expected and harmless: "
    "it is deleted at cleanup. Read its content from the original workspace "
    "with jj diff --git -r '<workspace-name>@'. If the change is already "
    "divergent, name the side that holds the files with a change offset, "
    "<change-id>/0 for the most recent and /1 for the one before.\n\n"
    "Before anything else: copy every file you edited to your scratchpad "
    "directory. Edits that were never snapshotted exist only on disk, and the "
    "operation log cannot recover them. Then stop and report the stale state, "
    "naming the files you edited."
)


REPO_PROFILE = Path(__file__).resolve().parent.parent / "skills" / "daniel" / "repo-profile.sh"


def repo_rules(cwd):
    if not cwd or not REPO_PROFILE.exists():
        return []
    result = subprocess.run([str(REPO_PROFILE), "dir", cwd], capture_output=True, text=True)
    rules = Path(result.stdout.strip() or "/nonexistent") / "forbidden.json"
    return [tuple(rule) for rule in json.loads(rules.read_text())] if rules.is_file() else []


MONITOR_MESSAGE = (
    "The Monitor tool is forbidden in subagents. Run the command in the foreground once and "
    "read its output."
)


WORKSPACE_WRITE = re.compile(
    r"\bjj\s+(?:[^\s|;&]+\s+)*?(?:squash|rebase|split|absorb|backout|commit|new|converge"
    r"|file\s+(?:edit|delete)"
    r"|bookmark\s+(?:move|set|delete|forget|track|untrack)"
    r"|git\s+(?:push|fetch))\b"
)
WORKSPACE_WRITE_MESSAGE = (
    "This command rewrites shared repository state from inside a /daniel "
    "workspace. Only the integration workspace may do that, and only under the "
    "/daniel-integrate lock: two squashes landing concurrently leave the change "
    "divergent and every other workspace stale, which is how work has been lost "
    "here before. An impl workspace parks its finished work with "
    "skills/daniel/park-workspace.sh, which describes the working-copy commit "
    "and marks it with a handoff/<workspace-name> bookmark, and then stops. "
    "/daniel-integrate squashes that bookmark into the feature line later."
)


WORKSPACE_TARGET = re.compile(
    r"(?:\bcd\s+|(?:^|\s)(?:-R|--repository)[=\s]\s*)['\"]?[^\s;&|]*/daniel-workspaces/"
)


def in_daniel_workspace(command, cwd):
    return "/daniel-workspaces/" in cwd + "/" or bool(WORKSPACE_TARGET.search(command))


def denial(command, cwd="", extra=(), scope=None):
    if scope != "global":
        message = daniel_denial(command, cwd)
        if message:
            return message
    if scope != "daniel":
        return global_denial(command, extra) or push_delete_denial(command, cwd)
    return None


def daniel_denial(command, cwd):
    inside = in_daniel_workspace(command, cwd)
    if inside and UPDATE_STALE.search(command):
        return UPDATE_STALE_MESSAGE
    if inside and EDIT.search(command):
        return EDIT_MESSAGE
    if inside and SQUASH_WITHOUT_MESSAGE.search(command) and WORKSPACE_WRITE.search(command):
        return WORKSPACE_WRITE_MESSAGE
    for pattern, message in DANIEL_RULES:
        if re.search(pattern, command):
            return message
    if inside and WORKSPACE_WRITE.search(command):
        return WORKSPACE_WRITE_MESSAGE
    return None


PUSH_DELETE_MESSAGE = (
    "Pushing a bookmark or branch deletion is forbidden: it deletes the branch "
    "on the remote, and the branch may belong to a teammate or hold an open "
    "MR. jj git push --deleted, a jj git push --bookmark that names a deleted "
    "bookmark, git push --delete and git push <remote> :<branch> are all "
    "blocked. If the local bookmark is gone by mistake, set it again; if the "
    "remote branch has to go, ask Daniel to delete it."
)
JJ_PUSH_DELETED = re.compile(r"\bjj\s+(?:[^\s|;&]+\s+)*?git\s+push\b[^;&|]*\s--deleted\b")
GIT_PUSH_DELETE = re.compile(
    r"\bgit\s+(?:-\S+\s+)*push\b[^;&|]*(?:\s(?:--delete|-d|--mirror|--prune)\b|\s\+?:[^\s;&|]+)"
)
DELETE_THEN_PUSH = re.compile(
    r"\bjj\s+(?:[^\s|;&]+\s+)*?(?:bookmark|b)\s+(?:delete|d)\b.*\bjj\s+(?:[^\s|;&]+\s+)*?git\s+push\b",
    re.S,
)


def shell_commands(command):
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|")
    lexer.whitespace_split = True
    commands, current = [], []
    for token in lexer:
        if token and set(token) <= set(";&|"):
            commands.append(current)
            current = []
        else:
            current.append(token)
    return [c for c in commands + [current] if c]


def jj_push_deletes(command, cwd):
    try:
        commands = shell_commands(command)
    except ValueError:
        return False
    here = cwd or os.getcwd()
    for tokens in commands:
        if tokens[0] == "cd" and len(tokens) > 1:
            here = os.path.join(here, os.path.expanduser(tokens[1]))
            continue
        if os.path.basename(tokens[0]) != "jj" or "--dry-run" in tokens:
            continue
        if any("$" in t or "`" in t for t in tokens):
            continue
        rest = [t for t in tokens[1:] if not t.startswith("-")]
        if "git" not in rest or rest[rest.index("git") + 1:rest.index("git") + 2] != ["push"]:
            continue
        try:
            result = subprocess.run(
                tokens + ["--dry-run", "--ignore-working-copy", "--color=never"],
                cwd=here, capture_output=True, text=True, timeout=15,
            )
        except (OSError, subprocess.SubprocessError):
            continue
        if re.search(r"\[delete from ", result.stdout + result.stderr):
            return True
    return False


def push_delete_denial(command, cwd):
    if JJ_PUSH_DELETED.search(command) or GIT_PUSH_DELETE.search(QUOTED.sub("''", command)):
        return PUSH_DELETE_MESSAGE
    if DELETE_THEN_PUSH.search(command):
        return PUSH_DELETE_MESSAGE + (
            " Run jj bookmark delete and jj git push as separate commands, so "
            "the guard can check what the push would delete."
        )
    if jj_push_deletes(command, cwd):
        return PUSH_DELETE_MESSAGE
    return None


QUOTED = re.compile(r"'[^']*'|\"(?:[^\"\\]|\\.)*\"")


RECURSIVE_RM_MESSAGE = (
    "Recursive rm on a path with a variable, command substitution or glob is "
    "forbidden: an empty or wrong value deletes the wrong folder. Write the "
    "full literal path, in its own command, or skip the delete and write to a "
    "new folder name."
)
HEREDOC_BODY = re.compile(r"(?<!<)<<-?\s*(['\"]?)(\w+)\1([^\n]*)\n.*?^\s*\2\s*$", re.S | re.M)
SHELL_TEXT = re.compile(r"\\(.)|(?<![^\s;&|(])#[^\n]*|" + QUOTED.pattern, re.S)
RM = re.compile(
    r"(?:^|[;&|\n(){`])\s*(?:(?:do|then|else|elif|if|while|until|!|\{|sudo|command|exec|env"
    r"|time|nohup|xargs|\w+=\S*|-\S+)\s+)*(?:/\S*/)?rm(?=\s)([^;&|\n()]*)"
)


def mask_shell_text(match):
    text = match.group()
    if text[0] == "\\":
        return " " if text[1] == "\n" else text[1] if text[1].isalnum() else "_"
    if text[0] == "#":
        return ""
    return "$" if text[0] == '"' and re.search(r"(?<!\\)[$`]", text) else "_"


def recursive_rm_denial(command):
    masked = SHELL_TEXT.sub(mask_shell_text, HEREDOC_BODY.sub(r"\3", command))
    for arguments in RM.findall(masked):
        words = re.sub(r"\d*>+\s*\S+", " ", arguments).split()
        recursive = any(re.match(r"--r|-[a-zA-Z]*[rR]", word) for word in words)
        if recursive and any(re.search(r"[$`*?\[]", word) for word in words):
            return RECURSIVE_RM_MESSAGE
    return None


def global_denial(command, extra):
    if SQUASH_WITHOUT_MESSAGE.search(command):
        return SQUASH_MESSAGE
    for pattern, message in GLOBAL_RULES:
        if re.search(pattern, command):
            return message
    unquoted = QUOTED.sub("''", command)
    for pattern, message in extra:
        if re.search(pattern, unquoted):
            return message
    return recursive_rm_denial(command)


def main():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    scope = "global" if "--global" in sys.argv else "daniel" if "--daniel" in sys.argv else None
    tool_input = event.get("tool_input") or {}
    cwd = event.get("cwd", "")
    if event.get("tool_name") == "Monitor":
        message = MONITOR_MESSAGE if scope == "global" and event.get("agent_id") else None
    else:
        message = denial(
            tool_input.get("command", ""),
            cwd,
            [] if scope == "daniel" else repo_rules(cwd),
            scope,
        )
    if not message:
        return 0
    print(message, file=sys.stderr)
    return 2


def test():
    assert denial("jj op restore abc") == RULES[0][1]
    assert denial("jj op abandon ..abc") == RULES[2][1]
    assert denial("jj workspace update-stale",
                  "/x/daniel-workspaces/feat") == UPDATE_STALE_MESSAGE
    assert denial("cd /x/daniel-workspaces/feat && jj workspace update-stale",
                  "/x/repo") == UPDATE_STALE_MESSAGE
    assert denial("jj workspace update-stale", "/x/repo") is None
    # jj edit resolves conflicts from the integration workspace, and only there.
    assert denial("jj edit xyz", "/x/daniel-workspaces/feat") == EDIT_MESSAGE
    assert denial("jj edit xyz", "/x/repo") is None
    assert denial("jj new") == RULES[7][1]
    assert denial("jj new -m 'x' --insert-before @") == RULES[7][1]
    assert denial("jj new --no-edit --insert-before @ -m 'feat: x'") is None
    assert denial("jj abandon xyz") == RULES[8][1]
    assert denial("jj restore src/a.ts") == RULES[8][1]
    assert denial("git stash") == RULES[4][1]
    assert denial("jj squash --into abc a.ts",
                  "/x/daniel-workspaces/feat") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj bookmark delete handoff/feat",
                  "/x/daniel-workspaces/feat") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj new --no-edit --insert-before @ -m 'x'",
                  "/x/daniel-workspaces/feat") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj git push", "/x/daniel-workspaces/feat") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj converge -r abc", "/x/daniel-workspaces/feat") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj file delete -r abc a.ts", "/x/daniel-workspaces/feat") == WORKSPACE_WRITE_MESSAGE
    # Parking is the one write an impl workspace makes, and it stays allowed.
    assert denial("jj describe -m 'feat: x'", "/x/daniel-workspaces/feat") is None
    assert denial("jj bookmark create handoff/feat -r @",
                  "/x/daniel-workspaces/feat") is None
    assert denial("jj status", "/x/daniel-workspaces/feat") is None
    assert denial("jj workspace forget feat", "/x/daniel-workspaces/feat") is None
    # Integration runs from the integration workspace, so the same squash passes.
    assert denial("jj squash --from handoff/feat --into abc -u a.ts", "/x/repo") is None
    assert denial("jj squash --into abc -u a.ts && rm -rf /x/daniel-workspaces/feat",
                  "/x/repo") is None
    assert denial("jj workspace forget feat && rm -rf ../daniel-workspaces/feat && jj git push",
                  "/x/repo") is None
    assert denial("jj -R /x/daniel-workspaces/feat squash --into abc -u a.ts",
                  "/x/repo") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj --repository=/x/daniel-workspaces/feat git push",
                  "/x/repo") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj undo") == RULES[1][1]
    assert denial("jj redo") == RULES[1][1]
    assert denial("jj op revert") == RULES[3][1]
    assert denial("jj op revert --what repo") == RULES[3][1]
    assert denial("jj op revert 197d348a40f5") is None
    assert denial("jj operation revert d79d4492643c --what repo") is None
    assert denial("jj diff") == RULES[6][1]
    assert denial("jj diff -r @ src/a.ts") == RULES[6][1]
    assert denial("jj diff --git src/a.ts") is None
    assert denial("jj diff --summary -r 'ws@'") is None
    assert denial("jj diff --name-only") is None
    assert denial("jj diff -s") is None
    assert denial("jj squash --into abc a.ts") == SQUASH_MESSAGE
    assert denial("jj squash --into abc -u a.ts") is None
    assert denial("jj squash --into abc --use-destination-message a.ts") is None
    assert denial("jj squash --into abc -m 'message' a.ts") is None
    extra = [(r"\bmake\s+slow\b", "use make fast")]
    assert denial("make slow", extra=extra) == "use make fast"
    assert denial("make slow") is None
    assert denial("grep -n 'make slow' notes.md", extra=extra) is None
    assert denial('rg "make slow" .', extra=extra) is None
    ws = "/x/daniel-workspaces/feat"
    assert denial("make test-integration", ws) is None
    assert denial("WORKERS=32 make test-integration TESTS=tests/foo", ws) is None
    assert denial("make test FILE=src/a_test.py", ws) is None
    assert denial("make typecheck", ws) is None
    assert denial("./bin/lint --fix", ws) is None
    assert denial("cat tsconfig.json") is None
    # The regression these rules used to hit: substitution is not a match.
    assert denial("jj workspace add $(pwd)/../daniel-workspaces/feature") is None
    assert denial("ws=$(pwd)/x; for f in $ws/*; do echo $f; done") is None
    assert denial("make test-integration") is None
    assert denial("jj op log") is None
    assert denial("jj squash --into xykttnxu -u src/a.ts") is None
    assert denial("sleep 15") == RULES[5][1]
    assert denial("until curl -s x; do sleep 2; done") == RULES[5][1]
    assert denial("sleep .5") == RULES[5][1]
    assert denial("sleep \"$delay\"") == RULES[5][1]
    assert denial("/bin/sleep infinity") == RULES[5][1]
    assert denial("gsleep 1") == RULES[5][1]
    assert denial("python3 -c 'import time; time.sleep(5)'") == RULES[5][1]
    assert denial("timeout 30 make test") == RULES[5][1]
    assert denial("gtimeout -s KILL 5s curl x") == RULES[5][1]
    assert denial("timeout --signal=TERM $t yarn dev") == RULES[5][1]
    assert denial("pytest --timeout 30 tests") is None
    assert denial("curl --connect-timeout 5 x") is None
    assert denial("grep -rn timeout src") is None
    assert denial("grep -rn 'time.sleep(' src") is None
    assert denial("jj new", scope="global") is None
    assert denial("jj diff", scope="global") is None
    assert denial("jj undo", scope="global") == RULES[1][1]
    assert denial("jj undo", scope="daniel") is None
    assert denial("jj squash --into abc a.ts", scope="global") == SQUASH_MESSAGE
    assert denial("jj squash --into abc a.ts", scope="daniel") is None
    assert denial("jj squash --into abc a.ts", ws, scope="daniel") == WORKSPACE_WRITE_MESSAGE
    assert denial("jj workspace update-stale", ws, scope="global") is None
    assert denial("make slow", extra=extra, scope="global") == "use make fast"
    assert denial("jj git push --deleted") == PUSH_DELETE_MESSAGE
    assert denial("jj -R /x/repo git push --remote origin --deleted") == PUSH_DELETE_MESSAGE
    assert denial("git push --delete origin feat") == PUSH_DELETE_MESSAGE
    assert denial("git push origin -d feat") == PUSH_DELETE_MESSAGE
    assert denial("git push origin :feat") == PUSH_DELETE_MESSAGE
    assert denial("git push origin --mirror") == PUSH_DELETE_MESSAGE
    assert denial("git push origin HEAD:feat") is None
    assert denial("jj bookmark delete feat && jj git push -b feat").startswith(PUSH_DELETE_MESSAGE)
    assert denial("jj bookmark delete handoff/feat", "/x/repo") is None
    assert denial("jj b d feat; jj git push").startswith(PUSH_DELETE_MESSAGE)
    assert denial("jj git push --deleted", scope="daniel") is None
    assert denial("rg -n 'git push --delete' src") is None
    for command in (
        "SP=/tmp/x; for s in a b; do mkdir $s; rm -rf $SP/$s/check; done",
        "rm -r $d", "rm -R $d", "rm -fr $d", "rm --recursive $d", "rm -r -f $d", "rm $d -rf",
        'rm -rf "$d"', 'rm -rf "${d:?}/x"', "rm -rf /x/$(pwd)", "rm -rf `pwd`", "rm -rf /x/*",
        "rm -rf /x/a?", "rm -rf /x/[ab]", "rm -rf /x/a $d", "rm -rf \\\n  $d",
        "cd /x && rm -rf $d", "false || rm -rf $d", "ls | rm -rf $d", "ls\nrm -rf $d",
        "if true; then rm -rf $d; fi", "sudo rm -rf $d", "/bin/rm -rf $d", "\\rm -rf $d",
        "(rm -rf $d)", "cat > a <<EOF\nhi\nEOF\nrm -rf $d", "echo hi # don't\nrm -rf $d",
    ):
        assert denial(command, scope="global") == RECURSIVE_RM_MESSAGE, command
    for command in (
        "rm -rf /x/a", "rm -rf '/x/a b' \"/x/c d\"", "rm -rf /x/a && echo $d", "rm -rf /x/a; ls *",
        "rm -rf /x/a > $log 2>&1", "rm $f", "rm -f $f /x/*", "rm -f /x/a-r/$f", "rm -rf '/x/$d'",
        'jj commit -m "guards: deny rm -rf $d"', "jj commit -m 'x; rm -rf $d'",
        "cat > a <<'EOF'\nrm -rf $d\nEOF", "grep -rn 'rm -rf $d' src", "echo hi # rm -rf $d",
        "git rm -r $d", "docker run --rm -r $d",
    ):
        assert denial(command, scope="global") is None, command
    test_push_dry_run()
    print("ok")


def test_push_dry_run():
    import tempfile
    with tempfile.TemporaryDirectory() as root:
        def run(*args, cwd=root):
            subprocess.run(args, cwd=cwd, capture_output=True, check=True)
        run("git", "init", "-q", "--bare", "remote.git")
        run("jj", "git", "init", "repo")
        repo = os.path.join(root, "repo")
        run("jj", "git", "remote", "add", "origin", "../remote.git", cwd=repo)
        run("jj", "commit", "-m", "a", cwd=repo)
        run("jj", "bookmark", "create", "-r", "@-", "keep", "gone", cwd=repo)
        run("jj", "git", "push", "-b", "keep", "-b", "gone", cwd=repo)
        run("jj", "bookmark", "delete", "gone", cwd=repo)
        assert denial("jj git push -b gone", repo, scope="global") == PUSH_DELETE_MESSAGE
        assert denial("jj git push -b 'glob:*'", repo, scope="global") == PUSH_DELETE_MESSAGE
        assert denial(f"cd {repo} && jj git push --bookmark gone", root,
                      scope="global") == PUSH_DELETE_MESSAGE
        assert denial("jj git push -b keep", repo, scope="global") is None
        assert denial("jj git push --tracked", repo, scope="global") is None
        assert denial("jj git push", repo, scope="global") is None


if __name__ == "__main__":
    sys.exit(test() if "--test" in sys.argv else main())
