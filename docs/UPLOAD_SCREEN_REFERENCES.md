# Upload screen references (researched 2026-12-16, owner order)

Owner order: dedicated upload screen first (audio, video, image), then dashboard.
Real templates first, unique project-related animations. DESIGN.md still binding:
light warm paper, no boxes/cards, no highlight chips, hairlines + whitespace,
one restrained accent, colour mainly in the brain. Take behaviour from
references, never their dark/candy palettes.

## References found

1. Design Lounge — File upload manager
   https://www.designlounge.live/p/file-upload-manager
   Take: tall dropzone that inverts on drag-over, heading switches to
   "Release to add N files", queue rows with mono machine-log meta
   (percent, speed, time left), hairline rules, reduced-motion handling.
   Reject: dark graphite palette, lime accent.

2. GSAP Vault — Drag and Drop File Upload
   https://gsapvault.com/ui-elements/file-upload-dropzone
   Take: dashed hairline becomes accent on dragenter, icon lifts and settles
   with elastic ease, file rows land on a stagger, progress bar catches its
   row, percentage counts on tabular numerals, done state draws a check with
   strokeDashoffset, dragenter/leave counted not toggled (no flicker).
   Implement in CSS/React only; do not add GSAP for this.

3. UI Bible — File Upload anatomy
   https://ui.skylanex.com/file-upload
   Take: full zone sizing when upload is the entire task, constraints line
   always visible (types + max size), zone is a label around a real file
   input (keyboard + picker work), validate type again after drop,
   per-file row with 2px progress, retry/remove actions.

4. Uiverse drop zones (MIT)
   https://UIVERSE.IO/alsaad1060/polite-otter-85
   https://UIVERSE.IO/themrsami/hard-insect-54
   Take: simple dashed zone + browse button pattern only. Reject card/chip
   styling.

5. NeuroDesign (Devpost) — same TRIBE v2 concept, competitor awareness
   https://devpost.com/software/neurodesign
   Image upload via converting image to a 1-second silent video for TRIBE;
   synapse pulses on hero brain; staged loading feedback; precomputed
   showcase so judges never wait. Our differentiator stays: real video
   timeline, shot structure, timestamped editing experiments, report.
   Their copy claims emotion/attention/memory winners — CUTWISE honesty
   rules forbid that framing; do not copy it.

6. scifi-ui — synapse spike + step rail
   https://amyleesterling.github.io/scifi-ui/
   Take: a pulse travelling a rail/path as staged-progress language.
   Reject: dark HUD styling.

## CUTWISE upload screen plan

Flow: `/` is the dedicated upload screen. After upload + processing stages,
land in the workspace dashboard (`/jobs/[id]`). Precomputed sample and
recent jobs stay reachable from the upload screen as plain hairline rows,
not cards.

Three stimulus lanes, one dropzone: Video / Audio / Image (TRIBE v2 is
trimodal). Honest processing labels:
- Video: full existing pipeline (rea-video shots, neural import path).
- Image: converted server-side with ffmpeg to a short silent video stimulus
  so the same pipeline applies; label it as a converted still stimulus.
- Audio: accepted with waveform preview; neural step labelled unavailable
  for audio-only until paired with video. Never fake a result.

Unique project animations (CSS/SVG/canvas, reduced-motion safe):
- Cortical trace: a thin signal line (fMRI/EEG-style) running through the
  dropzone; amplitude rises while dragging over, a pulse travels it on drop.
- Synapse dots: small dots travel hairline paths toward the dropzone centre
  on drag-over; settle on drop.
- Filmstrip ticker: subtle shot-frame strip along one edge (editing identity),
  pauses on hover/reduced motion.
- File rows stagger in; progress is a hairline that catches its row;
  done draws a check (strokeDashoffset).
- Processing rail: Upload -> Shots -> Neural -> Experiments with a pulse
  travelling the rail; stage names in plain text, no chips.
- Waveform bars animate for audio preview; video shows first-frame thumb.

Verify: build, lint, tests, check:copy, e2e 7/7, screenshots 1280 + 390
(upload screen idle, drag-over state if capturable, workspace unchanged).
