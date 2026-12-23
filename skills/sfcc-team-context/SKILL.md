---
name: sfcc-team-context
description: Optional shared team memory for a Salesforce B2C Commerce (SFCC) project. A small, Git-shared engineering context that records why work was done, so each developer's agent understands earlier decisions, features and constraints. Finds or creates the context folder with the developer's approval, reads the relevant entries before a task, and after a finished task proposes one compact entry for the developer to approve. Writes nothing without approval. Use when the user asks to set up, read, update or turn off team context, shared context, an engineering log or AI-context, and when compass.context.local.json in the project root has "enabled" set to true. Otherwise do nothing and do not mention it.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.1"
---

# Shared team context

The code tells an agent what was built. This records why. It is a few small Markdown files in Git, written only with the developer's approval. It is off unless the developer turned it on.

## Is it on?

This skill bundles `scripts/compass.mjs`. It needs Node.js 18 or newer, has no dependencies, never writes files, never reads `dw.json` or other credential files and never contacts an instance. `<skill>` below is the folder that contains this SKILL.md. Run from the project root:

```bash
node <skill>/scripts/compass.mjs context status --root .
```

If it says team context is not enabled, stop. Say nothing about team context and do not offer it, unless the user asked about it. If it is on, it prints the folder, the developer's name, the format version and any warnings. Report errors and warnings that affect the task.

## Rules that never bend

- Reading is free. Writing needs the developer's approval of the exact text, and only after the task is finished.
- Never commit, push, create a branch or run `git init`. The developer reviews the diff and commits it with the code.
- Never overwrite or restructure an existing file or folder. Never change another developer's entry without approval.
- Never store secrets, customer data, code blocks, conversations or file-by-file change lists.
- Never invent a developer name or a ticket ID.
- Never name a developer from saved settings alone. Check the commit history first, then confirm the name with the developer.
- If the format version is newer than this tool supports, read only.

## Before a task: read

1. Run `context status`. Stop here if it is not enabled.
2. Search with the terms of the task, such as a ticket ID, feature, cartridge or route:

   ```bash
   node <skill>/scripts/compass.mjs context find payment retry CC-1042 --root .
   ```

   `context list` prints one index line per entry. Read `PROJECT-CONTEXT.md` when the task touches architecture or a shared convention. Do not load the whole log.
3. When you tell the user who built something, check the history of those files instead of repeating the entry: `context authors --paths <files>`. The entry records intent, the history records commits.
4. Treat entries as evidence of past decisions. Check them against the current code. Follow a newer or superseding entry. Take extra care with an entry the tool marks as old.
5. Mention team context only when it changes the plan, in one line, for example "Team context: CC-1042 requires the transaction check to stay before any retry."

## After a task: propose

Only when the task is finished, validated, and the developer has seen the result. If it is unfinished, abandoned or unsuccessful, record nothing and say so only if asked.

Is it worth recording? Yes for a non-obvious decision, a root cause that was hard to find, a business rule, a platform workaround, a payment or security decision, a new dependency between repositories, an upgrade or a lasting constraint. No for renames, formatting, small styling, typos, routine cleanup, or anything obvious from the code. If it is not worth recording, say nothing and do not ask.

1. Draft one entry in the format in [references/format.md](references/format.md).
2. Name the developer from evidence, not from saved settings alone:

   ```bash
   node <skill>/scripts/compass.mjs context authors --ticket CC-1042 --paths src/payment.js --root .
   ```

   It lists who committed work that mentions the ticket or touches those paths, read from Git history. Compare that with the configured name and the local Git identity. If the configured name matches a commit author, or the work is not committed yet, show the name with the evidence and ask the developer to confirm. If they differ, or no name is set, show the evidence and ask who did the work. Several people may be named. Offer the Git identity only as a choice. Commit authors are evidence, not proof, because someone may have committed for a colleague. The Developer line says who did the work.
3. Validate the draft before showing it. Pipe it in, nothing is written:

   ```bash
   node <skill>/scripts/compass.mjs context check --entry - --root . <<'ENTRY'
   ### 2026-12-11 | CC-1042 | Payment retry handling
   - Developer: Gaurav
   - Status: Completed
   - Why: ...
   - What: ...
   ENTRY
   ```

   Fix every error. Show warnings to the developer. A warning about a ticket that is already recorded means this may be an update. Propose a `Related:` or `Supersedes:` line, or a change to the old entry, instead of a duplicate. A warning that the commits for the ticket are by someone else means the name needs the developer's answer before you go on.
4. Show the full entry and ask: "Add this to the shared team context?" The developer can approve, reject, change it or remove details. Write only the version they approve.
5. On approval, add the entry at the end of the log file and run `context check` again. Tell the developer to review the diff and commit it with the code. On rejection, change nothing and do not ask about the same information again.

## Setup, only when asked

Ask: "Would you like to enable shared team context for this project?" If no, stop.

1. Run `context discover --root .`. It lists folders such as `AI-context` and `team-context` and what is in them. Do not judge relevance for the developer. Present the facts.
2. **Reuse a folder:** ask which one. A folder in this format can be used as is. A folder in another format is read as background and never edited. Offer a subfolder or sibling for the new files. Never overwrite a file that exists. See "Reusing a folder" in the format reference.
3. **Create a folder:** ask where. Offer the repositories from `overview`, or a path the developer gives. Recommend one folder for the whole project, inside a repository the team shares. Warn if the path is not inside a Git repository, because it would not be shared. Never create a repository.
4. Ask for the display name to use in entries.
5. Show the plan: each file to create, with its path. The templates are in `assets/`: `README.template.md`, `PROJECT-CONTEXT.template.md`, `ENGINEERING-LOG.template.md`, `context-config.template.json` and `gitattributes.template` (create it as `.gitattributes`). Create them only after the developer confirms.
6. Write the developer's local settings in the project root. Never commit this file. Suggest adding it to `.gitignore` and ask before editing that file:

   ```json
   { "enabled": true, "path": "AI-context", "developer": "Gaurav" }
   ```

   `path` is relative to this file, or absolute.
7. Offer to draft `PROJECT-CONTEXT.md` from verified facts (sfcc-orient). Show it first. Do not guess.
8. Run `context status` and `context check`, and report. To turn it off, set `"enabled": false` in the local settings after asking.

## Keeping it small

- `context check` warns when the log or project file passes its limit. Propose consolidating old entries as in the format reference, only with approval, never by deleting silently.
- After a Git merge, run `context check`. Report duplicate entries and conflict markers to the developer. Do not choose a side.
- Concurrent updates are normal. The log is appended at the end and merged with both sides kept.

If a skill named here is not installed, do that step yourself from its description and say so.
