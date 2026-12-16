# NeuroScene AI multi-agent team plan (16 Dec 2026, Satish's direction)

## Team
| Member | Role | Model | Cost discipline |
|---|---|---|---|
| Luffy (head) | Coordinator: plans, delegates, reviews diffs, verifies, reports to Satish. Owns WORKBOARD, contract, integration. | Muse | — |
| Claude Sonnet 5.5 (via Kiro CLI) | Architect + reviewer: architecture decisions, task prompts for builders, diff review verdicts. Never bulk code. | claude-sonnet-5.5 (1.3x credits) | Short, high-value calls only; conserve for 19-20 Dec |
| Claude Haiku 5.5 (via Kiro CLI) | Code writer: bounded implementation tasks from Sonnet's prompts (components, endpoints, tests). | claude-haiku-5.5 (cheapest Claude tier) | Default Kiro writer |
| Antigravity `agy` | Main heavy builder: frontend workspace, cortical viz, large features. Uses repo skills (frontend-design, verify-ui, react-best-practices...). | Gemini 4 (agy default pro/flash per task size) | flash/low for bounded, pro/high only architecture/hard debug |
| OpenCode (Codespace, DeepSeek free) | Bulk/backup writer when Kiro credits must be saved; parallel independent tasks. | deepseek-v4.1-flash-free | Free; quota per IP |
| Colab T4 | TRIBE v2 inference only. | — | Sequential runs |
| Satish | Final authority: deletes, deploys, spending, product calls, phone approvals. Laptop RTX 4050 = venue demo machine. | — | — |

## Coordination protocol
- GitHub repo satish024-024/vayuthon-2026 is source of truth. Pull before editing, push after every task.
- WORKBOARD.md: TASK / OWNER / FILES / STATUS. One owner per file. No simultaneous edits to same files.
- Delegation format (every task): Objective / Files owned / Constraints / Done when / Verify command.
- Sonnet writes the prompt -> Haiku or agy implements -> Luffy reviews diff (review-diff skill) -> Sonnet verdict only for architecture/security-critical diffs.
- Verification gates: tests pass with output shown; UI = verify-ui screenshots 390px+1280px; label untested/tested/user-verified. Builder "done" is never proof.
- Spec: docs/CUTWISE_SPEC.md. Contract: docs/ANALYSIS_CONTRACT.md. Scientific honesty rules in spec section 3 bind every agent.
- Skills installed in repo: .kiro/skills/ (Kiro) and .agents/skills/ (Antigravity): frontend-design, design-from-reference, verify-ui, react-best-practices, web-design-guidelines, webapp-testing, code-review, review-diff, diagnosing-bugs.
- Kiro steering: .kiro/steering/project.md. agy reads AGENTS.md.
- Token saving: Sonnet = think/review only; Haiku/agy-flash/DeepSeek = write; Luffy = glue. No agent re-reads whole repo; briefs carry relevant files only.

## Build sequence (spec Step 6 onwards)
1. Sonnet architecture pass: frontend architecture + task breakdown + prompts (docs/FRONTEND_PLAN.md)
2. agy: frontend scaffold + workspace layout + timeline (heavy)
3. Haiku: bounded components (shots view, experiments view, report page, upload flow)
4. Cortical viz: agy heavy task; fsaverage5 mesh mapping verified against 20484 vertices; honest fallback if mesh unavailable
5. Genuine same-video job: TRIBE on sample in Colab -> import -> brain panel live
6. LLM recommendations (Gemini free -> Sonnet -> NVIDIA backup chain), validator already in backend
7. E2E test (spec Step 7), polish (Step 8), cached demo, pitch rehearsal

## Token discipline (Satish, 16 Dec 10:08 IST; 11.5+ Kiro credits already used)
- Big models NEVER for git commit/push, verification, file moves, status checks — Luffy does those free.
- Sonnet: architecture/review only, small chunks. Opus: only if Sonnet fails a hard problem, Satish informed.
- Haiku: bounded code tasks only. agy flash/low default; pro/high only brain-viz-class hard tasks.
- Prefer agy/OpenCode-free over Kiro when quality equal. Every Kiro call must justify itself.

## Codex (added 16 Dec 11:16 IST)
- ChatGPT Business workspace "Genz creatiors" (prakashkadali3723), onboarding Engineering done. Models: GPT-6.3 Astra, 6.2 Sol, 6.1 Terra, GPT-6 Luna, 5.3/5.2-Codex, 5.5 Pro.
- Muse logged in on VM (device auth). Non-interactive: `codex exec --sandbox workspace-write "..." </dev/null` (stdin redirect mandatory or hangs).
- Role: independent reviewer + second builder. Workspace usage shared with team - bounded tasks, no waste.

## Quota lesson (Satish, 16 Dec)
- agy quota exhausted by many separate --print sessions. Use ONE continuous session for all instructions (resume same conversation), batch instructions, never spawn fresh session per task.
- While agy resets (~50m), Haiku 5.5 bounded tasks only.
