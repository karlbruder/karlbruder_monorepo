---
name: review-frontend
description: Review frontend/ changes for compliance with applicable AGENTS.md instructions. Use for a focused, read-only frontend instruction review, not issue or general code review.
---

# Review frontend changes against AGENTS.md

Review only changes under `frontend/` against applicable repository instructions.
Do not review issue acceptance, task intent, general code quality, or unrelated
areas. Do not run the `review-issue` workflow. Do not fix findings or modify,
stage, commit, push, publish, or save reports. Do not run tests or probes that
write files, alter services or data, or have external effects. Return the review
in chat.

## 1. Select the diff

Run read-only commands from the repository root. Use `frontend/` in the Git
commands or substitute the narrower requested paths inside it. If the intersection
is empty, report that and stop. Quote paths. Never widen an empty selection.

1. Honor the user's comparison. Resolve each named ref with
   `git rev-parse --verify 'REF^{commit}'` and record the SHA. For branches,
   compute `git merge-base TARGET_SHA SOURCE_SHA` and use that SHA as BASE.
   For an explicit endpoint diff use the requested base. Never fetch or guess
   missing refs. Report an unresolved comparison as blocked.
2. Use the matching row below. Run each diff with `--name-status` first to
   inventory paths, then without it to read hunks. Include both sides of moves
   within scope. For default review use **all three local rows** so staged and
   unstaged edits that cancel out remain visible.

| Selection | Command | Read resulting files with |
| --- | --- | --- |
| Branch or two commits | `git diff BASE SOURCE_SHA -- frontend/` | `git show SOURCE_SHA:path` |
| Staged only | `git diff --cached -- frontend/` | `git show :path` |
| Unstaged tracked only | `git diff -- frontend/` | Working files |
| Untracked | `git ls-files --others --exclude-standard -- frontend/` | Working files, as additions |

3. Record HEAD for local reviews. Use repository-relative paths. For removed
   lines inspect the left side (BASE, HEAD or index respectively). Read
   consumers, tests and helpers from the same snapshot as the change.
   Search with `git grep -n -F -e 'symbol' SOURCE_SHA -- frontend/` for commits,
   substitute `--cached` for SOURCE_SHA for the index, or search working files
   including non-ignored untracked files. Never use local code to fill a gap
   in a branch review.
4. If all selected commands succeed and show no changes, report the boundary
   and stop. Record failures and unreadable files as limitations. Never open
   real proofs or quote secrets or private data.

## 2. Determine applicable instructions

Read current root `AGENTS.md`, `frontend/AGENTS.md` and each intervening
`AGENTS.md` for the affected paths, including old paths. Record instruction
versions separately from the reviewed code. Use line numbers such as
`nl -ba frontend/AGENTS.md`. Apply parent and child rules together, including
exceptions and confirmed user overrides. If rules conflict, pause affected
checks, cite both paths and lines, recommend the scoped child rule and ask
which to follow. Continue independent checks.

## 3. Check each change

1. Read the [area checklist](references/checklist.md). Use examples as prompts.
   Only an applicable AGENTS.md rule can support a finding. Consult required
   linked guidance selectively. Skip issues, plans and unrelated context.
2. For each changed file, including tests and deletions, identify what changed.
   Check all triggered rules, including root conventions for names, comments,
   sensitive data and documentation. Inspect adjacent code and out-of-area
   evidence only as needed. Anchor every finding inside `frontend/`.
3. Compare before and after. Exclude unchanged debt unless a rule explicitly
   requires cleanup on edit. Check exceptions and counterexamples. For a
   missing counterpart, search the full selected snapshot and inspect matches.
   A missing diff entry or keyword hit alone proves nothing.
4. Confirm only when the rule applies and the change demonstrably violates it.
   Record missing permissions, execution evidence or uncertain applicability
   as unverified. A missing log cannot prove a skipped check. Combine duplicate
   findings and identify violations confined to the index.

## 4. Return this report in chat

- **Confirmed findings** (highest impact first). For each use
  `path:line (snapshot) | AGENTS.md path:lines and rule | observed change |
  consequence`. Cite deleted lines on the left side. For omissions list where
  you checked. If empty, say “No confirmed violations found in the reviewed changes.”
- **Unverified**. Give each unresolved concern and the evidence needed, or “none”.
- **Boundary**. Give selected paths, comparison, SHAs or local layers, untracked
  scope and instruction files with revision or working-tree state.
- **Coverage and limits**. List files or groups inspected, applicable checklist
  categories checked, exclusions, failed reads, unresolved conflicts and checks
  that could not be verified. Do not claim full compliance.
