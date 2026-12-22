#!/usr/bin/env python3
import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path
from typing import NamedTuple, Optional

FONT_CANDIDATES = [
    "/System/Library/Fonts/Helvetica.ttc",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
]
BOLD_FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]
HOLD_SECONDS = 6
READ_WPM = 350
LEAD_SECONDS = 1.5
MIN_HOLD_SECONDS = 2.5
KEEP_SECONDS = 0.3
MIN_FREEZE_SECONDS = 0.5
CLEARANCE_LINES = 3
DIM = "color=black@0.45:t=fill"
HIGHLIGHT = "0xFFB300"
MAIN_COLOR = "0xC62828"
BOTH_COLOR = "0x2E7D32"
SAME_SSIM = 0.95
PAUSE_SECONDS = 2
PAUSE_NOISE = 0.0001
FLAT_TOLERANCE = 16
ENCODE = ["-an", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart"]


class Video(NamedTuple):
    width: int
    height: int
    fps: int
    duration: float


class Pause(NamedTuple):
    frame: int
    box: Optional[tuple]
    caption: str
    hold: float


class Strip(NamedTuple):
    font_size: int
    spacing: int
    padding: int
    lines: list
    height: int


class Panel(NamedTuple):
    width: int
    height: int
    bar: int
    strip: Strip
    font: str
    bold: str


class Stretch(NamedTuple):
    first: int
    last: int
    factor: int

    @property
    def frames_out(self):
        return math.ceil((self.last - self.first) / self.factor)


class Side(NamedTuple):
    path: str
    video: Video
    recording_top: int
    recording_height: int
    spec: list
    pauses: list
    spans: list


def fail(message):
    sys.exit(f"annotate.py: {message}")


def run(command, cwd=None):
    result = subprocess.run(command, cwd=cwd, text=True, capture_output=True)
    if result.returncode != 0:
        fail(f"{command[0]} failed:\n{result.stderr.strip()[-3000:]}")
    return result


def require_filters(*names):
    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            fail(f"{tool} is not on PATH")
    available = run(["ffmpeg", "-hide_banner", "-filters"]).stdout
    for name in names:
        if not re.search(rf"\s{name}\s", available):
            fail(f"this ffmpeg build has no {name} filter")


def probe(path):
    if not Path(path).is_file():
        fail(f"{path} is not a file")
    result = run([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height,avg_frame_rate:format=duration",
        "-of", "json", str(path),
    ])
    data = json.loads(result.stdout)
    if not data.get("streams"):
        fail(f"{path} has no video stream")
    stream = data["streams"][0]
    numerator, denominator = (float(part) for part in stream["avg_frame_rate"].split("/"))
    rate = numerator / denominator if denominator else 0
    fps = min(30, max(5, round(rate))) if rate else 15
    return Video(stream["width"], stream["height"], fps, float(data["format"]["duration"]))


def find_font(override, candidates=FONT_CANDIDATES):
    for candidate in [override] if override else candidates:
        if Path(candidate).is_file():
            return candidate.replace(":", "\\:")
    fail("no font file found, pass --font /path/to/font.ttf")


def find_bold_font(override):
    if override or not any(Path(candidate).is_file() for candidate in BOLD_FONT_CANDIDATES):
        return find_font(override)
    return find_font(None, BOLD_FONT_CANDIDATES)


def resolved(path):
    return str(Path(path).expanduser().resolve())


def refuse_overwrite(source, target):
    if resolved(source) == resolved(target):
        fail("the output path is the input path")


def trim(args):
    require_filters("freezedetect")
    refuse_overwrite(args.video, args.out)
    if args.keep >= args.min_freeze:
        fail("--keep must be shorter than --min-freeze")
    video = probe(args.video)
    detect = f"fps={video.fps},freezedetect=n={args.noise}:d={args.min_freeze}"
    log = run(["ffmpeg", "-hide_banner", "-i", args.video, "-vf", detect, "-map", "0:v:0", "-f", "null", "-"]).stderr
    starts = [float(value) for value in re.findall(r"freeze_start: ([\d.]+)", log)]
    ends = [float(value) for value in re.findall(r"freeze_end: ([\d.]+)", log)]
    if not starts:
        print("no still stretches found, nothing written")
        return
    half_frame = 0.5 / video.fps
    cuts = []
    for index, start in enumerate(starts):
        cut_from = start + args.keep - half_frame
        if index < len(ends):
            cuts.append(f"gte(t,{cut_from:.4f})*lt(t,{ends[index] - half_frame:.4f})")
        else:
            cuts.append(f"gte(t,{cut_from:.4f})")
    chain = ",".join([
        f"fps={video.fps}",
        f"select='not({'+'.join(cuts)})'",
        f"setpts=N/({video.fps}*TB)",
        "pad=ceil(iw/2)*2:ceil(ih/2)*2",
    ])
    run(["ffmpeg", "-hide_banner", "-y", "-i", args.video, "-vf", chain, "-r", str(video.fps), *ENCODE, args.out])
    print(f"cut {len(starts)} still stretches: {video.duration:.1f}s -> {probe(args.out).duration:.1f}s")
    print(f"wrote {args.out}")


def sheets(args):
    require_filters("drawtext")
    video = probe(args.video)
    folder = Path(args.dir)
    folder.mkdir(parents=True, exist_ok=True)
    for stale in folder.glob("sheet-*.png"):
        stale.unlink()
    chain = ",".join([
        f"drawtext=fontfile={find_font(args.font)}:text='%{{pts\\:hms}}':x=10:y=10"
        f":fontsize={max(20, video.width // 28)}:fontcolor=yellow:box=1:boxcolor=black",
        f"select='isnan(prev_selected_t)+gte(t-prev_selected_t,{args.every - 0.001})'",
        "scale=960:-2",
        "tile=2x3",
    ])
    run(["ffmpeg", "-hide_banner", "-y", "-i", args.video, "-vf", chain, "-fps_mode", "vfr",
         str(folder / "sheet-%02d.png")])
    for sheet in sorted(folder.glob("sheet-*.png")):
        print(sheet)


def frames(args):
    require_filters("drawtext")
    video = probe(args.video)
    for seconds in args.times:
        if not 0 <= seconds < video.duration:
            fail(f"{seconds}s is outside the video ({video.duration:.2f}s)")
    indexes = sorted({round(seconds * video.fps) for seconds in args.times})
    folder = Path(args.dir)
    folder.mkdir(parents=True, exist_ok=True)
    font = find_font(args.font)
    label = f"fontfile={font}:fontsize={max(12, video.width // 100)}:fontcolor=red:box=1:boxcolor=white@0.8"
    chain = [
        f"fps={video.fps}",
        "select='" + "+".join(f"eq(n,{index})" for index in indexes) + "'",
        "drawgrid=w=100:h=100:t=1:c=red@0.4",
    ]
    chain += [f"drawtext={label}:text='{x}':x={x + 3}:y=2" for x in range(100, video.width, 100)]
    chain += [f"drawtext={label}:text='{y}':x=2:y={y + 3}" for y in range(100, video.height, 100)]
    for stale in folder.glob("unnamed-*.png"):
        stale.unlink()
    run(["ffmpeg", "-hide_banner", "-y", "-i", args.video, "-vf", ",".join(chain), "-fps_mode", "vfr",
         str(folder / "unnamed-%03d.png")])
    unnamed = sorted(folder.glob("unnamed-*.png"))
    if len(unnamed) != len(indexes):
        fail(f"asked for {len(indexes)} frames, ffmpeg wrote {len(unnamed)}")
    for index, path in zip(indexes, unnamed):
        named = folder / f"frame-{index / video.fps:07.3f}.png"
        path.replace(named)
        print(named)


def read_spec(path):
    try:
        spec = json.loads(Path(path).read_text())
    except (OSError, json.JSONDecodeError) as error:
        fail(f"cannot read {path}: {error}")
    if not isinstance(spec, list) or not spec:
        fail("the spec must be a non-empty JSON list of pauses")
    return spec


def hold_for(caption, wpm, lead, shortest):
    return round(max(shortest, lead + len(caption.split()) * 60 / wpm), 1)


def holds(args):
    spec = read_spec(args.spec)
    for entry in spec:
        caption = str(entry.get("caption", ""))
        entry["hold"] = hold_for(caption, args.wpm, args.lead, args.min)
        print(f"{entry['hold']:5.1f}s  {len(caption.split()):3d} words  {caption}")
    Path(args.spec).write_text(json.dumps(spec, indent=2) + "\n")


def load_pauses(path, video):
    pauses = []
    previous = -1
    last_frame = int(video.duration * video.fps) - 1
    for number, entry in enumerate(read_spec(path), 1):
        caption = str(entry.get("caption", "")).strip()
        if not caption:
            fail(f"pause {number} has no caption")
        if "at" not in entry:
            fail(f"pause {number} has no 'at' time")
        frame = round(float(entry["at"]) * video.fps)
        if frame <= previous:
            fail(f"pause {number} must come after the pause before it")
        if frame > last_frame:
            fail(f"pause {number} at {entry['at']}s is past the end of the video ({video.duration:.2f}s)")
        box = entry.get("box")
        if box is not None:
            if len(box) != 4:
                fail(f"pause {number} box must be [x, y, width, height]")
            x, y, w, h = (int(value) for value in box)
            if w <= 0 or h <= 0 or x < 0 or y < 0 or x + w > video.width or y + h > video.height:
                fail(f"pause {number} box {box} is outside the {video.width}x{video.height} frame")
            box = (x, y, w, h)
        pauses.append(Pause(frame, box, caption, float(entry.get("hold", HOLD_SECONDS))))
        previous = frame
    return pauses


def balanced_wrap(caption, limit):
    lines = textwrap.wrap(caption, limit)
    for width in range(math.ceil(len(caption) / len(lines)), limit + 1):
        candidate = textwrap.wrap(caption, width)
        if len(candidate) == len(lines):
            return candidate
    return lines


def font_size_for(width):
    return max(16, round(width / 53))


def caption_strip(captions, width, font_size, wrap, clearance):
    spacing, padding = font_size // 3, font_size * 5 // 6
    limit = wrap or int((width - 2 * font_size) / (font_size * 0.55))
    lines = [balanced_wrap(caption, limit) for caption in captions]
    rows = max(len(wrapped) for wrapped in lines)
    height = rows * font_size + (rows - 1) * spacing + 2 * padding + round(clearance * (font_size + spacing))
    return Strip(font_size, spacing, padding, lines, height + height % 2)


def hold_frames(hold, fps):
    return (round(hold * 1_000_000) * fps + 500_000) // 1_000_000


def highlight_filters(box, video, recording_top):
    if box is None:
        return []
    x, y, w, h = box
    around = [
        (0, 0, video.width, y),
        (0, y + h, video.width, video.height - y - h),
        (0, y, x, h),
        (x + w, y, video.width - x - w, h),
    ]
    thickness = max(3, video.width // 320)
    left, top = max(0, x - thickness), max(0, y - thickness)
    right, bottom = min(video.width, x + w + thickness), min(video.height, y + h + thickness)
    filters = [
        f"drawbox=x={dx}:y={dy + recording_top}:w={dw}:h={dh}:{DIM}"
        for dx, dy, dw, dh in around
        if dw > 0 and dh > 0
    ]
    filters.append(
        f"drawbox=x={left}:y={top + recording_top}:w={right - left}:h={bottom - top}"
        f":color={HIGHLIGHT}:t={thickness}"
    )
    return filters


def annotate(args):
    require_filters("drawtext")
    refuse_overwrite(args.video, args.out)
    video = probe(args.video)
    pauses = load_pauses(args.spec, video)
    font = find_font(args.font)
    strip = caption_strip([pause.caption for pause in pauses], video.width, font_size_for(video.width),
                          args.wrap, args.clearance if args.position == "bottom" else 0)
    font_size, spacing, wrapped = strip.font_size, strip.spacing, strip.lines
    recording_top = strip.height if args.position == "top" else 0
    caption_top = strip.padding if args.position == "top" else video.height + strip.padding
    width = video.width + video.width % 2
    height = video.height + strip.height
    height += height % 2

    with tempfile.TemporaryDirectory() as work:
        segments = []
        previous = 0
        for index, pause in enumerate(pauses):
            Path(work, f"caption-{index}.txt").write_text("\n".join(wrapped[index]))
            if pause.frame > previous:
                segments.append(f"trim=start_frame={previous}:end_frame={pause.frame},setpts=PTS-STARTPTS")
            segments.append(",".join([
                f"trim=start_frame={pause.frame}:end_frame={pause.frame + 1}",
                "setpts=PTS-STARTPTS",
                f"tpad=stop_mode=clone:stop={hold_frames(pause.hold, video.fps)}",
                *highlight_filters(pause.box, video, recording_top),
                f"drawtext=fontfile={font}:textfile=caption-{index}.txt:expansion=none:fontsize={font_size}"
                f":fontcolor=white:x={font_size}:y={caption_top}:line_spacing={spacing}",
            ]))
            previous = pause.frame
        segments.append(f"trim=start_frame={previous},setpts=PTS-STARTPTS")

        count = len(segments)
        graph = [
            f"[0:v]fps={video.fps},pad={width}:{height}:0:{recording_top}:black,split={count}"
            + "".join(f"[s{index}]" for index in range(count))
        ]
        graph += [f"[s{index}]{segment}[c{index}]" for index, segment in enumerate(segments)]
        graph.append("".join(f"[c{index}]" for index in range(count)) + f"concat=n={count}:v=1:a=0[out]")
        run(["ffmpeg", "-hide_banner", "-y", "-i", resolved(args.video), "-filter_complex", ";".join(graph),
             "-map", "[out]", "-r", str(video.fps), *ENCODE, resolved(args.out)], cwd=work)

    result = probe(args.out)
    print(f"wrote {args.out}: {result.width}x{result.height}, {result.duration:.1f}s, {len(pauses)} pauses")


def check(args):
    video = probe(args.video)
    folder = Path(args.dir)
    folder.mkdir(parents=True, exist_ok=True)
    added = 0.0
    for number, entry in enumerate(read_spec(args.spec), 1):
        hold = float(entry.get("hold", HOLD_SECONDS))
        middle = round(float(entry["at"]) * video.fps) / video.fps + added + hold / 2
        if middle >= video.duration:
            fail(f"pause {number} would sit at {middle:.1f}s, past the end; is this the annotated video?")
        shot = folder / f"pause-{number:02d}.png"
        run(["ffmpeg", "-hide_banner", "-y", "-ss", f"{middle:.3f}", "-i", args.video, "-frames:v", "1", str(shot)])
        print(shot)
        added += hold + 1 / video.fps


def hold_spans(pauses, fps):
    spans, added = [], 0
    for pause in pauses:
        first = pause.frame + added
        frames = hold_frames(pause.hold, fps)
        spans.append((first, first + frames))
        added += frames + 1
    return spans


def load_side(path, spec_path, args):
    video = probe(path)
    spec = read_spec(spec_path)
    strip = caption_strip([str(entry.get("caption", "")).strip() for entry in spec], video.width,
                          font_size_for(video.width), args.wrap, args.clearance if args.position == "bottom" else 0)
    recording = Video(video.width, video.height - strip.height, video.fps, video.duration)
    pauses = load_pauses(spec_path, recording)
    spans = hold_spans(pauses, video.fps)
    if spans[-1][1] >= round(video.duration * video.fps):
        fail(f"{path} ends before its last pause; is it the explained video of {spec_path}?")
    recording_top = strip.height if args.position == "top" else 0
    return Side(path, video, recording_top, recording.height, spec, pauses, spans)


def focus_area(entry, pause, side):
    area = entry.get("crop") or pause.box
    if area is None:
        return 0, 0, side.video.width, side.recording_height
    if len(area) != 4:
        fail(f"crop {area} must be [x, y, width, height]")
    return tuple(int(value) for value in area)


def crop_area(focus, width, height, panel_width, panel_height):
    x, y, w, h = focus
    margin = width // 32
    crop_width = min(width, max(panel_width // 2, w + 2 * margin))
    zoom = min(2, panel_width / crop_width)
    crop_height = min(height, max(int(panel_height / zoom), h + 2 * margin))
    left = min(max(0, int(x + w / 2 - crop_width / 2)), width - crop_width)
    top = min(max(0, int(y + h / 2 - crop_height / 2)), height - crop_height)
    return left, top, crop_width - crop_width % 2, crop_height - crop_height % 2


def held_frames(side, frames, folder, name):
    select = "+".join(f"eq(n,{frame})" for frame in frames)
    run(["ffmpeg", "-nostdin", "-hide_banner", "-y", "-i", side.path, "-vf",
         f"select='{select}',crop={side.video.width}:{side.recording_height}:0:{side.recording_top}",
         "-fps_mode", "vfr", str(folder / f"{name}-%03d.png")])
    written = sorted(folder.glob(f"{name}-*.png"))
    if len(written) != len(frames):
        fail(f"asked for {len(frames)} frames of {side.path}, ffmpeg wrote {len(written)}")
    return written


def similarity(first, second, crop):
    left, top, width, height = crop
    cut = f"crop={width}:{height}:{left}:{top}"
    log = run(["ffmpeg", "-nostdin", "-hide_banner", "-i", str(first), "-i", str(second),
               "-lavfi", f"[0]{cut}[a];[1]{cut}[b];[a][b]ssim", "-f", "null", "-"]).stderr
    match = re.search(r"All:([\d.]+)", log)
    if not match:
        fail("ffmpeg printed no SSIM")
    return float(match.group(1))


def header_filters(panel, color, title):
    return [
        f"pad=iw:ih+{panel.bar}:0:{panel.bar}:color={color}",
        f"drawtext=fontfile={panel.bold}:text='{title}':fontsize={panel.strip.font_size * 5 // 4}"
        f":fontcolor=white:x=(w-text_w)/2:y=({panel.bar}-text_h)/2",
    ]


def column_filters(side, frame, crop, panel, title, color, caption):
    left, top, width, height = crop
    strip = panel.strip
    return ",".join([
        f"trim=start_frame={frame}:end_frame={frame + 1}",
        "setpts=PTS-STARTPTS",
        "format=rgb24",
        f"crop={width}:{height}:{left}:{top + side.recording_top}",
        f"scale={panel.width}:{panel.height}:force_original_aspect_ratio=decrease",
        f"pad={panel.width}:{panel.height}:(ow-iw)/2:(oh-ih)/2:black",
        *header_filters(panel, color, title),
        f"pad=iw:ih+{strip.height}:0:0:black",
        f"drawtext=fontfile={panel.font}:textfile={caption}:expansion=none:fontsize={strip.font_size}"
        f":fontcolor=white:x={strip.font_size}:y={panel.bar + panel.height + strip.padding}"
        f":line_spacing={strip.spacing}",
    ])


def differing_pauses(main, this, middles, crops, chosen):
    differing = []
    with tempfile.TemporaryDirectory() as work:
        main_frames, this_frames = (held_frames(side, frames, Path(work), name)
                                    for side, frames, name in zip((main, this), middles, ("main", "this")))
        for index, (main_pause, this_pause) in enumerate(zip(main.pauses, this.pauses)):
            score = similarity(main_frames[index], this_frames[index], crops[index])
            changed = main_pause.caption != this_pause.caption
            different = index + 1 in chosen if chosen else changed or score < SAME_SSIM
            if different:
                differing.append(index)
            print(f"pause {index + 1:2d}  ssim {score:.3f}  caption {'differs' if changed else 'same   '}"
                  f"  -> {'side by side' if different else 'main and this branch'}")
    return differing


def combine_graph(main, this, pieces, middles, crops, panel):
    pairs = sum(1 for kind, _, _ in pieces if kind == "pair")
    graph = [f"[0:v]split={len(pieces)}" + "".join(f"[m{k}]" for k in range(len(pieces)))]
    if pairs:
        graph.append(f"[1:v]split={pairs}" + "".join(f"[t{k}]" for k in range(pairs)))
    both = ",".join(header_filters(panel, BOTH_COLOR, "main and this branch"))
    pair = 0
    for k, (kind, first, last) in enumerate(pieces):
        if kind == "both":
            end = f":end_frame={last}" if last is not None else ""
            graph.append(f"[m{k}]trim=start_frame={first}{end},setpts=PTS-STARTPTS,{both},format=yuv420p,setsar=1[c{k}]")
            continue
        index, held = first, last
        left = column_filters(main, middles[0][index], crops[index], panel, "main branch", MAIN_COLOR,
                              f"caption-{index}-main.txt")
        right = column_filters(this, middles[1][index], crops[index], panel, "this branch", BOTH_COLOR,
                               f"caption-{index}-this.txt")
        graph += [
            f"[m{k}]{left}[l{k}]",
            f"[t{pair}]{right}[r{k}]",
            f"[l{k}][r{k}]hstack=inputs=2,tpad=stop_mode=clone:stop={held - 1},format=yuv420p,setsar=1[c{k}]",
        ]
        pair += 1
    graph.append("".join(f"[c{k}]" for k in range(len(pieces))) + f"concat=n={len(pieces)}:v=1:a=0[out]")
    return ";".join(graph)


def combine(args):
    require_filters("drawtext", "ssim")
    for path in (args.main, args.this):
        refuse_overwrite(path, args.out)
    main, this = load_side(args.main, args.main_spec, args), load_side(args.this, args.this_spec, args)
    count = len(main.pauses)
    if len(this.pauses) != count:
        fail(f"the main spec has {count} pauses and this spec has {len(this.pauses)}; they must match")
    if (main.video.width, main.recording_height, main.video.fps) != (this.video.width, this.recording_height, this.video.fps):
        fail("the two videos must come from recordings of the same size and frame rate")
    if args.differ and not all(1 <= number <= count for number in args.differ):
        fail(f"--differ takes pause numbers from 1 to {count}")

    fps, font_size = main.video.fps, font_size_for(main.video.width)
    bar = font_size * 7 // 3
    panel_width = main.video.width // 2
    strip = caption_strip([pause.caption for pause in main.pauses + this.pauses], panel_width, font_size,
                          None, args.clearance)
    panel = Panel(panel_width, main.video.height - strip.height, bar + bar % 2, strip,
                  find_font(args.font), find_bold_font(args.font))
    if panel.height < 100:
        fail("the captions are too long to fit under a half-width picture; shorten them")
    crops = [crop_area(focus_area(entry, pause, main), main.video.width, main.recording_height, panel.width, panel.height)
             for entry, pause in zip(main.spec, main.pauses)]
    middles = [[(first + last) // 2 for first, last in side.spans] for side in (main, this)]
    differing = differing_pauses(main, this, middles, crops, args.differ)

    pieces, start, frames_out = [], 0, 0
    with tempfile.TemporaryDirectory() as work:
        for index in differing:
            first, last = main.spans[index]
            if first > start:
                pieces.append(("both", start, first))
                frames_out += first - start
            Path(work, f"caption-{index}-main.txt").write_text("\n".join(strip.lines[index]))
            Path(work, f"caption-{index}-this.txt").write_text("\n".join(strip.lines[count + index]))
            hold = hold_for(f"{main.pauses[index].caption} {this.pauses[index].caption}", args.wpm, args.lead, args.min)
            held = hold_frames(hold, fps)
            pieces.append(("pair", index, held))
            left, top, width, height = crops[index]
            print(f"pause {index + 1:2d}  side by side from {frames_out / fps:.1f}s to {(frames_out + held) / fps:.1f}s,"
                  f" hold {hold}s, crop {width}x{height} at {left},{top}")
            frames_out += held
            start = last + 1
        pieces.append(("both", start, None))
        run(["ffmpeg", "-nostdin", "-hide_banner", "-y", "-i", resolved(args.main), "-i", resolved(args.this),
             "-filter_complex", combine_graph(main, this, pieces, middles, crops, panel),
             "-map", "[out]", "-r", str(fps), *ENCODE, resolved(args.out)], cwd=work)

    result = probe(args.out)
    print(f"wrote {args.out}: {result.width}x{result.height}, {result.duration:.1f}s, {len(differing)} side by side")


def parse_stretches(texts, video):
    total = round(video.duration * video.fps)
    stretches = []
    for text in texts:
        match = re.fullmatch(r"(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)x(\d+)", text)
        if not match:
            fail(f"stretch {text} must look like 12.0-30.5x3: start, end and a whole factor")
        first, last = (round(float(match.group(k)) * video.fps) for k in (1, 2))
        factor = int(match.group(3))
        if factor < 2:
            fail(f"stretch {text} needs a factor of 2 or more")
        if first >= last:
            fail(f"stretch {text} must end after it starts")
        if last > total:
            fail(f"stretch {text} is outside the video ({video.duration:.2f}s)")
        stretches.append(Stretch(first, last, factor))
    stretches.sort()
    for before, after in zip(stretches, stretches[1:]):
        if after.first < before.last:
            fail(f"two stretches overlap at {after.first / video.fps:.2f}s")
    return stretches


def refuse_pauses(path, video, stretches):
    detect = f"fps={video.fps},freezedetect=n={PAUSE_NOISE}:d={PAUSE_SECONDS}"
    log = run(["ffmpeg", "-nostdin", "-hide_banner", "-i", path, "-vf", detect, "-map", "0:v:0", "-f", "null", "-"]).stderr
    starts = [float(value) for value in re.findall(r"freeze_start: ([\d.]+)", log)]
    ends = [float(value) for value in re.findall(r"freeze_end: ([\d.]+)", log)]
    ends += [video.duration] * (len(starts) - len(ends))
    for start, end in zip(starts, ends):
        for stretch in stretches:
            if stretch.first < round(end * video.fps) and round(start * video.fps) < stretch.last:
                fail(f"stretch {stretch.first / video.fps:.2f}-{stretch.last / video.fps:.2f} overlaps a pause:"
                     f" the picture is still from {start:.2f}s to {end:.2f}s")


def flat_rows(rows):
    low, high = 255, 0
    for count, row in enumerate(rows):
        low, high = min(low, min(row)), max(high, max(row))
        if high - low > FLAT_TOLERANCE:
            return count
    return len(rows)


def inside(stretches):
    return "+".join(f"between(n,{stretch.first},{stretch.last - 1})" for stretch in stretches)


def label_place(path, video, stretches, width, height):
    margin = font_size_for(video.width)
    for x in (video.width - width - margin, margin):
        command = ["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-vf",
                   f"fps={video.fps},select='{inside(stretches)}',format=gray,crop={width}:{video.height}:{x}:0",
                   "-map", "0:v:0", "-fps_mode", "vfr", "-f", "rawvideo", "-"]
        result = subprocess.run(command, capture_output=True)
        if result.returncode != 0:
            fail(f"ffmpeg failed:\n{result.stderr.decode()[-3000:]}")
        top = bottom = video.height
        for start in range(0, len(result.stdout), width * video.height):
            rows = [result.stdout[start + y * width:start + (y + 1) * width] for y in range(video.height)]
            top, bottom = min(top, flat_rows(rows)), min(bottom, flat_rows(rows[::-1]))
        for offset, room in ((0, top), (video.height - bottom, bottom)):
            if room >= height:
                return x, offset + min(margin // 2, (room - height) // 2)
    fail("no empty strip for the speed label at the top or bottom of the video; pass --label <x> <y>")


def speed(args):
    require_filters("drawtext", "freezedetect")
    refuse_overwrite(args.video, args.out)
    video = probe(args.video)
    stretches = parse_stretches(args.stretches, video)
    refuse_pauses(args.video, video, stretches)
    font_size = font_size_for(video.width) * 3 // 2
    height = font_size * 4 // 3
    width = font_size * (1 + max(len(str(stretch.factor)) for stretch in stretches))
    x, y = args.label or label_place(args.video, video, stretches, width, height)
    if not (0 <= x <= video.width - width and 0 <= y <= video.height - height):
        fail(f"the {width}x{height} label at {x},{y} is outside the {video.width}x{video.height} frame")

    font = find_bold_font(args.font)
    chain = [f"fps={video.fps}", f"drawbox=x={x}:y={y}:w={width}:h={height}:color={HIGHLIGHT}:t=fill:enable='{inside(stretches)}'"]
    chain += [
        f"drawtext=fontfile={font}:text='{stretch.factor}x':fontsize={font_size}:fontcolor=black"
        f":x={x}+({width}-text_w)/2:y={y}+({height}-text_h)/2:enable='{inside([stretch])}'"
        for stretch in stretches
    ]
    kept = "+".join(f"between(n,{stretch.first},{stretch.last - 1})*not(mod(n-{stretch.first},{stretch.factor}))"
                    for stretch in stretches)
    chain += [f"select='not({inside(stretches)})+{kept}'", f"setpts=N/({video.fps}*TB)"]
    run(["ffmpeg", "-nostdin", "-hide_banner", "-y", "-i", args.video, "-vf", ",".join(chain), "-map", "0:v:0",
         "-r", str(video.fps), *ENCODE, args.out])

    saved = 0
    for stretch in stretches:
        start = stretch.first - saved
        print(f"{stretch.factor}x  {stretch.first / video.fps:.2f}s-{stretch.last / video.fps:.2f}s"
              f" -> {start / video.fps:.2f}s-{(start + stretch.frames_out) / video.fps:.2f}s")
        saved += stretch.last - stretch.first - stretch.frames_out
    result = probe(args.out)
    expected = video.duration - saved / video.fps
    if abs(result.duration - expected) > 1.5 / video.fps:
        fail(f"{args.out} lasts {result.duration:.2f}s, expected {expected:.2f}s")
    print(f"label {width}x{height} at {x},{y}")
    print(f"wrote {args.out}: {result.width}x{result.height}, {video.duration:.2f}s -> {result.duration:.2f}s")


def refuses(handler, args):
    try:
        handler(args)
    except SystemExit:
        return True
    return False


def selftest(args):
    require_filters("freezedetect", "drawtext")
    with tempfile.TemporaryDirectory() as work:
        source, trimmed, explained = (str(Path(work, name)) for name in ("source.mp4", "trimmed.mp4", "explained.mp4"))
        run(["ffmpeg", "-hide_banner", "-y",
             "-f", "lavfi", "-i", "color=c=navy:s=640x360:r=15:d=4",
             "-f", "lavfi", "-i", "testsrc=s=640x360:r=15:d=2",
             "-filter_complex", "[0][1]concat=n=2:v=1:a=0", *ENCODE, source])
        trim(argparse.Namespace(video=source, out=trimmed, keep=1.0, min_freeze=1.5, noise=0.003))
        Path(work, "spec.json").write_text(json.dumps([
            {"at": 0.5, "box": [100, 100, 200, 60], "caption": "The self test pauses here, 100% sure that it's fine: yes.", "hold": 2},
        ]))
        before, cut = probe(source), probe(trimmed)
        assert 2.5 < cut.duration < 3.5, f"trim left {cut.duration}s of a 6s clip with 4s still"
        heights = {}
        for position in ("top", "bottom"):
            annotate(argparse.Namespace(video=trimmed, spec=str(Path(work, "spec.json")), out=explained,
                                        font=args.font, wrap=None, position=position, clearance=CLEARANCE_LINES))
            after = probe(explained)
            heights[position] = after.height
            assert abs(after.duration - cut.duration - 2) < 0.3, "annotate did not add the 2s pause"
        assert before.height < heights["top"] < heights["bottom"], f"caption strip heights are wrong: {heights}"
        this, combined = str(Path(work, "this.mp4")), str(Path(work, "combined.mp4"))
        this_caption = "On this branch the self test pauses here too."
        Path(work, "this.json").write_text(json.dumps([
            {"at": 0.5, "box": [100, 100, 200, 60], "caption": this_caption, "hold": 2},
        ]))
        annotate(argparse.Namespace(video=trimmed, spec=str(Path(work, "this.json")), out=this,
                                    font=args.font, wrap=None, position="bottom", clearance=CLEARANCE_LINES))
        combine(argparse.Namespace(main=explained, main_spec=str(Path(work, "spec.json")), this=this,
                                   this_spec=str(Path(work, "this.json")), out=combined, differ=None,
                                   wpm=READ_WPM, lead=LEAD_SECONDS, min=MIN_HOLD_SECONDS, position="bottom",
                                   wrap=None, clearance=CLEARANCE_LINES, font=args.font))
        joined = probe(combined)
        side_by_side = hold_for(f"{json.loads(Path(work, 'spec.json').read_text())[0]['caption']} {this_caption}",
                                READ_WPM, LEAD_SECONDS, MIN_HOLD_SECONDS)
        expected = after.duration - (hold_frames(2, after.fps) + 1) / after.fps + side_by_side
        assert joined.height > after.height, "combine added no header"
        assert abs(joined.duration - expected) < 0.2, f"combine made {joined.duration}s, expected {expected:.1f}s"
        fast = str(Path(work, "fast.mp4"))
        for source, length in ((this, after.duration), (combined, joined.duration)):
            first, last = length - 1.6, length - 0.4
            options = {"video": source, "out": fast, "label": None, "font": args.font}
            speed(argparse.Namespace(stretches=[f"{first:.2f}-{last:.2f}x3"], **options))
            sped = probe(fast)
            assert (sped.width, sped.height, sped.fps) == probe(source)[:3], "speed changed the format"
            assert abs(length - sped.duration - 0.8) < 0.15, f"speed made {sped.duration}s of {length}s"
            for bad in (f"1.0-{last:.2f}x3", f"{first:.2f}-{length + 1:.2f}x3", f"{first:.2f}-{last:.2f}x1"):
                assert refuses(speed, argparse.Namespace(stretches=[bad], **options)), f"speed took {bad}"
    print("selftest passed")


def main():
    parser = argparse.ArgumentParser(description="Trim, inspect and annotate a screen recording with ffmpeg.")
    commands = parser.add_subparsers(dest="command", required=True)

    command = commands.add_parser("trim", help="cut each still stretch down to its first --keep seconds")
    command.add_argument("video")
    command.add_argument("out")
    command.add_argument("--keep", type=float, default=KEEP_SECONDS)
    command.add_argument("--min-freeze", type=float, default=MIN_FREEZE_SECONDS)
    command.add_argument("--noise", type=float, default=0.0005)
    command.set_defaults(handler=trim)

    command = commands.add_parser("sheets", help="write timestamped contact sheets, six frames each")
    command.add_argument("video")
    command.add_argument("dir")
    command.add_argument("--every", type=float, default=1.0)
    command.add_argument("--font")
    command.set_defaults(handler=sheets)

    command = commands.add_parser("frames", help="write full-size frames with a labelled 100px grid")
    command.add_argument("video")
    command.add_argument("dir")
    command.add_argument("times", type=float, nargs="+")
    command.add_argument("--font")
    command.set_defaults(handler=frames)

    command = commands.add_parser("annotate", help="pause, highlight and caption at each pause of the spec")
    command.add_argument("video")
    command.add_argument("spec")
    command.add_argument("out")
    command.add_argument("--font")
    command.add_argument("--wrap", type=int)
    command.add_argument("--position", choices=["top", "bottom"], default="bottom")
    command.add_argument("--clearance", type=float, default=CLEARANCE_LINES)
    command.set_defaults(handler=annotate)

    command = commands.add_parser("holds", help="set each pause's hold from its word count and a reading speed")
    command.add_argument("spec")
    command.add_argument("--wpm", type=float, default=READ_WPM)
    command.add_argument("--lead", type=float, default=LEAD_SECONDS)
    command.add_argument("--min", type=float, default=MIN_HOLD_SECONDS)
    command.set_defaults(handler=holds)

    command = commands.add_parser("check", help="write one frame from the middle of each pause of an annotated video")
    command.add_argument("video")
    command.add_argument("spec")
    command.add_argument("dir")
    command.set_defaults(handler=check)

    command = commands.add_parser("combine", help="join the main branch and this branch explained videos, side by side where they differ")
    command.add_argument("main")
    command.add_argument("main_spec")
    command.add_argument("this")
    command.add_argument("this_spec")
    command.add_argument("out")
    command.add_argument("--differ", type=int, nargs="+")
    command.add_argument("--wpm", type=float, default=READ_WPM)
    command.add_argument("--lead", type=float, default=LEAD_SECONDS)
    command.add_argument("--min", type=float, default=MIN_HOLD_SECONDS)
    command.add_argument("--position", choices=["top", "bottom"], default="bottom")
    command.add_argument("--wrap", type=int)
    command.add_argument("--clearance", type=float, default=CLEARANCE_LINES)
    command.add_argument("--font")
    command.set_defaults(handler=combine)

    command = commands.add_parser("speed", help="play stretches of a finished video faster, under a label such as 3x")
    command.add_argument("video")
    command.add_argument("out")
    command.add_argument("stretches", nargs="+", metavar="START-ENDxFACTOR")
    command.add_argument("--label", type=int, nargs=2, metavar=("X", "Y"))
    command.add_argument("--font")
    command.set_defaults(handler=speed)

    command = commands.add_parser("selftest", help="trim, annotate, combine and speed up a generated clip to prove ffmpeg works here")
    command.add_argument("--font")
    command.set_defaults(handler=selftest)

    args = parser.parse_args()
    args.handler(args)


if __name__ == "__main__":
    main()
