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

## Establish the boundary

Intersect any supplied paths with `frontend/`. Honor an explicit comparison,
including a staged-only or unstaged-only request. Resolve and record refs
and SHAs. For a branch comparison, inspect the merge-base-to-source diff, using
that exact source revision for code evidence. Do not mix in the working tree.
If no comparison is supplied, review the current working tree against HEAD,
including staged and unstaged changes and untracked, non-ignored files under
`frontend/`. Inspect `git diff --cached` and `git diff` separately so changes
that cancel out remain visible. Use `git ls-files --others --exclude-standard`
for untracked files. Scope these commands to the selected paths. Label findings
that apply only to the index and avoid reporting the same violation twice.
Report the selected boundary and any excluded or unreadable changes. If the
selected scope has no changes, say so and stop. Do not fetch or guess missing
refs.

Read root `AGENTS.md`, `frontend/AGENTS.md`, and every descendant `AGENTS.md`
applicable to changed files. Follow parent and child instructions together and
respect their stated scope, exceptions and confirmed user overrides. For an
unresolved parent-child conflict, pause only the affected checks, cite both
files and lines, recommend the scoped child rule and ask which to follow.
Continue independent checks. Apply the instructions currently
in force and report their revision or working-tree state. If a comparison uses
another revision, distinguish its source files from current instructions.
Read only relevant linked guidance when an instruction requires it or when it is
needed to establish whether that instruction applies. Use linked material as
evidence only. Every finding must follow from an applicable AGENTS.md rule.
Do not load an issue, plan, or unrelated task context.

## Review and report

Read and apply the area-specific [checklist and examples](references/checklist.md).
They are review aids, not new rules. Check each relevant category and confirm
every candidate against the current applicable instructions and actual code.


Inspect each in-scope changed file and its diff, including additions, renames,
deletions and relevant test changes. Examine adjacent unchanged code, consumers,
configuration, or files outside the area only as needed to establish the facts.
Keep findings anchored to in-scope changes. Do not report a pre-existing issue
as introduced, and do not treat an existing exception as a blanket waiver for
new code. Check applicable instructions broadly. In particular, inspect internationalization, Storybook and production adoption, feature ownership and imports, visual and accessibility requirements, and relevant verification.
These are review prompts, not substitute rules.

For each confirmed violation, cite the exact applicable `AGENTS.md` path and
section or lines, the changed file and line (or the relevant deleted line at the
base revision), the evidence, and its practical consequence. Verify claims
against the actual instructions and implementation. Distinguish an unverified
suspected violation or missing verification evidence from a confirmed violation.
Absence of a test result in the diff alone does not prove a required check was
not run. State what evidence is missing instead. If a rule has a justified
exception or depends on authorization not available to the reviewer, report the
uncertainty rather than asserting a violation.

Lead with confirmed findings ordered by impact. Then report uncertainties,
coverage and limitations, including anything not inspected or not verifiable.
If no confirmed violations are found, say so without claiming the area is fully
compliant. Include the reviewed refs or working-tree state and the instructions
used. Never turn findings into changes without a separate implementation request.

## Report template

- Boundary: source/base SHAs or working-tree and index scope, selected paths,
  untracked files and applicable instruction files.
- Confirmed findings, highest impact first: `[area/path:line]` and the index,
  worktree or source revision; `AGENTS.md` section and rule; observed evidence;
  consequence. For an omission, identify the changed subject and where you
  checked for the required counterpart.
- Unverified: candidate, missing evidence and why it cannot be confirmed.
- Coverage: report checked and not checked for translations, stories and consumers, ownership and imports, tests and visual evidence.
  State excluded files, unreadable content and any instruction conflict.

Use “none found” where appropriate. Do not label a missing execution log as a
confirmed failure to run a check.
