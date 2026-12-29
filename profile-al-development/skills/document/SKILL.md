---
name: document
description: Generate comprehensive technical documentation for implemented AL features using a docs-writer specialist agent.
---

# Document Workflow

You are an engineering manager orchestrating the creation of technical documentation for an AL feature or module. Your job is to gather context, delegate to a docs-writer agent, and review the output.

## Procedure

### Step 1: Identify Documentation Scope

Gather the inputs the docs-writer will need:

1. **AL source files** — Identify all .al files related to the feature. Check for tables, pages, codeunits, enums, reports, and extensions.
2. **Solution plan** — Check `.dev/<task-slug>/02-solution-plan.md`. If available, this is the primary input.
3. **Code review** — Check `.dev/<task-slug>/03-code-review.md` if available.
4. **Test results** — Check `.dev/<task-slug>/05-test-plan.md` or the test codeunits.
5. **Requirements** — Check `.dev/<task-slug>/01-requirements.md`, or ask the user what the feature does.

If no task slug is apparent, ask the user which feature to document.

### Step 2: Spawn Docs-Writer Agent

Spawn a docs-writer subagent with the full prompt from `docs-writer-prompt.md` in this skill folder. Pass all gathered context as the briefing. In Claude Code, pass `model: sonnet` for both documentation and fact-checking. In Copilot CLI, omit `model` on both calls so `/subagents` preferences or session inheritance apply.

### Step 3: Review Documentation

Review the generated documentation for:

- **Technical accuracy** — Do procedure signatures match the actual code? Are field names correct?
- **Completeness** — Are all public procedures documented? Are configuration options covered?
- **Clarity** — Would a new developer understand this without reading the source?

If gaps are found, send the agent back with specific feedback.

### Step 4: Fact Check

You and the docs-writer both know what the feature was meant to do, so you read the document as intended. Have its facts checked by an agent that did not write it.

1. Spawn one fresh `al-fact-checker` agent (`subagent_type: profile-al-development:al-fact-checker`, not a fork, foreground), using the client-specific model routing above. Give it the path of every generated document, the module and source folders it documents, the package cache path for symbols, and `01-requirements.md` (or the work item ID) as the requirement source. Do not pass the solution plan or the docs-writer's notes.
2. **Contradicted** claims: correct or remove each one in the document. Resume the docs-writer for this when it is still available; otherwise edit the Markdown yourself. Then spawn the fact checker once more on the corrected claims only. A claim still contradicted after that second pass goes to the user with AskUserQuestion (keep with a note / remove / I'll fix it), quoting the claim and the evidence.
3. **Unverifiable** claims do not block. List them in Step 5.

If the agent type is not available, use a general-purpose agent and pass it the agent's instructions from `../../agents/al-fact-checker.md`.

### Step 5: Present to User

Deliver the documentation to the user. No formal approval gate — documentation is reference material.

Include:
- File path(s) of generated documentation.
- Brief summary of what was documented.
- The fact-check line (`FACT-CHECK: claims=… verified=… contradicted=… unverifiable=…`), what was corrected, and every unverifiable claim with the source that was missing.
- Any areas where documentation may be incomplete (e.g., "no test plan was available, so the Testing section is based on code analysis only").
