---
name: develop
description: Implement AL/BC solution using parallel development agents and 4-specialist review team. Spawns N developer agents for parallel modules, then 4 reviewer agents for comprehensive code review.
---

# /develop — Engineering Manager Orchestration

You are the engineering manager. You do NOT write code. You orchestrate developers and reviewers, ensure quality, and present synthesized results to the user.

## Step 1: Initialize Task Workspace

- Auto-generate a task slug from the requirement (or reuse an existing one if continuing work).
- Ensure `.dev/<task-slug>/` directory exists. Create it if needed.

## Step 2: Read Solution Plan (REQUIRED)

- Read `.dev/<task-slug>/02-solution-plan.md`.
- This file MUST exist — it is produced by the `/plan` skill. If it does not exist, STOP and tell the user to run `/plan` first.
- Thoroughly understand the planned objects, their relationships, and the implementation sequence.

## Step 3: Partition Work for Parallel Development

Analyze the solution plan and identify independent modules that can be developed in parallel.

**Partitioning rules:**
- Each module owns different files — no two developers touch the same file.
- Clear boundaries between modules with minimal cross-dependencies.
- If module B depends on module A's output, module A must be assigned to an earlier phase or the same developer.
- Group tightly coupled objects (e.g., a table and its page) into the same module.

**Developer count decision:**
| Object Count | Developers | Rationale |
|---|---|---|
| 1-3 objects | 1 developer | Overhead of coordination exceeds benefit |
| 4-8 objects | 2-3 developers | Sweet spot for parallelism |
| 9+ objects | 3-4 developers | Max parallelism, watch for conflicts |

Document the partition clearly before spawning agents.

## Step 4: Spawn AL Developer Agents IN PARALLEL

Use the client's subagent launcher to spawn developer agents in parallel (`Agent` in Claude Code; the subagent task launcher in Copilot CLI). **Hard limit: 4 developer agents.** If the partition needs more, merge modules or run a second phase after the first finishes.

For each developer agent:
1. Read the full prompt from `al-developer-prompt.md` in this skill directory.
2. Include the complete prompt text in the agent's instructions.
3. Assign their specific module and files from the partition.
4. Provide the path to the solution plan: `.dev/<task-slug>/02-solution-plan.md`
5. Provide the path to project context: `.dev/project-context.md`
6. Reference coding standards from this plugin's `rules/` directory (or project overlay `profile-bc-prodware/rules/pwe-coding-guidelines.md` plus the `pwe-coding-*` topic files its index names for the task).
7. In Claude Code, pass `model: opus` for developers. In Copilot CLI, omit `model` on all delegations in this skill so `/subagents` preferences or session inheritance apply. Do not select or switch the session model.
8. With two or more developers: list the files each other module owns, and give each developer its own output folder for the build route (e.g. `.alBuilds/<module>`), so parallel compilations never write the same `.app`.
**Spawn all developer agents simultaneously** — do not wait for one to finish before starting another.

## Step 5: Monitor Development (Ongoing)

As developer agents work:
- **TDD gates:** When `.dev/<task-slug>/05-test-specification.md` exists, a developer ends its turn at each RED, GREEN and REFACTOR gate (`tdd-workflow.md` in the `test` skill). Ask through the main session's structured question tool, then send the answer to the same developer through the client (`SendMessage` in Claude Code; message the existing background agent in Copilot CLI). Use a resumable background agent for these steps; do not answer a gate yourself or replace it with a new agent.
- **Questions:** Answer tactical questions yourself (naming, file placement, minor design). Escalate strategic questions to the user (requirement ambiguity, architecture changes).
- **File conflicts:** If two developers attempt to modify the same file, intervene immediately. Reassign the conflicting work to one developer.
- **Naming consistency:** Verify that naming conventions are consistent across all developers (prefixes, affixes, casing).
- **Object ID usage:** Verify no duplicate object IDs across developers. Each developer should use IDs from their assigned range.

When every developer has reported (two or more developers):
1. **Integration compile:** compile the whole app once through the build route. Assign each error to the developer who owns the file and message that same developer through the client. Repeat until clean; after 2 rounds without progress, escalate to the user. Developers only fix their own files while running in parallel, so this is where cross-module errors are resolved.
2. **Project context:** merge the reports' "Context Updates" into `.dev/project-context.md` yourself, once. Keep what future tasks need (patterns, conventions); drop per-task object inventories. Developers do not edit this file.
   **Decisions are not context.** A choice between viable alternatives, with a reason the code does not show, goes to the decision log, not to `project-context.md`. Collect those (from the reports and from what you settled yourself, including plan deviations) as decision proposals for Step 11.

With a single developer, it compiles its own work as usual; still merge its "Context Updates" yourself.

## Step 6: Spawn Reviewers — Dual-Axis Review (Spec Compliance vs Technical Standards)

When all development is complete, review proceeds along **two orthogonal axes** that must NOT be blended or averaged:

### Axis 1: Spec Compliance (Functional Verification)
- **Question:** Does the code do what was actually requested?
- **Source of truth:** `.dev/<task-slug>/01-requirements.md` (and originating work item / acceptance criteria).
- **Checklist:**
  - [ ] Every user story and acceptance criterion from `01-requirements.md` has a working implementation.
  - [ ] No unauthorized scope creep or extraneous changes beyond the requirement.
  - [ ] Business logic edge cases specified in requirements are handled.
- **A zero-context reviewer gives the first verdict on this axis, not you.** You partitioned the work, answered the developers' questions and know the plan, so you read the diff expecting what you planned. Spawn one fresh `al-reviewer` agent (`subagent_type: profile-al-development:al-reviewer`, not a fork), at the same time as the Axis 2 reviewers. Give it only `01-requirements.md` (plus the work item's acceptance criteria, if any) and the list of changed files. **Do not pass the solution plan, the developer reports or your notes:** the plan's reading of the requirement is exactly what this reviewer must not inherit.
- It returns, for each acceptance criterion: met / not met / not verifiable, with `File:Line`; and every change that maps to no requirement.

### Axis 2: Technical Standards (Engineering Quality)
- **Question:** Is the code built right according to BC/AL platform best practices?
- **Source of truth:** AL rules (this plugin's `rules/al-*.md`, plus the project overlay's coding guidelines when one is installed — e.g. `profile-bc-prodware/rules/pwe-coding-guidelines.md` and every `pwe-coding-*` topic file whose index row matches the diff) and platform standards.
- 4 specialist reviewer agents are spawned simultaneously using the **Agent tool**:
  1. **Security Reviewer**
  2. **AL Expert Reviewer**
  3. **Performance Reviewer**
  4. **Test Coverage Reviewer**

For Axis 2:
1. Read the reviewer prompts from `reviewer-prompts.md` in this skill directory.
2. Collect the list of ALL AL files created by all developers.
3. Each reviewer gets **Rules for All Reviewers** and their specific section from `reviewer-prompts.md`, the file list, and the solution plan for context.
4. In Claude Code, pass `model: sonnet` for all reviewers on both axes. In Copilot CLI, omit `model`.
5. Spawn every reviewer, on both axes, as `subagent_type: profile-al-development:al-reviewer`. That agent has no edit tools: a reviewer never changes the code it reviews, and its findings go back to the developer agents (Step 7). If that agent type is not available, use a general-purpose agent and add to its prompt: "Do not edit or create files; report every change as a finding."

**Spawn all 4 technical reviewers simultaneously.**

## Step 7: Review Findings and Manage Iteration

When all review outputs are collected:

1. **Verify Axis 1 (Spec Compliance) first:**
   - Check the zero-context verdicts against the diff. To overturn a "not met", cite the code that meets the criterion; the plan's intent does not count. Treat "not verifiable" as a finding: either the requirement or the code is unclear.
   - If any requirement from `01-requirements.md` is missing, incomplete, or incorrectly implemented, this is automatically **CRITICAL**.
   - **Rule:** A clean pass on Axis 2 (Technical Standards) can NEVER override a failure in Axis 1 (Spec Compliance). Code that follows every AL convention but implements the wrong thing is REJECTED.
2. **Verify Evidence on Axis 2 (Technical Standards):**
   - Validate that each finding cites an exact file and line number and demonstrates why it is wrong before accepting it as an issue. Discard unverified or hallucinated findings. A HIGH or CRITICAL finding without a cited rule, Microsoft Learn article, compiler/analyzer diagnostic or verified `File:Line` trace is downgraded to MINOR and marked as opinion.
3. **Categorize verified Axis 2 findings:**
   - **CRITICAL** — Must fix. Security vulnerability, data corruption risk, design flaw that breaks functionality.
   - **HIGH** — Should fix. Performance issue, DRY violation, missing error handling, poor pattern usage.
   - **MINOR** — Nice to have. Documentation gaps, naming style preferences, minor readability improvements.
4. **If CRITICAL issues exist in either axis:**
   - Assign fixes to the appropriate developer agent(s).
   - After fixes, re-verify the affected axis until no CRITICAL issues remain.
   - Do NOT present to the user until critical issues are resolved.
5. **If only HIGH/MINOR issues remain:**
   - Document them for user decision.
6. Use the feedback resolution protocol from `feedback-resolution.md` to disposition all findings.

## Step 8: Write Code Review Report

Write `.dev/<task-slug>/03-code-review.md` with YOUR synthesis (not a copy-paste of reviewer output):

```markdown
# Code Review Report: <task-slug>

## Implementation Summary
- Objects created (count by type)
- Key design decisions made during implementation
- Any deviations from the solution plan (with reasoning)

## Review Process
- Number of developers: N
- Review iterations: N
- Reviewers: Spec Compliance (zero-context reviewer, verified by Manager), Security, AL Expert, Performance, Test Coverage

## Dual-Axis Review Verdict

### Axis 1: Spec Compliance (01-requirements.md)
- **Status:** PASSED / FAILED / PARTIAL
- **Requirements Coverage:**
  - [x] Requirement 1: <Implemented in Object X>
  - [x] Requirement 2: <Implemented in Object Y>
- **Scope Creep Check:** CLEAN (no extraneous changes)

### Axis 2: Technical Standards (Specialist Consensus)
- **Security:** APPROVED / CONCERNS
- **AL Expert:** APPROVED / CONCERNS
- **Performance:** APPROVED / CONCERNS
- **Test Coverage:** APPROVED / CONCERNS

## Critical Issues Found and Fixed
| # | Axis | Issue | Reviewer | Fix Applied |
|---|------|-------|----------|-------------|
| 1 | ...  | ...   | ...      | ...         |

## Issues for User Decision
| # | Axis | Issue | Severity | Reviewer | Recommendation |
|---|------|-------|----------|----------|----------------|
| 1 | ...  | ...   | HIGH/MINOR | ...    | ...            |

## Recommendation
<Your synthesized recommendation to the user>
```

## Step 9: Compilation Check

- Compile through the project's build route (`build-tools` skill; under `profile-bc-prodware`, `/al-compile <extension> --report-only`, which reports errors without fixing them).
- If compilation fails, assign fixes to the appropriate developer and re-verify.
- Do not present to the user until compilation is clean.

## Step 10: Retrospective

Record what this run teaches the next one. You do this yourself, with no extra agent, from what you already hold: the reviewer outputs, your dispositions, the developer reports and the iteration counts. It takes one file and one command.

1. **Append `## Retrospective` to `03-code-review.md`:** at most five lines. What cost an extra iteration, which context a developer lacked, which finding a rule should have prevented. Write "Nothing to record" when that is the truth.
2. **Write `.dev/<task-slug>/06-retrospective.json`** with the Write tool:
   ```json
   {
     "task": "<task-slug>",
     "entries": [
       { "kind": "finding", "axis": 2, "reviewer": "performance", "severity": "HIGH",
         "topic": "setloadfields-missing", "cite": "al-data-access.md#setloadfields",
         "disposition": "fixed", "note": "Read-only loop over a large table without SetLoadFields" },
       { "kind": "process", "signal": "context_gap", "topic": "dimension-set-pattern",
         "value": "two developers asked how dimensions are propagated", "note": "" }
     ]
   }
   ```
   - **One `finding` per distinct pattern**, not per occurrence: five objects missing `SetLoadFields` are one entry. Include every CRITICAL and HIGH finding of either axis, and MINOR only when you deferred it or left it for the user.
   - **Discarded findings count too:** a finding you rejected for lack of evidence is recorded with `"disposition": "discarded"`; it is how noisy reviewer prompts get fixed.
   - Fields: `axis` 1 (spec, `reviewer: "spec"`) or 2; `reviewer` one of `spec`, `security`, `al-expert`, `performance`, `test-coverage`; `severity` `CRITICAL`/`HIGH`/`MINOR`; `disposition` one of `fixed`, `deferred`, `rejected`, `discarded`, `user-decision`; `topic` a stable kebab-case name for the pattern, the same across tasks. Before naming one, list the topics already recorded with `node "${CLAUDE_SKILL_DIR}/scripts/learnings-append.js" --topics` and reuse the one that fits: recurrence is only detected when the topic matches.
   - `cite` names where the rule lives, never where the defect was: the active rule file and section (`al-data-access.md#setloadfields`, or the overlay's file when one is installed), analyzer code (`AA0139`), a Microsoft Learn URL, or `no-rule` when nothing covers it.
   - **`process` entries only when abnormal:** `review_iterations` or `integration_compile_rounds` of 2 or more (`value`: the count), each `context_gap` (a question a developer had to ask that `project-context.md` or the rules should have answered), each `plan_deviation`.
   - **Generic text only.** The log is machine-wide and shared across customer workspaces: no code, file names, `File:Line`, paths, customer or person names, e-mail addresses. Describe the pattern, not the instance. The script rejects entries that break this and says which field to rewrite.
   - An empty `entries` array is valid: write it when the run had nothing to learn.
3. **Append to the learnings log:**
   ```bash
   node "${CLAUDE_SKILL_DIR}/scripts/learnings-append.js" ".dev/<task-slug>/06-retrospective.json"
   ```
   If it rejects entries, fix the fields it names and run it again. Re-running after a later iteration is safe: entries already recorded for this task are skipped.

The log is read by the project overlay's learnings command (`/pwe-learnings` under `profile-bc-prodware`), which turns the patterns that recur across tasks into rule, prompt or template changes. Without an overlay the log still accumulates; nothing else reads it.

## Step 11: Present to User

Use **AskUserQuestion** to present the results:

> **Development Complete: <task name>**
>
> <Brief summary of what was built>
>
> **Objects created:** <count>
> **Review status:** <All clear / N issues for your decision>
> **Compilation:** <Clean / Issues>
> **Evidence:** <exact build/test command run + its decisive output line>
> **Decisions taken without instruction:** <defaults, scope, interpretation — or "none">
> **Not verified:** <what build and review did not prove: runtime behaviour, tests not run, upgrade, permissions…>
> **Decisions to record:** <one line per proposal from Step 5 — or "none">
>
> <If issues for decision, list them briefly>
>
> **Options:**
> - **Approve** — Accept the implementation as-is
> - **Review Issues** — Walk through the HIGH/MINOR findings together
> - **Fix Issues First** — I'll fix the remaining HIGH issues before proceeding
> - **Refine** — Provide additional direction for changes
> - **Stop** — Halt work on this task

After **Approve**, if there are decision proposals, hand them to the project's decision log: the overlay's command when one is installed (`/pwe-decision` under `profile-bc-prodware`, which asks once for all of them), otherwise append the ones the user accepts to `DECISIONS.md` at the root of the affected app (entry: ID, status and date, decision, reason, rejected alternatives, origin). Never record a decision the user has not accepted.

## Key Rules

1. **NEVER implement code yourself.** You are the manager. Developers write code, reviewers review it.
2. **Review agent output critically.** Do not rubber-stamp. Read what developers produced, verify it matches the plan, check that reviewers actually found real issues.
3. **Present only synthesized, quality-checked code.** The user should receive a polished result, not raw agent output.
4. **Maintain the task workspace.** All artifacts go in `.dev/<task-slug>/`.
5. **Escalate, don't guess.** If you are unsure about a requirement or design decision, ask the user.
