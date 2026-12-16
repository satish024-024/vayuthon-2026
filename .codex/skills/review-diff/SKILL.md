---
name: review-diff
description: review-diff skill for CUTWISE team
---



# Review Diff

## Purpose
Verify an implementation matches its brief and broke nothing else, before it goes near a PR.

## Workflow
1. Get the diff (git diff on the branch, or the file list the agent reports).
2. Compare against the task brief: every change must trace to an acceptance criterion.
3. Flag: unintended files, reformatting churn, changed IDs/APIs/auth, secrets in the diff.
4. Run the verification command from the brief yourself (or check the pasted output critically — rerun if it looks thin).
5. For UI changes, also run the `verify-ui` skill.
6. Deliver the verdict per the Output Contract.

## Output Contract
```
VERDICT: APPROVE / REQUEST CHANGES / REJECT
IN SCOPE: <what matches the brief>
OUT OF SCOPE: <anything unexpected, or "none">
TESTS: <what ran, result>
RISKS: <regressions, edge cases, or "none found">
```

## Operating Rules
- A passing glance is not a review. Read the actual diff lines.
- "Tests pass" without seeing output is not evidence — rerun or ask for it.
- Request changes for scope creep even if the code is good; it belongs in a separate task.
- Never approve a diff containing secrets, force-push artifacts, or unrelated deletions.
## Available connectors

Use `muse.connector_search` to find the current connector docs before following
recovered instructions.
