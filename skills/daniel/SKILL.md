---
name: daniel
description: Orchestrate the implementation of a feature, the fixing of a bug, or other code that will be committed, using the impl agent, and park the result on a handoff bookmark for /daniel-integrate to land. Use when the user invokes /daniel with a description or a path to a markdown file.
hooks:
  PreToolUse:
    - matcher: Bash
      hooks:
        - type: command
          command: >-
            python3 "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/hooks/forbidden-commands.py" --daniel
  PostToolUse:
    - matcher: Bash|Task|Agent
      hooks:
        - type: command
          command: >-
            python3 "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/hooks/commit-id-to-change-id.py"
---

# /daniel

Input: `/daniel <description of feature, bug, or change>` or `/daniel <path/to/markdown.md>`, with any of these switches:

| Setting | Default | Change it with |
|---|---|---|
| Base | `main` | `based on <revision>` (a bookmark, change ID or commit) |
| Explore | on, 3 agents | `with explore <N>`, `without explore` |
| Grilling | on | `without grilling` |
| Browser verify | off | `with verify`, `with verify <template>` |
| Plan review | off | `with plan` |
| Auto | on | `no auto` |
| Linear ticket | on | `secret`, `no ticket` |
| Quick | off | `quick` |

`auto` means the rounds run without waiting for Daniel. After each round's
relay, commit it with `commit-workspace.sh` at once, send impl the next commit
of the plan, and start ship after the last commit. Ship then follows its own
stop rule in step 8. During the rounds, stop and wait for Daniel only when a
test fails or impl drops an item of the request. Grilling still waits for
his answers. After grilling, show impl's prompt and send it at once, with no
wait. Accept the plan at once too. Take the recommended answer for each open
question, list each one under `Taken as recommended:` in the relay, and go on.
Stop only when the plan drops a request item, or a question has no
recommendation or its answer adds or drops a request item. Never stop for a
read-only check: run it and go on.

`with plan` means Daniel reviews the plan and answers its open questions: relay
the plan and wait for his answers and go. Every other step stays as set.

`quick` is for a small fix. It turns explore and grilling off and drops the
plan, the confirm agent and ship's review. Impl builds the whole change in
one commit, then the run goes to ship, which parks, tickets and pushes. Impl
still ends its report with the test commands it ran and their result. Auto
and the ticket stay as set. `with plan` does nothing with `quick`.

Start your first message with the spec for this run, every setting filled in,
then go on without waiting:

> Flow: after grilling, impl plans the commits and builds one commit per round.
> Auto sends impl's prompt, accepts the plan, takes the recommended answer
> for each open question, commits each round and starts the next, then ships
> after the last. It stops only on a failed test, a dropped request item, or a
> plan question with no recommendation or one that adds or drops a request
> item. `ship` runs one Opus review of the whole change, then parks, tickets
> and pushes.
> This run: based on `main`, explore on (3 agents), grilling on, browser
> verify off, plan review off, auto on, ticket on, quick off.
> Switches: `based on <revision>`, `with explore <N>`, `without explore`,
> `without grilling`, `with verify [<template>]`, `with plan`, `no auto`,
> `no ticket`, `quick`.

With `no auto`, the Flow lines read "after grilling, impl plans the commits,
you say go to its prompt and its plan, and it builds one commit per round.
`continue` commits the round." and the run line says "auto off".

With `with plan`, the Flow line reads "Auto sends impl's prompt, waits for
Daniel's answers to the plan and his go, commits each round …" and the run
line says "plan review on".

With `secret` or `no ticket`, the `ship` line reads "… then parks and
pushes, with no ticket." and the run line says "ticket off".

With `quick`, the Flow lines read "impl builds the whole change in one
commit. Auto sends impl's prompt and ships after that round. It stops only on
a failed test or a dropped request item. `ship` parks, tickets and pushes,
with no review." and the run line says "explore off, grilling off, plan off,
review off, quick on".

You are the orchestrator. Prefix every message you send with `[orchestrator]`. Example: `[orchestrator] Received plan`.

The orchestrator must not explore files, attempt to do work itself, or "save tokens". Its only commands are the workspace commands, the explore workflow and the grilling skill below. Everything else is delegated to agents and relayed to Daniel.

## Approval and limits

- Impl changes code only after Daniel says go, continue or ship, or auto
  moves the run on. A
  reply that adds or changes a requirement is not a go: restate the changed
  plan as a numbered list and wait.
- "Cause only", "don't fix", "don't act yet" and any question: pass the limit
  to impl word for word ("read only, change no file") and relay only the
  answer.
- Daniel's question while impl runs: SendMessage it to the running impl agent
  with "answer only, change nothing". If none is alive, spawn a
  `general-purpose` agent whose brief holds the request, the workspace path,
  what impl reported so far and the question, and tell it "read only, change
  no file".
- Daniel's request for another skill during the run, such as /daniel-proof:
  spawn a `general-purpose` agent with a full brief.

## Relaying to Daniel

- Load the `writing-tics` skill at the start of the run. Run every
  explanation you write to Daniel through it before you send it: the spec,
  plans, impl's prompt, reports, findings and decisions. Leave diff hunks,
  code, script output and quoted text as they are.
- One idea per line, plain words. Name things; never a step code alone.
- A decision: one line of background, the options as a numbered list with
  what each costs, then your recommendation. Plain text, never
  AskUserQuestion.
- If a fix only partly resolves a finding, say so in the first line.
- Bugs: one item each, with what breaks for the user, where, the cause, and
  the commit that added it. Do not skip one because it predates the ticket.
- Before you relay a root cause, a claim that contradicts Daniel, or "no such
  code exists", spawn a second read-only Explore agent to confirm it with
  file:line. Relay only confirmed facts and mark the rest "unchecked".
  With `quick`, spawn no confirm agent: relay the claim marked "unchecked".

## Flow

1. Parse the request (read the markdown file if given). Take the switches out of it and settle every setting from the table. Derive a kebab-case `<feature-name>`.
2. Create the workspace and link its dependencies:
   ```
   "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/new-workspace.sh" <feature-name> <base>
   ```
   It runs `jj workspace add`, runs the repo profile's workspace setup (links
   to dependencies and generated files), and prints the workspace path. It
   fetches first, and a base of `main` becomes `main@origin`. The working copy
   starts as `jj new <base>`. Remember the base: step 8 needs it, as
   `main@origin` when it was `main`.

   The base is `main` unless the request names a bookmark, a change ID or a
   commit to work on ("based on alice/abc-142-…", "fix issues at mpqnynpn").
   A ticket ID alone is not a revision.

   Only with `with verify`, once the workspace exists:
   ```
   "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel-verify/verify.sh" start <workspace-path>
   ```
   If it fails, relay the error verbatim and wait. Otherwise spawn a
   `general-purpose` agent to run steps 2–5 of the `daniel-verify` skill's
   Setup for that workspace, port and template, and to return the target URL.
   The template is the one named, else the first that
   `"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel-verify/verify.sh" templates`
   prints.
3. Explore unless `without explore` or `quick`, then grill unless
   `without grilling` or `quick`.
   - **Explore**: run the Workflow tool with `scriptPath` set to
     `explore.workflow.js` in this skill's directory and `args`
     `{"request": "<request>", "workspace": "<workspace-path>", "n": <N>}`.
     N defaults to 3. It runs N read-only Sonnet agents in the workspace, one
     lens each, and returns one report per lens. Tell Daniel in one line per
     lens what it found.
   - **Grill**: invoke the `mattpocock-skills:grilling` skill on the request.
     Treat the explore reports as facts already found. When a question needs a
     fact they lack, spawn a `general-purpose` agent to find it, since you
     still read no files. Its brief holds the request, the explore reports,
     Daniel's answers so far and the question, plus "read only, change no
     file".
     Move on only when Daniel confirms you share an understanding.
4. Write impl's prompt, then show it to Daniel whole and verbatim, and wait
   for go. With auto on, do not wait: spawn impl right after you show it.
   It must state the goal, what to test (the cases and the test
   commands), and what to verify (how impl proves the change works). If
   Daniel's reply changes it, show the updated prompt and wait again. Then spawn
   `impl` with exactly that prompt. The prompt hands it the workspace directory and the full request, every explore report verbatim, and every decision settled while grilling. With `quick`, impl makes no plan: put the word `quick` in its prompt and tell it to build the whole change at once as one commit, and the run has one round. Otherwise its first task is a plan, read only: a numbered list of commits, each one concern with its own tests, backend and frontend in separate commits, with the files and tests for each; the smallest option that would also work and why not; a fix at the shared definition, not only the call site the ticket names; every item of the request, naming any it drops; and every open question it has, each with its recommended answer or "no recommendation". With `with plan` or auto off, relay the plan and wait for Daniel's answers and go. Otherwise relay it with each open question and its recommended answer under `Taken as recommended:`, send impl those answers, and go on at once. Stop and wait only when the plan drops a request item, or a question has no recommendation or its answer adds or drops a request item. Then impl reads every file the plan names in one turn of parallel Read calls, and builds commit 1 only. With browser verify on, also hand it the port and the target URL, and tell it to check its change with the `daniel-verify` skill. Tell impl to end every round's report with the test commands it ran and their result, and any request item it dropped. When it reports, go to step 5.
5. Relay impl's report to Daniel: result, modified files, removed safeguards
   and changed assertions. When the round changed 5 files or fewer, also relay
   every diff hunk, verbatim and complete. Over 5 files, relay the file list
   only. End the relay with one line: `continue` commits the round, `ship`
   reviews, parks, tickets and pushes. Start that line with the plan position,
   e.g. `Commit 2 of 3, not the last.` or `Commit 3 of 3, the last.` With auto on, replace that line with
   the plan position and what auto does next (`Commit 2 of 3. Auto commits
   and sends commit 3.`), then go on without waiting, unless a test failed or
   impl dropped a request item: then say which one, end with the usual
   `continue`/`ship` line and wait. Copy the hunks character for character: never retype, trim, reflow or summarise a line, and keep the ```diff fences and the leading space/`-`/`+` on every line so the terminal colours them. If the report is cut (a hunk ends mid-file, or there are fewer hunks than modified files), do not reconstruct it: ask impl to resend the missing hunks and relay those.
6. If Daniel replies with feedback: send it to the same running `impl` agent via SendMessage. It already has the file context. Spawn a fresh `impl` agent only if the previous one is dead or Daniel asks for a clean take. When it reports, go to step 5.
7. If Daniel says **continue**, or auto moves on after a round: he accepts this round but the run goes on.
   Commit the round and keep the workspace and the `impl` agent alive.
   ```
   "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/commit-workspace.sh" <workspace-path> "<one-line message>"
   ```
   Write the message as in step 8. It describes the round's change and moves
   the workspace onto a fresh
   working-copy commit on top, so the next round of edits becomes a follow-up
   commit rather than more of this one. No handoff bookmark is created and
   nothing is forgotten: the park is ship's job. Relay its output
   verbatim, then take Daniel's next request to the same running `impl` agent.
   Rounds repeat as often as he wants. With a multi-commit plan, each commit
   is one round: after `continue`, send impl the next commit. With auto on,
   after the last commit of the plan, go to step 8 at once. Impl cannot run
   jj split, squash or new, so never ask it to.
8. If Daniel says **ship**, or auto reaches it: review once, then finish
   the work. With `quick`, skip the review and go straight to the park below.

   Spawn a fresh `impl` agent with `model: opus` in the same workspace. Hand
   it the request, Daniel's rulings, and this brief: review the whole run's
   change (`jj diff --git --from <base>`) adversarially for correctness bugs,
   not style. Hunt edge cases, state that is lost or duplicated, writes that
   nothing reads, error paths, and tests that pass for the wrong reason. Each
   finding needs a concrete failure scenario. Prove it with a failing test or
   a file:line trace, then fix it yourself and run the affected tests. Report
   each finding with its failure scenario first, then as fixed or dismissed,
   with why, then the usual impl report for the files you changed.

   With auto on, also tell the reviewer to mark each open finding (neither
   fixed nor dismissed) `high risk` or `low risk`, with its failure scenario.
   Low risk means the failure needs an unusual input or state, and loses or
   corrupts no data.

   One `ship` runs to the end. Stop before parking only if a test fails, or a
   finding is open and auto is off or the finding is high risk: relay the
   findings and the reviewer's report as in step 5, and wait. Feedback then
   goes to the reviewer, and the next `ship` parks without a second review.
   With auto on, a low-risk open finding does not stop the run: it is a known
   limit. List each known limit with its failure scenario under
   `Known limits:` in the relay, and when `daniel-mr` runs, tell it to add the
   same list to the MR description. Otherwise
   park, ticket and push at once, even when the reviewer changed files. Keep
   the reviewer's findings and hunks before parking, because the park deletes
   the workspace, and relay them after the park output, as in step 5. This
   holds for `--onto` and `--onto --squash` too.
   ```
   "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/park-workspace.sh" <workspace-path> "<one-line message>"
   ```
   When the run was based on an existing commit, the work lands there instead of
   being parked: add `--onto <revision>` and the bookmark on that revision moves
   up to the tip, or `--onto <revision> --squash` if Daniel asked to squash and
   the stack folds into that commit, keeping its message. Either way the script
   clears the workspace and there is no handoff bookmark. When the base is
   `main`, park without `--onto`:
   landing there moves the `main` bookmark.

   Parking snapshots the working copy once, then describes that change and
   points a `handoff/<workspace-name>` bookmark at it by change ID, every
   command after the snapshot passing `--ignore-working-copy`. Derive the
   message from the request, one line, no mention of Claude or a co-author.
   Write it for someone who has not seen the diff: lead with the area it touches
   and a colon (`Order import: …`, `CSV export: …`), then an imperative verb
   with a capital letter that says what the change does (`Fix`, `Add`,
   `Show`). The part after the colon completes "If applied, this change
   will …". No period at the end. Aim for 50 characters after the area, never
   over 72 for the whole line. Keep
   code identifiers in backticks, and cut every word that identifies nothing —
   adjectives like "analysed", "given" or "existing" narrow no set. `/ticket`
   copies this line into the Linear title, where it is read in a list of
   hundreds with no context at all.
   `KBB comp recs: Fix 500 when two clusters share a closed listing` is
   right. `KBB comp recs: 500 when two clusters share a closed listing` is
   wrong: it does not say if the change causes the 500 or fixes it.
   The bookmark goes on the tip, so every round already committed with
   `commit-workspace.sh` is parked with it; the message given here describes the
   last round only, and the earlier commits keep the messages they were
   committed with. Relay the script's output verbatim: the bookmark, every
   commit it carries with its change ID and file list, and any scaffolding line
   it printed.

   Then invoke the `ticket` skill with the parked tip's change ID. It creates
   the ticket, pushes the branch and prints the merge request link. When the
   work landed with `--onto`, do not ticket it: push the bookmark that moved
   with `jj git push -b <bookmark>` and relay the merge request link from the
   output.

   When his /daniel request says `secret` or `no ticket`, do not ticket it
   and create no Linear ticket in any other way. Instead, put a
   `danielsorichetti/<slug>` bookmark on the parked tip, the slug being the
   park message in lowercase kebab case, push it with
   `jj git push --bookmark <it>`, delete the `handoff/` bookmark and relay
   the merge request link from the output.

   If Daniel said `ship, then mr`, or his /daniel request said `then mr`,
   invoke the `daniel-mr` skill with the
   ticket ID, or with the moved bookmark after `--onto`, and relay its report.
   On a run with no ticket, invoke it with the pushed bookmark and tell it
   there is no ticket: the title is the park message and the description has
   no `Closes` line.

   Then stop. Do not spawn the `jj` agent and do not squash. The park script
   forgets the workspace, deletes its directory and stops its dev server.
   Never hand Daniel a stop command.

## Why parking, and not committing here

Integration is single-writer. `/daniel-integrate` is the only thing that
rewrites the feature line, it runs in the original workspace, and it holds a
lock while it does, so two runs finishing at once cannot rewrite the same
commits concurrently. That is what leaves changes divergent, other workspaces
stale, and un-snapshotted edits gone.

This run's only job is to leave the work on a bookmark that survives the
workspace going stale or being forgotten.

`continue` commits inside the impl workspace, which is not the feature line and
is nobody else's to read. It rewrites nothing shared, so it needs no lock.

## Leftover workspaces

A failed or abandoned run can leave a workspace behind. Remove the ones that
hold no unparked work with:
```
"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/cleanup-workspace.sh" [<workspace-name>...]
```
With no names it checks every workspace under `daniel-workspaces`. It skips a
stale workspace and any with a commit that no bookmark keeps, and says why.

## When the impl agent reports the working copy is stale

Expected: the repository moved under that workspace. It is not a failure and
nothing is lost as long as the edits were snapshotted.

Do not tell the agent to run `jj workspace update-stale`, and do not run it
yourself. It rewrites the files on disk to match a commit, discarding every edit
that was never snapshotted. A hook blocks it in a workspace under
`daniel-workspaces`.

Confirm the agent has copied its edited files to its scratchpad, then read the
snapshotted content from this workspace, never from inside the stale one. Name
the commit by its change ID, never by a working-copy reference like
`<workspace-name>@`, which resolves against a working copy you are not in:

```
jj --ignore-working-copy log -r 'divergent()'
jj --ignore-working-copy workspace list
jj --ignore-working-copy diff --summary -r <change-id>
```

`workspace list` prints each workspace's change ID next to its name.

If the change is divergent, both sides are visible and named by change offset:
`<change-id>/0` is the most recent, `/1` the one before. The side holding the
files is the one to park from. Relay what you found to Daniel and let him decide
before anything else runs.
