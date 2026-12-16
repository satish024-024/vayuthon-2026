# CUTWISE Design System (agents: follow this every UI change)
Derived from TRIBE v2 demo research (docs/TRIBE_DEMO_RESEARCH.md) + anti-ai-slop-design skill. Our own system; no copied assets.

## Principle
Monochrome stage, one saturated signal. The brain activity is the only color that shouts. Museum exhibit, not dashboard.

## Color
- Background: #050505 stage, #0a0a0a surface, #111111 raised. Hairlines #262626.
- Text: #f5f5f5 primary, #b8b8b8 secondary, #8a8a8a muted.
- Accent: amber #f5a623 sparingly (playhead, active shot, focus). Never gradients.
- Brain: porcelain cortex #e8e8e8/#9a9a9a sulci; hot-metal activity ramp (deep red->red->orange->amber->white-hot), cool blue negative side; legend numeric -limit/0/+limit always.
- BANNED: purple/blue gradients, glassmorphism, glow shadows, emoji icons, generic card grids.

## Type
- One sans (Inter/system). H1 40-56, H2 28-32, body 15-17/1.55, labels 13, micro caps 11 letterspaced.
- Mono for numbers/timecodes/IDs. Tabular numerals.

## Geometry & spacing
- Radius: 24 cards, pill controls/scrubber, 12 inputs. Hairline borders, no drop shadows.
- Generous negative space; controls in floating pill clusters, 12-16px gaps; nothing touches edges.
- Hierarchy: brain hero > video supporting > moment quiet > timeline pinned.

## Motion
- Continuous eased interpolation (brain between 1s timesteps, disclosed), slow idle auto-orbit stopping on interaction, view preset tweens 600ms ease-out.
- Upload: drag glow/scale, real byte progress only. Processing: stage pulse + check draw-in, NO fake percent.
- prefers-reduced-motion respected everywhere.

## Honesty copy (binding)
"Predicted fMRI response (TRIBE v2, average-subject fsaverage5 surface). Not a live scan of any person." Never emotion/attention/boredom/virality. Separate measured / evidence / hypothesis.

## References for inspiration (steal structure, never assets)
- aidemos.atmeta.com/tribev2 (brain presentation), land-book.com, httpster.net, component.gallery, uiverse.io (single components only), awesome-design-md (VoltAgent) for DESIGN.md format.

## High-craft transitions (Satish reference, 16 Dec)
Use where they fit, never decoration-only:
- Tap pill glide: segmented controls (view presets, series) — active pill slides, 250ms spring.
- Button-to-progress: Analyze button morphs into real upload progress, then stage pipeline.
- Skeleton handoff: processing skeleton morphs into workspace layout, no layout jump.
- Toggle squash: preset/toggle press squash 0.97 scale, spring back.
- Magnetic button: hero CTA only, desktop pointer, subtle 4px pull.
- Origin-aware menu: menus scale/fade from trigger origin.
Skip: hold-to-confirm, search expand, velocity tilt, liquid heart (no fit here).
