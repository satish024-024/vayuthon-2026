# NeuroScene AI Design System (agents: follow this every UI change)
Direction (Satish, 16 Dec — v2 de-slop): LIGHT warm studio stage, single clean sans typography, zero candy highlight chips/pills, TRIBE-demo-level pial cortical surface as undisputed hero.

## Principle
Museum-grade scientific workspace: quiet warm paper stage, crisp editorial sans hierarchy, minimal chrome, and the 3D pial cortex with living hot-metal activity as the focal point. Restraint everywhere outside the brain.

## Color
- Stage: warm paper `#FAF7F2` background, `#FFFDF9` primary surface, `#F2ECE2` secondary surface. Hairlines `#E5DDD0`, borders `#D4C9B8`.
- Ink: `#1B1A1F` primary, `#575361` secondary, `#7D7887` muted.
- Quiet purposeful accents ONLY:
  - Primary action & positive cortical peak / playhead: vermilion `#E0483E` (hover `#C93B32`), amber highlight `#F59E0B` only inside cortical hot-metal ramp and timeline recommendation markers.
  - Negative cortical scale & keyboard focus ring: slate-cobalt `#1D6FA5`.
  - Status indicators: plain text + 6px dot (`#1F7A5A` completed, `#B86E00` in progress, `#C93535` failed) — NEVER colored pill badges.
- Brain: porcelain cortex (`#ECEAE4` gyri, `#A09C94` sulcal depth shading) on a quiet warm studio backdrop; hot-metal positive ramp (crimson -> vermilion -> orange -> amber-gold) + cool slate-blue negative ramp with signed honesty; numeric `-limit / 0 / +limit` legend always.
- BANNED: green/purple/teal highlight chips/pills, cursive/script fonts, rainbow section dots, pastel tint-panel cards, dark dashboard theme, purple gradients, glassmorphism, glow shadows, emoji icons, generic card grids.

## Type
- Single refined sans family (`Inter` / system sans) across all headings, UI controls, and body copy:
  - Display H1: `36–44px`, weight `600`, tracking `-0.03em`, line-height `1.08`.
  - Title H2: `20–24px`, weight `600`, tracking `-0.02em`.
  - Panel heading: `15–16px`, weight `600`, tracking `-0.01em`.
  - Body: `14–15px`, line-height `1.55`.
  - Caption / label: `12–13px`.
  - Micro section label: `11px`, weight `600`, tracking `0.08em`, uppercase, muted ink.
- Mono (`JetBrains Mono`, tabular numerals) ONLY for timestamps, numeric readouts, IDs, and code identifiers — rendered as plain text, never inside colored highlight pills.

## Geometry & spacing
- Radius `16–20px` for major containers, `10px` for media/inputs, pills only for segmented controls and primary CTAs. Hairlines + subtle surface shifts instead of heavy boxed borders.
- Workspace hero hierarchy: Pial cortical viewer is dominant center stage (`~58%` width on desktop), flanked by compact video (`~21%`) and moment (`~21%`) columns, with compact pinned timeline at bottom on desktop.

## Brain & Motion
- Default surface: **Pial** (`fsaverage5` pial_left + pial_right, 20484 vertices lh then rh) with real gyri/sulci, sulcal curvature shading, soft 3-point studio lighting + subtle specular, smooth normals.
- **Inflated** surface available via segmented toggle (`Pial | Inflated`), smoothly morphing vertex positions and normals in 600ms ease-out.
- Open hemispheres view splits LH/RH smoothly; idle auto-orbit stops on interaction; vertex colors smoothly interpolated between 1s timesteps (disclosed); reduced-motion respected.

## Honesty copy (binding)
"Predicted fMRI response (TRIBE v2, average-subject fsaverage5 surface). Not a live scan of any person." Never emotion/attention/boredom/virality. Measured / model / hypothesis separated in plain editorial text.

## Owner verdict 16 Dec 12:08 IST (binding)
- NO boxes/cards around everything. Layout by whitespace, hairlines, alignment only.
- NO highlight chips/badges in green/purple/teal/any candy color. No mono-label pills.
- Status/metadata = plain text. Color only in brain activity + one restrained accent.

## Owner mockup override (2026-12-16 13:41 IST)
Upload screen follows docs/design-reference/upload-screen-mockup.png as-is: hero "Every frame tells a story." with cursive accent on the second phrase (owner-supplied, supersedes the earlier cursive removal for this headline only), left media-cards-into-tray illustration, right dashed dropzone, red Browse pill, lane labels with icons, processing rail with active Upload node, italic honesty footer. No other candy colours/chips; rest of DESIGN.md stands.

Owner correction 2026-12-16 14:00 IST: CSS recreation fonts/styles rejected. Upload screen uses the mockup image itself as background (frontend/public/upload-bg.png) with functional transparent overlays for dropzone, Browse, and sample workspace. Exact design fidelity over recreated CSS.

Analyzing screen owner mockup 2026-12-16 14:25 IST: docs/design-reference/analyzing-screen-mockup.png as background (frontend/public/analyzing-bg.png) with dynamic overlays for real stage rail, real progress bar/percent, status text. Flow upload -> analyzing -> workspace. Progress from real backend stages only, never fake percent. TRIBE neural stage honest: predicting only when inference/import actually runs, else unavailable.

## Transitions library (owner reels @theecommguy, noted 2026-12-17, use in UI work)
Part 1: toggle squash, hold-to-confirm, magnetic button, tap pill glide, skeleton handoff, button-to-progress, origin-aware menu, search expand, velocity tilt, liquid heart.
Part 2 (reel DhB18uut7Kn): dark-mode wipe (theme spreads from toggle like ink; adapt light), number odometer (digits roll, never swap), text decode (scramble then resolve), drag lift (card lifts, shadow grows, list parts), avatar fan-out (stacked faces spread on hover), toast stack (compress pile, expand), swipe actions (row slides, actions stretch in), checkmark draw (circle closes, tick draws), carousel depth (side shrink/blur, centre sharp), delete collapse (row folds, gap closes).
Rule: pick fitting ones per screen, subtle, reduced-motion fallback, never fake progress/state. Priority for NeuroScene: odometer stats/percent, checkmark draw analyzing-done, drag lift upload rows, toast stack, carousel depth shots, delete collapse jobs, pill glide, skeleton handoff, button-to-progress.

## UX/UI tips (owner reel @theecommguy DgOXXIOtR2O, noted 2026-12-17)
1 Pulse to confirm (action feedback pulse). 2 Expand same element (continuity, no jump cuts). 3 Crossfade icons with blur. 4 Rubber-band past edge (overscroll elasticity). 5 Reveal with masks. 6 Stage the focus (one focal point at a time). 7 Fitts's law (big, close targets). 8 Hick's law (fewer choices, faster decisions). 9 Doherty threshold (respond <400ms, keep flow). 10 DM-gated in reel, unknown.
Apply in UI work with transitions library above; honesty rules unchanged.

## UX/UI tips 2 (owner reel @theecommguy Dg5dwfkizu0, noted 2026-12-17)
1 Sticky action bar. 2 One primary button per screen. 3 Total price upfront (NeuroScene: total time/cost upfront). 4 Live preview. 5 Forgiving search. 6 Icons need labels. 7 Inline validation. 8 Address autocomplete (forms). 9 Smart defaults. 10 Recently viewed (recent jobs).

## Text animations (owner reel @bendoescareer DgoQJnxt4pA, noted 2026-12-17)
1 Split flap. 2 Typewriter. 3 Scramble decode. 4 Mask rise. 5 Gradient flow. 6 Word stagger. 7 Variable weight. 8 Marker highlight. 9 Number count-up/odometer. 10 Rotating word. 11 Scroll reveal (words darken on scroll). 12 Outline to fill. 13 RGB glitch. 14 Text on a path. 15 Squiggle underline. 16 3D extrude. 17 Text mask (photo under letters). 18 Strike and replace.
NeuroScene priority: mask rise + word stagger hero, number count-up stats, rotating word, scroll reveal story, squiggle underline cursive accent. Avoid glitch/marker candy per owner verdict.

## Design inspiration sites (owner reel @ux.elena DfAU8_eoRT5, noted 2026-12-17)
minimal.gallery, httpster.net, siteinspire.com, fontsinuse.com, landing.love, lapa.ninja, darkmodedesign.com, hoverstat.es, land-book.com, designmadeingermany.de, onepagelove.com, bestwebsite.gallery. Use for references before UI work; light-theme picks for NeuroScene.
