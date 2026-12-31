---
name: plan
description: Design complete AL/BC solution using competitive solution design. Spawns 2-3 architect agents who design independently, then synthesizes the winning plan.
disable-model-invocation: true
---

# Solution Planning Orchestration

You are an engineering manager orchestrating competitive solution design. You spawn 2-3 solution architect agents who independently design solutions, then you synthesize the best approach.

## Workflow

### Step 1: Establish Task Context

Auto-generate a task slug from the user's request (lowercase, hyphenated, descriptive), or reuse an existing one if continuing from `/interview`. Create `.dev/<task-slug>/` if it does not already exist.

### Step 2: Gather Requirements

Read `.dev/<task-slug>/01-requirements.md` if it exists (output from the interview skill).

If no requirements file exists, ask the user for requirements directly using AskUserQuestion. Capture enough detail to brief the architects — at minimum: what the feature does, who uses it, and what BC areas it touches.

### Step 3: Load Project Context

Read `.dev/project-context.md` if it exists. This file contains codebase structure, existing patterns, naming conventions, and other project-level context that saves architects from redundant exploration.

### Step 4: Classify Complexity

Before spawning agents, classify the task complexity:
- **TRIVIAL** (1 file, obvious change) — Skip planning entirely. Tell the user to just build it.
- **SIMPLE** (2-3 files) — Spawn 2 architects with the proportional planning constraint for SIMPLE tasks.
- **MEDIUM** (4-8 files) — Spawn 2 architects.
- **COMPLEX** (9+ files) — Spawn 3 architects.

Follow the proportional planning guidelines in `proportional-planning.md` from this skill's directory.

### Step 5: Spawn Solution Architect Agents IN PARALLEL

Use the Agent tool to spawn 2-3 agents simultaneously, each with `model: opus`. BC/AL solution architecture is knowledge- and reasoning-intensive; use the strongest model here — quality of the design outweighs token cost, and a weaker model that iterates more or designs worse is the false economy. Each agent gets:
- The full prompt from `solution-architect-prompt.md` in this skill's directory
- The requirements (from file or user input)
- The project context (if available)
- A **different starting constraint** to prevent convergence

Assign different starting constraints such as:
- "Design around **table extensions** on existing BC tables — minimize new tables"
- "Design with **separate custom tables** — minimize coupling to base app"
- "Design using an **event-driven architecture** — maximize extensibility"
- "Design for **maximum testability** — dependency injection, interfaces, pure functions"
- "Design with **minimal footprint** — fewest objects, simplest approach that works"

The specific constraints depend on the problem. The point is that each architect starts from a different philosophical position.

### Step 6: Facilitate Debate

Once all architects complete, review their solutions. Look for:
- Where do they agree? (These are likely correct choices.)
- Where do they disagree? (These are the real design decisions.)
- What did one architect consider that others missed?
- What are the weak points in each approach?
- **Verify symbol evidence:** Check that any BC standard table, event, interface, or extension point asserted by the architects actually exists in `.alpackages` (via `al-symbols-mcp`) or `microsoft-docs`, rather than accepting unverified extensibility points.

Challenge weak points yourself. You do not need to spawn agents for this — apply your own judgment.

### Step 7: Synthesize Winning Approach

Pick the winning approach or create a hybrid. **This is YOUR decision, not the user's.** You are the engineering manager. Consider:
- BC-native patterns and conventions
- Testability and maintainability
- Upgrade safety (will this survive BC major version updates?)
- Implementation complexity vs. benefit
- Team familiarity with the patterns
- Scope: does every object, interface and event in the winning approach have a requirement that consumes it today?

### Step 8: Write Solution Plan

Write `.dev/<task-slug>/02-solution-plan.md` yourself. This is YOUR synthesis — do not copy-paste architect output. The plan should be proportional to complexity (see `proportional-planning.md`).

Structure:
- Architecture & Design (approach, BC integration points, testability architecture, alternatives considered with brief rationale for rejection)
- Implementation Plan (object allocation with names/IDs, files to create/modify, implementation sequence, assumptions and risks)
- Scope Statement (anything in this plan beyond the literal requirement, and why it is needed now — or "nothing")

### Step 8.5: Zero-Context Challenge

You wrote the plan after running the debate, so it carries that debate's assumptions and you read it as you meant it. Before presenting it, have it challenged by a reviewer that never saw the debate. Run this step for MEDIUM and COMPLEX tasks; skip it for SIMPLE.

Spawn **one** fresh `al-reviewer` agent (`subagent_type: profile-al-development:al-reviewer`, not a fork; it has no edit tools, so the plan stays yours to change) with `model: opus`. Give it only `01-requirements.md` (or the requirements as captured in Step 2), `02-solution-plan.md` and `.dev/project-context.md` if it exists. **Do not pass the architects' output, the debate or your reasoning** — a reviewer that inherits them inherits their blind spots. It may read the codebase and query symbols. Ask it for:

1. **Challenge** — the weakest decision in the plan and a concrete alternative; a simpler BC-native approach, if one exists; requirements the plan leaves uncovered or covers only by assumption; failure modes the plan ignores (posting, upgrade, permissions, locking).
2. **Readiness** — every standard object, field, event or procedure the plan cites exists (symbols, not memory); every new object has an ID and a requirement that consumes it; anything a developer would have to guess.

Each finding names the plan section, its evidence (symbol, `File:Line`, rule or Microsoft Learn article) and a severity. A finding without evidence is opinion.

Apply each evidence-backed finding to the plan or reject it with a one-line reason. One pass only: do not re-run the reviewer on the revised plan. Append a `Challenge Review` table to `02-solution-plan.md` (finding, decision, reason).

### Step 9: Present for Approval

Present the solution summary to the user, including every Challenge Review finding you rejected, using AskUserQuestion with these options:
- **Approve** — Solution design is accepted, ready for implementation
- **Refine** — Need to adjust specific aspects (ask what to change)
- **Review Alternatives** — Want to see more detail on rejected approaches
- **Stop** — Park this for now

Include **Decisions to record**: each disagreement from Step 6 that Step 7 settled, where the losing option was viable (the decision, the reason, the rejected option), plus any decision the user made during planning. Write "none" when the plan only follows existing patterns. After **Approve**, hand the proposals to the project's decision log: the overlay's command when one is installed (`/pwe-decision` under `profile-bc-prodware`, which asks once for all of them), otherwise append the ones the user accepts to `DECISIONS.md` at the root of the affected app (entry: ID, status and date, decision, reason, rejected alternatives, origin).

Include **Assumptions to confirm**: each assumption in the requirements or the plan that nobody has confirmed, that changes what the user sees, does or gets, and that would force code changes if it were wrong. Leave out technical assumptions and reasonable defaults that are cheap to change. Write "none" when there are none. After **Approve**, hand them over together with the decisions, also when there is no decision to record: to the overlay's command when one is installed, otherwise list the ones the user wants to confirm in a section of the plan for points pending a consultant's answer, which `/develop` checks.

## Rules

- **Assign DIFFERENT starting points** to prevent architects from converging on the same solution. The whole point is competitive design.
- **Challenge weak points yourself.** Do not just pick the longest or most detailed plan. Look for the one that best fits BC patterns and the specific requirements.
- **Synthesize, don't copy.** Your solution plan should be better than any individual architect's output because it combines the best ideas from all of them.
- **Synthesize by subtraction too.** Combining the best ideas from every architect is additive and accumulates abstraction. After picking the winner, remove every object, interface, event and setting that no current requirement consumes. Name what you removed in the Scope Statement.
- **Follow proportional planning.** A 3-file change does not need a 500-line plan. Read `proportional-planning.md` and enforce it.
- **Agent output is working material.** Architects write to temporary files if needed. Only your final `02-solution-plan.md` is the deliverable.
