---
name: daniel-proof
description: Prove each claim of a feature on a local app session with one explained video and sharp cropped screenshots taken during the browser check, by chaining /daniel-verify, /daniel-video-record and /daniel-video-annotate. Use ONLY when Daniel asks for proof or invokes /daniel-proof, including through an agent he asked to run it. Never start it on your own.
---

# /daniel-proof

Input: the claims to prove (pasted text, a Linear ticket, or a feature description), and optionally the workspace root and the source session. Output, all in the `<dir>` that /daniel-video-record sets:
- `<slug>-explained.mp4`, the video that /daniel-video-annotate writes
- for a before and after, `<slug>-combined.mp4` in `${TMPDIR:-/tmp}/video-record/<slug>-combined/`
- when long form filling is sped up, `-fast.mp4` beside the explained or combined video it came from
- `<slug>-shots/<id>.png`, one sharp crop per shot, taken during the browser check
- `<slug>-shots/shots.md`, the manifest
- `flow/`, the kit that a rerun of the same flow starts from

Only the explained MP4 goes on an MR or a Linear ticket, as its `-fast.mp4` when there is one. The crops and `shots.md` stay local, for the proof check and the report, unless Daniel asks for images.

## Before and after

By default a proof is a before and after. Record the same flow twice: on the target branch (before, such as `main`) and on this branch (after), each in its own jj workspace. Make a missing one with `"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel/new-workspace.sh" <slug>-before <target>`. The slugs are `<slug>-before` and `<slug>-after`. Make 3 videos: before, after, and the combined video of step 7 of /daniel-video-annotate.

Skip the before side when it makes no sense, for example a new feature whose screens do not exist on the target branch. Then make only this branch's video, and say so in the report. Daniel can also ask for one side only.

Run /daniel-proof in a `general-purpose` agent with a full brief, so it can start the claim agents of step 3.

Each step below runs one of the three skills. Read that skill and follow it, with the changes listed here.

## 0. Reuse a flow kit

When Daniel asks for a flow that was proved before, for example the same proof on the fixed commits, look for its kit in `${TMPDIR:-/tmp}/video-record/*/flow/`. Read the kit first. Reuse its shot list, selectors and prep script. In step 3, check only the shots whose page changed. In step 4, measure again only the targets and timings that moved, then record one take.

## 1. Start everything in one turn

In one message:
- Settle the reading speed: step 0 of /daniel-video-annotate, the speed the user gave, else 350 wpm.
- Start the dev server of each side: /daniel-verify Setup step 1, `"$verify" start <workspace-root>`.
- Read the SKILL.md of /daniel-verify, /daniel-video-record and /daniel-video-annotate, and the profile's `verify.md` and `video.md`, all with parallel Read calls.

Done when you have a reading speed or a fixed hold, and each side's server is up.

## 2. Write the shot list

Turn every claim into one or more shots. A shot names:
- an id (`1a`, `1b`, `2a`: the number is the claim, the letter the shot)
- a title: one sentence stating what the shot proves, with the exact values it shows
- where it lives: the page, the panel and the region
- the labels and numbers that must be visible for the shot to count as proof
- the context each must-see value needs to read correctly, such as its row label, column header or field name

Each shot proves one point, so it shows only its must-see values and their context. Split a claim into more shots before you widen one.

Cover both sides of each claim. For a claim "X is not adjusted but Y is", show X at 0 or missing and Y priced, and show the table as well as the detail panel.

Done when every claim has at least one shot and every shot names its must-see values.

## 3. Check in the browser, and take the crops

Run /daniel-verify: the rest of its Setup, then its "Checking a change" on the screens of every shot. Check the claims on this branch only. Look at the source session read only: never edit values, delete records, or trigger dialogs on it. Change data only in a clone, made as step 2 of /daniel-video-record says.

When two or more claims sit on different page states, start one Sonnet agent per claim, all in one message. Brief each with its claim and shots, the port, `<dir>`, `<slug>`, the source session, and this step. Tell it: the dev server is running, do not stop it, do not run `set-target`, `$video try` or `$video record`. Each agent opens its own tab, makes its own clone when it changes data, and does this step for its shots. It writes `<dir>/findings-<claim>.md`: per shot, confirmed or contradicts with what the UI shows, the crop path, the requests that prove it, each target as a selector or `text=` target, and each measured timing. Claims on the same page state stay with one agent.

At each shot, once its must-see values are in the right state:
- Take its crop: `$video crop <tab-id> <dir>/<slug>-shots/<id>.png <target> [| <target> ...]`. It waits for the screen lock, brings the tab to the front and saves the same sharp 2x crop as a `shot` line.
- Read the crop at once. Take it again in the same state when it is cut off, misses a must-see value or its label, or holds UI the shot does not need. A retake costs no recording. When the targets are far apart, such as a row label and a value ten columns away, split the shot in two.

If the UI contradicts a claim, keep the shot, rename its id to `<id>-contradicts`, and note exactly what the UI shows.

Done when every shot is confirmed or marked as a contradiction, and has a legible crop.

## 4. Record one take

Run /daniel-video-record for one flow that passes every shot in id order. For a before and after, record that flow once on each side, with the same steps where the screens match. The dev server from step 3 is running: skip its step 1.1 and do not run `set-target`.

- Make the clones in step 2 of /daniel-video-record in one call: the probe and the take when the flow changes data, else one for both. Make a spare only after a miss.
- Probe from the findings of step 3. Do not check the claims again. In your own tab, in the state in which the video clicks them, measure the screen coordinates and the wheel counts, and time what step 3 did not.
- The steps file has no `shot` lines. At each shot, rest the cursor on the must-see value long enough to read it.
- Record one take on the take clone, and check its frames as step 6 of /daniel-video-record says. Retake on a new clone only when a click missed or a page was still loading. A bad crop is never a reason to retake: take it again with `$video crop` in the probe tab.
- When the flow passes the 280 s limit, record one video per claim.

Done when the frames of the take show every shot.

## 5. Write the manifest

Use the crops you read in step 3; do not open them again. Every must-see label and number has to be legible and match the claim. Then write `shots.md` in that folder, one section per shot in id order:

```markdown
## 1a. <title>
![1a](1a.png)
Shows: <the exact values visible>
```

A contradicting shot gets the title "Contradicts claim <n>" and states what the UI shows.

Done when every shot has a legible PNG and a `shots.md` entry.

## 6. Annotate

Run /daniel-video-annotate on each recording, with the reading speed or hold from step 1 and the shot list as the source. Skip its step 0.

- Pause once per shot, on its must-see value, and box that value. Add no pause that announces an action.
- Start each caption with the shot id, then the exact values the frame shows, in about 8 words. A contradicting shot's caption states what the UI shows and never calls it proof.
- For a before and after, give both sides the same pauses in the same order. Then run its step 7 to make the combined video.
- Speed up long form filling at 3x in the finished video, as its step 8 says.

Done when its step 6 check passes for every pause.

## 7. Keep the flow kit

Copy into `<dir>/flow/`:
- the steps file
- the selector and tag scripts
- `prep.sh`, the commands that bring a clone's tab to the start state, with the tab id and the clone URL as arguments
- `shots.md`, the shot list of step 2
- the findings files of step 3

Done when a rerun can start from `flow/` alone.

## 8. Report

Per video: the explained MP4 path, its size and duration. For a before and after, also the combined video and the pauses it shows side by side. The sped-up stretches, with the factor and the old and new times. When you skipped the before side, say why. The shots folder and `shots.md`. The `flow/` folder. Per shot: the values the crop shows, and the request that proves it. Then the contradictions, the inferred captions, and the console errors and failed requests from the events log. Write "None" when a list is empty.

Stop the dev server as the Stop section of /daniel-verify says.

Then, if this run made a jj workspace for the proof, check it with `jj diff -r <name>@ --stat`. When the diff is empty, do not ask: run `jj workspace forget <name>`, delete its directory, and end the report with `Workspace <name> forgotten.` Ask Daniel only when the workspace has changes. Never touch a workspace this run did not make.
