# Analyzing screen component references (2026-12-16, owner order: skills + 21st.dev)

Skills to apply: design-from-reference (mockup regions/tokens, 390+1280 compare),
frontend-design, verify-ui (screenshots, console/network, overlays),
react-best-practices, web-design-guidelines (a11y), anti-ai-slop-design.
DESIGN.md + owner mockup background approach still binding. Real progress only.

21st.dev / component picks (patterns; source behind free account unless MIT,
implement in own CSS/React, no new library unless justified):
- Progress (uibrik) https://21st.dev/@pmalay694/components/progress
  Spring-eased values so fast updates never stutter, rolling numbers,
  finishing draws a check. Apply: progress bar fill + percent roll.
- Step Progress (GooseUI, MIT) https://21st.dev/@goosen-x/components/gooseui-step-progress
  Marker dot glides to current step, accessible progressbar role.
  Apply: stage rail marker glide + aria.
- StepLoader (LayQ) https://layq.dev/en/library/controls/step-loader/
  Fully controlled: never times or advances itself; error prop on failure;
  reduced motion replaces spinner with slow pulse. Apply: honesty model
  for stage state, error state, reduced motion.
- Orbit https://21st.dev/@balick/components/orbit and
  Orbiting Dot https://21st.dev/@su2491251/components/amicro-orbiting-dot
  Apply: brain orbit ring/dot animation overlay.
- Skeleton Loader shimmer https://21st.dev/@animbits/components/loaders-skeleton
  Apply: workspace skeleton while results load after analyzing completes.

Enhancement round after base analyzing screen lands: spring/rolling percent,
gliding rail marker, orbit dot, shimmer skeleton handoff to workspace,
verify-ui screenshots 390+1280, zero console errors.
