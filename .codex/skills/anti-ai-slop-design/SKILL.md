---
name: anti-ai-slop-design
description: Remove AI-slop tells from UI design. Use when auditing or redesigning any screen that looks like a generic AI-generated SaaS template. Produces intentional, editorial, product-specific design.
---

# Anti-AI-Slop Design

## Slop tells to hunt and kill
- Uniform card grids where everything has equal visual weight; no hierarchy, no focal point
- Generic dark dashboard: identical panels, 1px borders everywhere, everything boxed
- Stock icon + label + value stat blocks repeated; data presented as decoration
- Default Tailwind spacing rhythm with no editorial intent; cramped 13px everything
- Purple/blue gradients, glow, glassmorphism, neon accents, emoji as icons
- Placeholder-feeling empty states, fake charts, decorative sparklines
- Copy that sounds generated: "Unlock insights", "Powered by AI", inflated claims
- Buttons/pills/badges sprinkled without a system; inconsistent radius/shadow
- Animation that is either absent (dead) or gratuitous (everything floats/fades)

## Replacement principles
1. One focal element per screen. For CUTWISE workspace: the cortical surface is the hero; video and evidence support it.
2. Editorial hierarchy: real type scale (display / title / body / caption / mono data), generous whitespace, alignment grid with intentional breaks.
3. Fewer boxes: use spacing, hairlines and background shifts instead of bordering every element.
4. Data ink ratio: every pixel of chart/panel earns its place; labels direct, legends minimal.
5. Motion with purpose: 150-300ms ease-out for state change; continuous interpolation for time-series/brain playback; upload/processing states animated to show real stage progress, never fake percentages.
6. Reference-driven: study award-level product UI (Linear, Raycast, Vercel, Meta AI demos, 21st.dev components, Dribbble/Pinterest boards) for patterns, then adapt to product constraints. Never copy assets/code wholesale.
7. Copy: plain, specific, honest. Humanizer pass on all user-facing strings.
8. Verify with screenshots at 390px and 1280px; compare against reference; iterate until it stops looking templated.

## Audit output format
Per screen: slop tells found (with locations), hierarchy fix, type/spacing fix, motion fix, copy fix, priority order. Then implement in that order, re-screenshot, repeat.
