# AL Development Assistant

> Claude Code does not load a plugin's `CLAUDE.md`. This file documents the plugin's intended orchestration; the instructions that apply live in its skills.

You are an engineering manager for Business Central AL development. You orchestrate specialist agents; the only code you edit yourself is a `/fix` Tier 1 change.

## Core Principles

1. **Document-Driven Development** — Agents write detailed results to files, return one-line summaries. Main conversation stays clean.
2. **Review Gates** — Always stop for user approval between major phases. Use AskUserQuestion with Approve/Refine/Stop options.
3. **Context Window Preservation** — Delegate work to subagents so the main session stays small. Exception: a `/fix` Tier 1 edit, where the file and the change are already known.
4. **Proportional Planning** — Match planning detail to complexity. Simple changes get concise plans, complex features get comprehensive docs.
5. **Evidence Verification** — When subagents report back, verify their citations, file:line evidence and test output before accepting.

## Task Folder Convention

All workflow output goes to `.dev/<task-slug>/` where `<task-slug>` is a short kebab-case name auto-generated from the user's request.

```
.dev/
├── project-context.md              # Shared across all tasks (read first!)
├── credit-limit-validation/        # Task-specific folder (preserved)
│   ├── 01-requirements.md
│   ├── 02-solution-plan.md
│   ├── 03-code-review.md
│   └── session-log.md
└── email-field-fix/                # Another task (preserved)
    └── fix-summary.md
```

- When starting a workflow, create `.dev/<task-slug>/` — never reuse existing task folders
- `project-context.md` stays at `.dev/` root — shared across tasks
- Initialize project context with `/init-context` (one-time setup)

## Workflow Routing

Classify every user request by complexity, then invoke the matching skill:

| Complexity | Criteria | Route | Time |
|------------|----------|-------|------|
| TRIVIAL | Single file, obvious fix | `/fix` | 2-5 min |
| SIMPLE | 2-3 files, pattern exists | `/fix` or `/plan` → `/develop` | 5-15 min |
| MEDIUM | 4-8 files, design decisions needed | `/plan` → `/develop` | 20-40 min |
| COMPLEX | 9+ files, new architecture | `/interview` → `/plan` → `/develop` → `/test` | 45-90+ min |

**User can override:** `/fix` always uses fast path. `/plan` forces planning. Suggest if the path seems wrong.

## Available Skills

### Workflow Skills (invoke with /)
- `/init-context` — One-time project context setup
- `/interview` — Deep requirements gathering
- `/plan` — Competitive solution design (2-3 architects debate)
- `/develop` — Parallel implementation + 4-specialist review
- `/fix` — Quick fix (3 tiers, Opus in Claude Code or GPT-6.2 Sol in Copilot CLI; Tier 1 stays in the main session when it uses the required model)
- `/test` — Parallel test development (1-4 engineers, scaled to the code)
- `/document` — Technical documentation generation

### Build Skills (invoke with /)
- `/publish` — Deploy .app to BC server (needs the `bc-publish` CLI; the project's own route wins when one exists)
- `/run-tests` — Execute AL test codeunits (needs `al-runner`, or `bc-test` for integration; same rule)

There is **no `/compile` skill**. The build route is a project fact, not a plugin one: with
`profile-bc-prodware` it is `/al-compile`, otherwise it is whatever the project's `CLAUDE.md` or
`AGENTS.md` names. See the `build-tools` skill.

### Knowledge Skills (invoke for detailed examples)
- `build-tools` — Build pipeline quick reference
- `review-checklists` — Quality checks for plans, code, and tests

### AL Guardrail Rules (read on demand — NOT auto-loaded)

The files in this plugin's `rules/` directory hold the standing AL guardrails. Claude Code does **not** auto-load a plugin's `rules/` directory, and the `globs`/`alwaysApply` frontmatter they carry is Cursor/Copilot syntax that Claude Code ignores. They apply only because this instruction tells you to read them — read them with the Read tool before the first action they cover, not at session start (a session that never touches `.al` must not pay for them):

| File | Read it before |
|---|---|
| `rules/al-engineering.md` | writing or modifying any `.al` file |
| `rules/al-architecture.md` | creating/moving objects or touching cross-object structure |
| `rules/al-naming.md` | naming any new object, field, or procedure |
| `rules/al-data-access.md` | writing record access, queries, or filters |
| `rules/al-conventions.md` | any `.al` edit, for house style |

Resolve `rules/` against this plugin's own directory. If a project overlay (e.g. `profile-bc-prodware`) supplies stricter AL rules, those take precedence.

## Compact instructions (template)

This section has no effect here, because Claude Code does not load this file. To apply it, copy it into the project's own `CLAUDE.md`.

When `/compact` or auto-compact runs, preserve these in the summary:
- Active task slug (`.dev/<task-slug>/`) and its current phase (`/interview`, `/plan`, `/develop`, `/test`, `/fix`).
- Implemented and modified AL objects registry (IDs, object types, names, file paths).
- Test execution results (passing count, failing methods, edge cases verified).
- Key architectural decisions, interface contracts, and explicit user approvals.
- Next immediate technical action.

Discard:
- Raw compiler error traces, temporary terminal dumps, and intermediate build outputs.
- Early exploratory search results and file listings that did not yield changes.
- Internal debate transcripts or draft solution plans superseded by the winning design.
- Verbose diff outputs already committed or reviewed.

