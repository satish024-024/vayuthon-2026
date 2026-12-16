# CUTWISE design redesign plan (16 Dec 2026)
Author: Luffy (Sonnet connection down 3x; Sonnet reviews when back). Skills: anti-ai-slop-design, frontend-design, design-from-reference, verify-ui, humanizer.

## Slop audit (current)
- Workspace: three equal boxed panels, no hero; brain (the product) same weight as metadata column. Stat rows everywhere. 13px uniform type. Dead motion: timestep jumps 1s steps, no transitions. Timeline below fold at 900px height.
- Home/upload: generic dropzone card + job list table feel.
- Progress: checklist of stages, static.
- Shots/experiments/report: table/card grids, uniform weight.

## Direction
- Hero hierarchy: workspace = brain centre-stage large, video left supporting, moment right quiet. Timeline pinned bottom always visible (sticky), compact.
- Type scale: display 28/600, title 16/600, body 14, caption 12 muted, mono 12 tabular for data. More whitespace, fewer borders: hairlines + surface shifts, radius 6, no boxed-everything.
- Color: keep spec charcoal/amber; brain colormap refined diverging (cool slate-blue negative, warm amber positive, neutral mid), legend minimal.
- Patterns: Linear/Raycast density+polish, 21st.dev component patterns (animated tabs, spotlight hover sparingly), Meta TRIBE demo brain presentation (research doc when landed).

## Motion spec
- Upload: drag-over glow ring + scale, file chip morph, progress bar real upload bytes.
- Processing: stage pipeline animated (node pulse on active real stage, check draw-in on complete), shimmer skeleton of workspace, no fake %.
- Brain: interpolate vertex colors between 1s timesteps with smoothstep lerp synced to video clock; exact values at bin centers; UI note "interpolated between 1s model timesteps". Orbit damping, view preset transitions tweened.
- Timeline: playhead smooth rAF, hover scrub preview line, shot strip hover lift.
- Micro: 150-250ms ease-out state changes, focus rings, button press scale 0.98. Respect prefers-reduced-motion.

## Tasks
- R1 agy-heavy: workspace layout hero hierarchy + BrainViewer motion/interpolation/colormap + timeline sticky/smooth. Files: app/jobs/[id]/page.tsx, layout.tsx, components/workspace/BrainViewer.tsx, Timeline.tsx, lib/colormap.ts, globals.css tokens.
- R2 Haiku: home/upload animation + progress pipeline animation. Files: app/page.tsx, components/home/*, components/progress/*.
- R3 Haiku: shots/experiments/report de-slop (editorial lists, hierarchy). Files: components/shots/*, components/experiments/*, components/report/*, components/workspace/MomentPanel.tsx, VideoPanel.tsx polish.
- Gates: build/lint/test/copy + screenshots 1280/390 home, progress, workspace t=20, shots, report; compare vs audit; iterate.
