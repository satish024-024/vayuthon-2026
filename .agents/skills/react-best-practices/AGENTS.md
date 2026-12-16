# React Best Practices

**Version 1.0.0** — Vercel Engineering, January 2026

Performance guide for React and Next.js, written for agents and LLMs maintaining,
generating, or refactoring codebases (humans may find it useful too). 70 rules in
8 categories, ordered by impact. This file is the index: each rule's full
explanation and incorrect/correct code examples live in its `rules/` file —
open that file before applying the rule. Apply categories top-down; a CRITICAL
waterfall or bundle fix outweighs any number of LOW-MEDIUM micro-optimizations.
Rule paths below are relative to this file's directory,
`~/workspace/custom-skills/local-react-best-practices/`.

## 1. Eliminating Waterfalls — CRITICAL

Waterfalls are the #1 performance killer: each sequential `await` adds full network latency.

- **1.1 Check Cheap Conditions Before Async Flags** (HIGH) — `rules/async-cheap-condition-before-await.md`: Check cheap sync conditions before awaiting flags or remote values
- **1.2 Defer Await Until Needed** (HIGH) — `rules/async-defer-await.md`: Move await into branches where actually used
- **1.3 Dependency-Based Parallelization** (CRITICAL) — `rules/async-dependencies.md`: Use better-all for partial dependencies
- **1.4 Prevent Waterfall Chains in API Routes** (CRITICAL) — `rules/async-api-routes.md`: Start promises early, await late in API routes
- **1.5 Promise.all() for Independent Operations** (CRITICAL) — `rules/async-parallel.md`
- **1.6 Strategic Suspense Boundaries** (HIGH) — `rules/async-suspense-boundaries.md`: Use Suspense to stream content

## 2. Bundle Size Optimization — CRITICAL

Smaller initial bundle improves Time to Interactive and Largest Contentful Paint.

- **2.1 Avoid Barrel File Imports** (CRITICAL) — `rules/bundle-barrel-imports.md`
- **2.2 Conditional Module Loading** (HIGH) — `rules/bundle-conditional.md`
- **2.3 Defer Non-Critical Third-Party Libraries** (MEDIUM) — `rules/bundle-defer-third-party.md`: Load analytics/logging after hydration
- **2.4 Dynamic Imports for Heavy Components** (CRITICAL) — `rules/bundle-dynamic-imports.md`: Use next/dynamic for heavy components
- **2.5 Prefer Statically Analyzable Paths** (HIGH) — `rules/bundle-analyzable-paths.md`: Prefer statically analyzable import and file-system paths to avoid broad bundles and traces
- **2.6 Preload Based on User Intent** (MEDIUM) — `rules/bundle-preload.md`: Preload on hover/focus for perceived speed

## 3. Server-Side Performance — HIGH

Optimize server rendering and data fetching; eliminate server-side waterfalls.

- **3.1 Authenticate Server Actions Like API Routes** (CRITICAL) — `rules/server-auth-actions.md`
- **3.2 Avoid Duplicate Serialization in RSC Props** (LOW) — `rules/server-dedup-props.md`
- **3.3 Avoid Shared Module State for Request Data** (HIGH) — `rules/server-no-shared-module-state.md`: Avoid module-level mutable request state in RSC/SSR
- **3.4 Cross-Request LRU Caching** (HIGH) — `rules/server-cache-lru.md`
- **3.5 Hoist Static I/O to Module Level** (HIGH) — `rules/server-hoist-static-io.md`: Hoist static I/O (fonts, logos) to module level
- **3.6 Minimize Serialization at RSC Boundaries** (HIGH) — `rules/server-serialization.md`: Minimize data passed to client components
- **3.7 Parallel Data Fetching with Component Composition** (CRITICAL) — `rules/server-parallel-fetching.md`: Restructure components to parallelize fetches
- **3.8 Parallel Nested Data Fetching** (CRITICAL) — `rules/server-parallel-nested-fetching.md`: Chain nested fetches per item in Promise.all
- **3.9 Per-Request Deduplication with React.cache()** (MEDIUM) — `rules/server-cache-react.md`
- **3.10 Use after() for Non-Blocking Operations** (MEDIUM) — `rules/server-after-nonblocking.md`

## 4. Client-Side Data Fetching — MEDIUM-HIGH

Deduplicate requests and fetch efficiently on the client.

- **4.1 Deduplicate Global Event Listeners** (LOW) — `rules/client-event-listeners.md`
- **4.2 Use Passive Event Listeners for Scrolling Performance** (MEDIUM) — `rules/client-passive-event-listeners.md`: Use passive listeners for scroll
- **4.3 Use SWR for Automatic Deduplication** (MEDIUM-HIGH) — `rules/client-swr-dedup.md`
- **4.4 Version and Minimize localStorage Data** (MEDIUM) — `rules/client-localstorage-schema.md`

## 5. Re-render Optimization — MEDIUM

Cut unnecessary re-renders to minimize wasted computation and keep the UI responsive.

- **5.1 Calculate Derived State During Rendering** (MEDIUM) — `rules/rerender-derived-state-no-effect.md`: Derive state during render, not effects
- **5.2 Defer State Reads to Usage Point** (MEDIUM) — `rules/rerender-defer-reads.md`: Don't subscribe to state only used in callbacks
- **5.3 Do not wrap a simple expression with a primitive result type in useMemo** (LOW-MEDIUM) — `rules/rerender-simple-expression-in-memo.md`: Avoid memo for simple primitives
- **5.4 Don't Define Components Inside Components** (HIGH) — `rules/rerender-no-inline-components.md`
- **5.5 Extract Default Non-primitive Parameter Value from Memoized Component to Constant** (MEDIUM) — `rules/rerender-memo-with-default-value.md`: Hoist default non-primitive props
- **5.6 Extract to Memoized Components** (MEDIUM) — `rules/rerender-memo.md`: Extract expensive work into memoized components
- **5.7 Narrow Effect Dependencies** (LOW) — `rules/rerender-dependencies.md`: Use primitive dependencies in effects
- **5.8 Put Interaction Logic in Event Handlers** (MEDIUM) — `rules/rerender-move-effect-to-event.md`
- **5.9 Split Combined Hook Computations** (MEDIUM) — `rules/rerender-split-combined-hooks.md`: Split hooks with independent dependencies
- **5.10 Subscribe to Derived State** (MEDIUM) — `rules/rerender-derived-state.md`: Subscribe to derived booleans, not raw values
- **5.11 Use Functional setState Updates** (MEDIUM) — `rules/rerender-functional-setstate.md`
- **5.12 Use Lazy State Initialization** (MEDIUM) — `rules/rerender-lazy-state-init.md`
- **5.13 Use Transitions for Non-Urgent Updates** (MEDIUM) — `rules/rerender-transitions.md`
- **5.14 Use useDeferredValue for Expensive Derived Renders** (MEDIUM) — `rules/rerender-use-deferred-value.md`
- **5.15 Use useRef for Transient Values** (MEDIUM) — `rules/rerender-use-ref-transient-values.md`

## 6. Rendering Performance — MEDIUM

Reduce the layout, paint, and hydration work the browser does to render.

- **6.1 Animate SVG Wrapper Instead of SVG Element** (LOW) — `rules/rendering-animate-svg-wrapper.md`: Animate div wrapper, not SVG element
- **6.2 CSS content-visibility for Long Lists** (HIGH) — `rules/rendering-content-visibility.md`
- **6.3 Hoist Static JSX Elements** (LOW) — `rules/rendering-hoist-jsx.md`
- **6.4 Optimize SVG Precision** (LOW) — `rules/rendering-svg-precision.md`
- **6.5 Prevent Hydration Mismatch Without Flickering** (MEDIUM) — `rules/rendering-hydration-no-flicker.md`: Use inline script for client-only data
- **6.6 Suppress Expected Hydration Mismatches** (LOW-MEDIUM) — `rules/rendering-hydration-suppress-warning.md`
- **6.7 Use Activity Component for Show/Hide** (MEDIUM) — `rules/rendering-activity.md`
- **6.8 Use defer or async on Script Tags** (HIGH) — `rules/rendering-script-defer-async.md`
- **6.9 Use Explicit Conditional Rendering** (LOW) — `rules/rendering-conditional-render.md`: Use ternary, not && for conditionals
- **6.10 Use React DOM Resource Hints** (HIGH) — `rules/rendering-resource-hints.md`
- **6.11 Use useTransition Over Manual Loading States** (LOW) — `rules/rendering-usetransition-loading.md`: Prefer useTransition for loading state

## 7. JavaScript Performance — LOW-MEDIUM

Micro-optimizations for hot paths.

- **7.1 Avoid Layout Thrashing** (MEDIUM) — `rules/js-batch-dom-css.md`: Group CSS changes via classes or cssText
- **7.2 Build Index Maps for Repeated Lookups** (LOW-MEDIUM) — `rules/js-index-maps.md`
- **7.3 Cache Property Access in Loops** (LOW-MEDIUM) — `rules/js-cache-property-access.md`
- **7.4 Cache Repeated Function Calls** (MEDIUM) — `rules/js-cache-function-results.md`: Cache function results in module-level Map
- **7.5 Cache Storage API Calls** (LOW-MEDIUM) — `rules/js-cache-storage.md`: Cache localStorage/sessionStorage reads
- **7.6 Combine Multiple Array Iterations** (LOW-MEDIUM) — `rules/js-combine-iterations.md`
- **7.7 Defer Non-Critical Work with requestIdleCallback** (MEDIUM) — `rules/js-request-idle-callback.md`: Defer non-critical work to browser idle time
- **7.8 Early Length Check for Array Comparisons** (MEDIUM-HIGH) — `rules/js-length-check-first.md`
- **7.9 Early Return from Functions** (LOW-MEDIUM) — `rules/js-early-exit.md`
- **7.10 Hoist RegExp Creation** (LOW-MEDIUM) — `rules/js-hoist-regexp.md`
- **7.11 Use flatMap to Map and Filter in One Pass** (LOW-MEDIUM) — `rules/js-flatmap-filter.md`
- **7.12 Use Loop for Min/Max Instead of Sort** (LOW) — `rules/js-min-max-loop.md`
- **7.13 Use Set/Map for O(1) Lookups** (LOW-MEDIUM) — `rules/js-set-map-lookups.md`
- **7.14 Use toSorted() Instead of sort() for Immutability** (MEDIUM-HIGH) — `rules/js-tosorted-immutable.md`

## 8. Advanced Patterns — LOW

Patterns for specific cases that need careful implementation.

- **8.1 Do Not Put Effect Events in Dependency Arrays** (LOW) — `rules/advanced-effect-event-deps.md`
- **8.2 Initialize App Once, Not Per Mount** (LOW-MEDIUM) — `rules/advanced-init-once.md`
- **8.3 Store Event Handlers in Refs** (LOW) — `rules/advanced-event-handler-refs.md`
- **8.4 useEffectEvent for Stable Callback Refs** (LOW) — `rules/advanced-use-latest.md`

## References

1. https://react.dev
2. https://nextjs.org
3. https://swr.vercel.app
4. https://github.com/shuding/better-all
5. https://github.com/isaacs/node-lru-cache
6. https://vercel.com/blog/how-we-optimized-package-imports-in-next-js
7. https://vercel.com/blog/how-we-made-the-vercel-dashboard-twice-as-fast

## Detail Files

- `rules/async-*.md`, `rules/bundle-*.md`, `rules/server-*.md`, `rules/client-*.md`,
  `rules/rerender-*.md`, `rules/rendering-*.md`, `rules/js-*.md`, `rules/advanced-*.md`
  — one file per rule above (70 total): why it matters, incorrect vs correct code,
  caveats, references. Open the specific rule file with `muse.read` when writing,
  reviewing, or refactoring code that touches that rule.
- `rules/_sections.md` — category definitions, ordering, and impact levels; open
  when adding or reordering rules.
- `SKILL.md` — when to apply this skill and a slug-only quick reference; open at
  skill load.
