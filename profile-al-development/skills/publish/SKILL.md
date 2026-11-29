---
name: publish
description: Deploy the compiled AL app to a Business Central server using bc-publish. Requires .bcconfig.json configuration.
disable-model-invocation: true
---

# /publish — Deploy to BC Server

## Tool Reference

```
!bc-publish --help
```

## Project route first

If the active project or overlay plugin defines its own publish route, use it instead of this
skill: under `profile-bc-prodware`, `/pwe-publish` (AL CLI `al publishapp`, targets from the
`.code-workspace` launch configurations). Use `bc-publish` only when it is installed.

## Behavior

1. Check prerequisites: `.app` file exists (if not, suggest the project's build route — `/al-compile` under `profile-bc-prodware`; see the `build-tools` skill), `.bcconfig.json` exists (suggest `bc-publish --init` if not)
2. Parse `$ARGUMENTS` and pass through to `bc-publish`
3. Run `bc-publish`

## Handling Results

- **Success:** Report server/instance. Suggest `/run-tests` as next step.
- **Connection failure:** Show connection details from `.bcconfig.json`, suggest checking BC service status.
- **Schema conflict:** Suggest setting `"schemaUpdateMode": "synchronize"` in `.bcconfig.json`.
