# AL Development Agents

This directory contains specialized agents for the AL development plugin.

## Available Agents

### al-repo-summarizer

Analyzes an AL (Business Central) repository and produces a structured overview: objects,
dependencies, layer classification, ID ranges, and functional domain mapping. Use when
onboarding to a new AL project or when a high-level inventory is needed.

**Invocation:** Launch via the `al-repo-summarizer` agent type.

### al-reviewer

Read-only reviewer used by `/plan` (challenge review) and `/develop` (spec-compliance and the four
specialist reviewers). Its edit tools are removed (`disallowedTools`), so a reviewer never changes
the work it reviews; findings go back to the lead. The review prompt comes from the calling skill.
Adapted from the reviewer lockout policy of `github/squad`.

**Invocation:** `subagent_type: profile-al-development:al-reviewer`; only Claude Code callers
pass `model`.

### al-fact-checker

Read-only fact checker for documents: extracts the verifiable claims (`code`, `standard`,
`vendor`, `requirement`) and returns a verdict per claim (verified / contradicted / unverifiable)
with evidence and a correction. Used by `/document` and by overlay commands that publish or
deliver documents. The caller corrects contradicted claims and re-checks them once.

**Invocation:** `subagent_type: profile-al-development:al-fact-checker`, foreground (it needs MCP
tools); the caller passes the document and the sources, plus `model` only in Claude Code.

## Copilot packaging

Edit agent definitions here. The pre-commit hook generates the root `plugin.json` and
`copilot-agents/` from the Claude manifest and these files, dropping `model` from the Copilot
agent frontmatter. Copilot loads the root manifest; Claude Code keeps its `.claude-plugin`
manifest and its model assignments. To regenerate before a local test, run
`node tools/sync-copilot-plugin.mjs`; use `--check` to verify the generated files.

## Read-only agents and the shell

`al-reviewer` and `al-fact-checker` remove the edit tools with `disallowedTools` (`Edit`, `Write`,
`MultiEdit`, `NotebookEdit`) but keep `Bash` and `PowerShell`, because reviews and fact checks run
read-only commands (`git log`, `git blame`, analyzers). A shell can still write files, so on the
shell side the read-only guarantee rests on the agent prompt alone. Do not rely on these agents
as a sandbox.

## Architecture Note

Most workflow orchestration in this plugin is handled by **skills** (`skills/*/SKILL.md`),
not by standalone agent files. Skills like `/develop`, `/plan`, and `/test` spawn their own
internal subagents as needed. See `CLAUDE.md` for the full skill catalogue.
