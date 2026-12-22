---
name: daniel-video-annotate
description: Turn a screen recording into a short explained version by cutting the still waits, speeding up routine input, pausing on each result, boxing the value and captioning what to check. Use when the user invokes /daniel-video-annotate, or asks to annotate or explain a video.
---

# /daniel-video-annotate

Input: a video file, plus whatever says why each step is taken (a ticket, a merge request, the user's message). Output, beside the input: `<name>-trimmed.mp4` and `<name>-explained.mp4`, and for a before and after pair also `<name>-combined.mp4` (step 7). A video with sped-up stretches is a new file, `<finished>-fast.mp4` (step 8). The input file is never changed.

The explained video plays the recording, and at each pause it holds one frame for the hold time, dims the screen around one boxed value, and shows a short caption in a black strip below or above the recording. The strip makes the video taller, so the recording is never covered.

Aim for an explained video of about 60 s or less. When the flow is longer, keep the rules below: never drop a result pause to hit the number.

`annotate.py` sits next to this file. In the commands below, `A` stands for `python3 "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/daniel-video-annotate/annotate.py"`. It needs only `ffmpeg`, `ffprobe` and the Python standard library. `<work>` is a scratch folder: the session scratchpad when there is one, else `${TMPDIR:-/tmp}/video-annotate/<name>/`.

If the video is on the dev VM, copy it down first with `dvm get <remote path> <local dir>`.

## 0. Choose the reading speed

The hold is how long each caption stays readable on screen. Each pause holds 1.5 s plus the time to read its caption at the reading speed, and at least 2.5 s. Use the speed in words per minute that the user gave, else 350 wpm. Do not ask. When the user gave a fixed hold in seconds, use it for every pause instead.

Done when you have a reading speed or a fixed hold.

## 1. Cut the waits

```
A trim <video> <name>-trimmed.mp4
```

It finds every stretch where the picture stays still for 0.5 s or more, keeps the first 0.3 s of each, and cuts the rest. This removes the waits after the cursor jumps to a target. It prints the number of stretches and the duration before and after. Skip this step when the user wants the waits kept, and use the original as `<trimmed>` below.

Every time in the later steps is a time in `<trimmed>`. Trimming again moves every time, so redo steps 2 to 6 after any new trim.

## 2. Learn the story

```
A sheets <trimmed> <work>/sheets
```

It writes contact sheets of six frames each, one frame per second, with the exact time burned into each frame. Read every sheet. Read the ticket or other source for the reason behind each step.

Done when you can say, in order, what the person does on screen, which value each action sets, and what result proves the point of the recording.

## 3. Choose the pauses

Pause only on a result: the frame that shows the value to check. One context pause at the start is allowed, to say what the video proves. Never pause to announce an action, such as a value picked, a button pressed or a page opened: the video already shows it.

For each pause, find the frame and the box:

```
A frames <trimmed> <work>/frames 23.0 23.2 23.4 23.6
```

It writes one full-size PNG per time, named by its exact time, with a red grid every 100 px and the pixel coordinates labelled along the top and left edges.

- Pick a settled frame. Recordings contain half-rendered frames, such as a panel that is blank for a few frames after a click. Step through at 0.2 s until the control and its surroundings are fully drawn.
- Read the box as `[x, y, width, height]` from the grid labels, in source pixels. The Read tool shrinks large images, so positions measured on the displayed image are wrong; the labels stay right.
- Box the single value that the caption names, with a few pixels of margin. A pause may leave `box` out, and then nothing is dimmed.

Done when every pause has a time whose frame you have looked at, and a box read from that same frame.

## 4. Write the captions

One caption per pause, about 8 words: the value to check. Name the concrete thing, such as the row, the field and the value. A number you measured still goes in a caption, marked as measured, for example `Grid loads in 12 s (measured)`.

Only the context caption says why. Take the "why" from the source. When the source does not give the reason, write what is visible, and list that caption as inferred in the report. Apply the `writing-tics` skill to the captions. Keep each under about 180 characters, because the strip is as tall as the longest caption.

## 5. Render

Write `<work>/spec.json`, a list in time order:

```json
[
  {"at": 12.0, "box": [399, 569, 180, 29], "caption": "Item 1 Size shows L after the reload."},
  {"at": 23.6, "box": [659, 500, 192, 24], "caption": "..."}
]
```

`at` is seconds in `<trimmed>`. Then set `hold` on every pause:

```
A holds <work>/spec.json [--wpm <speed>]
```

It writes the hold of each pause into the spec and prints it beside the word count. With a fixed hold, set `hold` on every pause yourself. A pause without `hold` holds 6 seconds.

```
A annotate <trimmed> <work>/spec.json <name>-explained.mp4 [--position top|bottom] [--clearance <lines>]
```

The caption strip goes where the user asked. With no request, it goes at the bottom.

- `--position bottom` is the default. Video players draw their controls over the bottom edge, so the strip gets empty space under the caption: `--clearance` lines of it, 3 by default, which clears the controls of a small embedded player.
- `--position top` puts the strip above the recording, where no player draws controls. It takes no clearance.

Boxes stay in the coordinates of `<trimmed>` for both positions.

## 6. Check every pause

```
A check <name>-explained.mp4 <work>/spec.json <work>/check
```

It writes one frame from the middle of each pause. Read every one. The box must sit on the control, the caption must be whole and not cut at the right edge, and the frame must be the settled one you chose. Fix the spec and render again until every pause passes.

## 7. Combine a before and after pair

Do this step only for a before and after. Annotate both recordings first, with the same pauses in the same order: `<main>` from the target branch, such as `main`, and `<this>` from this branch.

```
A combine <main>-explained.mp4 <work>/spec-main.json <this>-explained.mp4 <work>/spec-this.json <name>-combined.mp4
```

The combined video plays the main branch video under a green "main and this branch" header: green means both branches show the same. Where the branches differ, it shows both at the same time: the main branch on the left under a red "main branch" header, this branch on the right under a green "this branch" header. Each half shows a crop around the pause's box, with its own caption below it. The pair holds 1.5 s plus both captions at the reading speed, and at least 2.5 s. The header strip makes the video taller, so it never covers the picture or the caption.

A pause differs when its two captions differ, or when the SSIM of its two held pictures, inside the crop, is below 0.95. A measured number counts: `2.6 s (measured)` against `1.3 s (measured)` differs. The command prints each pause with its SSIM and its verdict, then the time range of each side by side. Read the verdicts. To choose the differing pauses yourself, pass `--differ 1 3 5`.

- Pass the same `--position`, `--wrap`, `--clearance` and `--wpm` that you gave `annotate` and `holds`.
- A pause with no box shows the whole screen at half width, and details get lost. Add `"crop": [x, y, width, height]` to its entry in the main spec, in source pixels, to show that area.

Check one frame of each side by side: `A frames <name>-combined.mp4 <work>/combined <time> ...`, with a time inside each printed range. Both halves must show the boxed value, and both captions must be whole.

## 8. Speed up routine input

Do this step last, on the finished video: the explained one, or the combined one for a before and after. It works on any finished MP4, and both halves of a side by side get the same factor. Skip it when the video has no long routine input.

```
A speed <finished>.mp4 <finished>-fast.mp4 24.0-48.0x3 [<start>-<end>x<factor> ...] [--label <x> <y>]
```

Times are seconds in `<finished>`, so read them from its own `sheets` and `frames`. The factor is a whole number, 2 or more. 3x is the usual one for form filling.

- Speed up long routine input, such as filling in a form, where nothing the video proves happens.
- Never speed up the moment that proves a claim, such as a value filling in by itself, a button turning on, or a click and its result. Play it at normal speed, with about 1 s before it.
- A stretch may not overlap a pause. The command refuses one that touches a picture that stays still for 2 s or more. A pause with a shorter hold is not detected: keep the stretch off it yourself.

A label such as `3x` shows for exactly as long as the stretch plays. It sits at the right end of the header, or else of the caption strip, where the picture is empty for the whole stretch. The command prints the old and new times of each stretch, and where the label is.

Check each stretch: `A frames <finished>-fast.mp4 <work>/fast <time> ...`, with a time at its new start, middle and end, and one just before and just after. The label must be in the first three, cover nothing, and be gone in the other two.

## 9. Report

Give the path, the size and the duration of the explained video, then the captions in order, each with the value it boxes. Say which captions are inferred. When the video runs past about 60 s, say what fills the time: the pauses or the kept waits. Say that you checked one frame per pause and did not watch the playback. For a combined video, also give its path, size and duration, and the pauses it shows side by side. List the sped-up stretches: the factor, and the old and new times.

## Limits

- The output has no audio. Tell the user when the input had a voice track.
- The frame rate is the input's average rate, rounded and held between 5 and 30 frames per second.
- `trim` only cuts a picture that is fully still. A spinner, a progress bar, a blinking cursor or a clock keeps the picture moving, so those waits stay. A wait broken by one small change is kept as several 0.3 s pieces.
- `trim` only cuts frames inside a still stretch, and it keeps the first frame of every change. A change smaller than the `--noise` tolerance (default 0.0005), such as one small character, counts as still and can be cut. A higher tolerance, such as 0.003, can cut real actions, such as a focus move between grid cells or a cursor move. Step 2 is the check: every action must appear in the sheets. Lower `--noise` to 0.0002 when one is missing.

## Errors

| What you see | Cause | Fix |
|---|---|---|
| `this ffmpeg build has no drawtext filter` | ffmpeg was built without libfreetype | Install a full build, such as `brew install ffmpeg` |
| `no font file found` | None of the known macOS or Linux font paths exist | Pass `--font /path/to/font.ttf` to `sheets`, `frames` and `annotate` |
| `Unrecognized option 'fps_mode'` | ffmpeg is older than 5.1 | Upgrade ffmpeg |
| `no still stretches found, nothing written` | The picture never stays still for 0.5 s | Use the original as `<trimmed>`, or lower `--min-freeze` |
| The trimmed video still feels slow | Animated waits were kept, such as a spinner or a progress bar | Read the step 2 sheets first. Raise `--noise` only a little, such as to 0.001, and trim again. Keep the new trim only when its step 2 sheets still show every action |
| The explained video runs well past 60 s | Pauses that announce actions, or long captions | Keep only result pauses and cut each caption to the value to check |
| The trimmed video jumps too fast to follow | 0.3 s per still screen is too short for this recording | Raise `--keep` to 1 and `--min-freeze` to 1.5 |
| `pause N at Ts is past the end of the video` | The times came from the original and not from `<trimmed>` | Read the times again from `sheets` and `frames` of `<trimmed>` |
| `pause N box ... is outside the frame`, or the box misses the control in `check` | The box was measured on a shrunken image | Read it from the grid labels of the `frames` PNG |
| The caption is cut at the right edge | The font is wider than the script assumes | Pass `--wrap 80`, or a lower number, to `annotate` |
| The player's controls cover the caption | The space under the caption is shorter than the controls | Raise `--clearance` to 5, or pass `--position top` |
| `pause N would sit at ..., past the end` | `check` was given the trimmed video | Give it the explained video |
| `... ends before its last pause` | `combine` was given a trimmed video, or the spec of the other side | Give each explained video with its own spec |
| A side by side shows the wrong area | The pause has no box, or the two sides used other `--position` or `--clearance` values | Add a `crop` to the main spec, and pass the values you gave `annotate` |
| `stretch ... overlaps a pause` | The stretch touches a held frame, or a wait of 2 s or more | End the stretch before the printed still time, or start it after. Split it in two around a wait |
| `no empty strip for the speed label` | The video has no header or caption strip with a free end | Pass `--label <x> <y>`, the label's top left corner, on an area the viewer does not need |
| Any other `ffmpeg failed` | Unknown | Run `A selftest`. It trims, annotates, combines and speeds up a generated clip, so a pass means ffmpeg works and the input or the spec is at fault |
| `dvm get --help` fails with an scp error | `dvm get` passes every argument to scp | Run `dvm help` |

macOS has no `timeout` command. A one-minute 720p video renders in a few seconds, so run the commands plainly.
