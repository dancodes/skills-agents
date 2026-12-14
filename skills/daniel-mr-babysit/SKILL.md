---
name: daniel-mr-babysit
description: Watch Daniel's open GitLab MRs until they merge. Approve and set auto-merge at each MR's deadline, fix failed pipelines and conflicts through /daniel subagents, and retry stuck jobs. A soft MR only gets auto-merge when a code owner approves it with no notes. Use when Daniel invokes /daniel-mr-babysit, or asks to babysit, soft babysit, watch or land MRs by a time.
argument-hint: <MR>@<HH:MM>|<MR>@soft [...] [until HH:MM]
---

# /daniel-mr-babysit

Watch a set of MRs in this session until every one merges, or until midnight
(or `--until`).

## 1. Settle the input

Read the profile: `"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/repo-profile.sh" dir`,
then the "Babysit" section of `mr.md` in that directory. It gives the GitLab
project, the time zone and the usernames whose notes are not reviews. No
profile, or no "Babysit" section: stop and ask Daniel.

Every MR needs a number (or URL) and a deadline time in the profile's time
zone. Take what the invocation gives. Ask for each missing MR or time, and for
a time already past today. Never guess one. The deadline is when the watch
approves the MR and sets auto-merge.

A soft MR (`<MR>@soft`, "soft babysit") has no deadline. Merge it only if a
code owner approves it as it is: no note, not even a nit. Never approve a soft
MR, and never give it a deadline, since the deadline approves. When Daniel names
an end time ("until 9pm"), pass `--until <HH:MM>`.

## 2. Start the watch

Pick a state directory: `/tmp/daniel-mr-babysit/<first MR>-<YYYYMMDD>`.

Start the Monitor tool with `timeout_ms: 1800000` and this command:

```
python3 "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel-mr-babysit/watch.py" \
  --project <project> --tz <time zone> --ignore <usernames, comma-separated> \
  --state <state directory> <MR>@<HH:MM> ...
```

It checks every 60 seconds and prints a line only when an MR changes. It
does the deadline work itself:

- At or after the deadline: approve the MR if it is not approved, then set
  auto-merge. It approves again after a push removes the approval.
- Before the deadline: if the MR is approved and has no notes from other
  people, set auto-merge at once.
- Soft MR: never approve. Set auto-merge only when GitLab says every approval
  rule is met (code owner included), someone other than Daniel approved, and
  nobody outside `--ignore` and Daniel left a note. A note after the watch set
  auto-merge cancels it.
- Every MR: set auto-merge only when the MR has a head pipeline. With none,
  GitLab merges at once and skips the merge train. GitLab drops the head
  pipeline when the target branch changes. Its commit is the trial merge with
  the target, not the MR's last commit, so the watch does not compare commits.
  With no head pipeline, the watch starts one, prints a `no pipeline on` line
  and sets auto-merge on a later check, when the pipeline shows.

`--until <HH:MM>` stops the watch at that time with an `END` line, in place of
the midnight cutoff. `--interval <seconds>` sets the check period.

When the monitor expires, start it again with the same command. The state
directory keeps it from repeating lines. Use `--once --dry-run` to see one
tick without approving, merging or writing to the state directory.

Add a one-time backup with CronCreate for each MR, one minute after its
deadline. Cron reads the machine's local time:
`date -d 'TZ="<time zone>" <HH:MM> + 1 minute' '+%M %H %d %m'`. Prompt: run
`watch.py … --once` for that MR, then confirm it is approved with auto-merge
on, and fix it if not. Delete an MR's backup once it has both. A soft MR gets
no backup cron.

## 3. Act on each event

| Event | Action |
|---|---|
| `failed_jobs=` lists a job | Pipeline fix, below. Do not ask. |
| `conflicts=True` | Conflict fix, below. Do not ask. |
| `open_threads=` above 0, or `comments=` goes up | Read the new notes. Ask Daniel what to do, with options and a recommendation. Never reply to or resolve a thread yourself. His chosen fix goes through the pipeline fix flow. |
| `STUCK job` | Cancel and retry it: `glab api -X POST projects/<URL-encoded project>/jobs/<id>/cancel`, then `…/retry`. A second STUCK for the same job name on this MR: ask Daniel. |
| `ERROR` | Read it. Retry once by hand. If it repeats, tell Daniel. |
| An auto-merge, approve or start pipeline line that says `failed:` | Find out why from the MR, then fix it or tell Daniel. |
| `state=merged` | Delete that MR's backup cron. |
| `ALL DONE` | End, below. |
| `CUTOFF` or `END` | Stop the watch and report each MR that is still open and why. |

A soft MR gets no fixes: for `failed_jobs=`, `conflicts=True`, notes or
`STUCK`, only tell Daniel. Daniel can turn fixes on for a soft MR. It then gets
the pipeline, conflict and STUCK fixes of a deadline MR, and notes still go to
him. Report every soft auto-merge or cancel line.

Only one fix runs per MR. A new failure while a fix runs waits for that fix.

### Pipeline fix

Every code fix, from a failed pipeline or from Daniel's answer on a thread,
runs `/daniel` in a new `general-purpose` subagent, in the background. Give it
this prompt, filled in:

> MR !<N>, branch `<bookmark>`. <The failed jobs with their URLs, or Daniel's
> chosen fix with the thread text.>
> First find the cause: read the job log (`glab api projects/<URL-encoded project>/jobs/<id>/trace`).
> The owning commit is the newest commit in `::<bookmark> ~ ::trunk()` that
> touched the file at fault (`jj --ignore-working-copy log -r '…'`).
> Then invoke the `daniel` skill with: `<fix request> without explore
> without grilling based on <owning commit>`. Browser verify stays off.
> Daniel has said go and ship for every step. Do not wait for a reply. Keep the
> ship review. At ship, park with `--onto <owning commit> --squash`, then push
> `<bookmark>` and every other bookmark of Daniel's that the rewrite moved.
> Do not create a ticket.
> Report the cause, the pushed commit and the diff hunks verbatim, or only the
> file list when more than 5 files changed.

When it reports, relay the cause, the pushed commit and the hunks or file
list to Daniel. Do not wait for a reply. The watch picks up the new pipeline.

### Conflict fix

Run it in a new `general-purpose` subagent, in the background, with this
prompt:

> MR !<N>, branch `<bookmark>`, conflicts with trunk. Work only in a new
> workspace: `"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/new-workspace.sh"
> babysit-conflict-<N> <bookmark>`, and run every command from the path it
> prints. `jj git fetch`, then `jj rebase -b <bookmark> -d 'trunk()'`. Then
> invoke the `fix-conflict` skill with `<bookmark>` and follow all its steps,
> push included. Leave other conflicted bookmarks alone. Last, remove the
> workspace with `"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/cleanup-workspace.sh"
> babysit-conflict-<N>`. Report as the fix-conflict skill says.

Relay its report to Daniel without waiting for a reply.

## 4. Report

Write to Daniel only when an MR changes in a way that matters, an action ran, or
he must decide. On a quiet tick, write nothing. Give times in the profile's
time zone.

Give every status update as a table with emojis, not as prose. Open with
`Status at <HH:MM>:`, then one row per open MR the watch still tracks:

| MR | About | Pipeline | Approved | Auto-merge | Conflicts | Notes | Auto-fix |
|---|---|---|---|---|---|---|---|
| !7952 | paired sales copy button | ✅ passed | ⏳ no | 🤖 waiting | ✅ none | 0 | 🚫 report only |
| !7956 | greyed-out exterior feature chips | ❌ failed: `frontend.test-integration 6/6` | ⏳ no | 🤖 at 21:00 | ⚠️ yes | 💬 2 | 🔧 on |

Use these values in each column:

| Column | Values |
|---|---|
| About | 2 to 5 words you write from the MR title that say what the MR is about. Not the full title, its prefix or any substring of it, and no ticket id. |
| Pipeline | ✅ passed · 🔄 running · ❌ failed: `<job names>` · ⚪ none |
| Approved | ✅ yes · ⏳ no |
| Auto-merge | 🤖 waiting (soft MR: the watch sets it when the MR is approved) · 🤖 at `<HH:MM>` (deadline MR: the watch approves and sets it then) · 🤖✅ set by me · 🦊 set in GitLab · 🛑 cancelled by a note |
| Conflicts | ✅ none · ⚠️ yes |
| Notes | 💬 `<count>` · `0` |
| Auto-fix | 🔧 on · 🚫 report only |

- **About:** read each MR's title once, when the watch adds it
  (`glab api projects/<URL-encoded project>/merge_requests/<N>`, field
  `title`). Keep the same words for that MR in every table of the watch.
- **Auto-merge:** tell apart who set it. 🤖✅ means the watch printed an
  `auto-merge: ok` line for that MR. 🦊 means `automerge=True` with no such
  line, so a person set it in GitLab. Never show a bare "off": an open MR is
  always waiting for the watch, set, or cancelled.
- **Notes:** show the column in every table, for every MR. The value is the
  watch's `comments=` count: notes written by people, without system notes,
  the `--ignore` usernames and Daniel. Put 💬 only before a nonzero count.
  Show a zero as `0`, with no emoji.
- **Auto-fix:** 🔧 for a deadline MR, and for a soft MR that Daniel turned
  fixes on for. 🚫 for any other soft MR.
- **Merged MRs:** take the MR out of the table. Add one line under it:
  `✅ !<N> merged at <HH:MM>.`
- **Actions and decisions:** after the table, give one short line for each
  action that ran (a fix agent's report, a retry, an approval). Questions go in
  the "What I need from you" section, as usual.

## 5. End

When every MR has merged, stop the monitor (TaskStop), delete every cron
from this watch (CronList, CronDelete), and show a table: MR, title, merged
at. Name any MR that missed its deadline and why.
