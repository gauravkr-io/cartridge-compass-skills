# Team context format, version 1

## Files

| File | Purpose | Tracked in Git |
|---|---|---|
| `README.md` | The rules, for any agent or developer who opens the folder | Yes |
| `PROJECT-CONTEXT.md` | Compact, lasting facts. Under 150 lines | Yes |
| `ENGINEERING-LOG.md` | One entry per meaningful completed task, appended at the end | Yes |
| `.context-config.json` | Format name and version, file names, size limits | Yes |
| `.gitattributes` | Merges the log by keeping both sides when two developers append together | Yes |
| `compass.context.local.json` in the project root | This developer's choice: enabled, folder, display name | No. Keep it out of Git |

Why two content files and not one file per task: the folder stays at five small files however long the project runs, and an agent reads an index line per entry instead of opening files.

## Entry

```markdown
### 2026-12-11 | CC-1042 | Payment retry handling
- Developer: Gaurav
- Status: Completed
- Scope: sfcc-storefront, int_payment
- Why: Duplicate payment attempts happened when a customer retried.
- What: The payment service checks the transaction state before starting another attempt.
- Impact: Payment service and the checkout flow.
- Keep: The transaction state check must stay before any retry.
- Related: CC-0988
- Follow-up: Add the same check to the saved-card flow.
```

| Line | Required | Notes |
|---|---|---|
| Heading | Yes | `### date \| ticket \| title`. Use `no-ticket` when there is none |
| Developer | Yes | The person who did the work. Checked against commit history and confirmed by the developer. Never an AI tool, never a name taken from saved settings alone |
| Status | Yes | `Completed` for a new entry. Later `Superseded by <ref>` or `Reverted`, with approval |
| Why, What | Yes | One line each |
| Scope or Impact | Recommended | Repositories, cartridges, services. Makes the entry findable |
| Keep | Optional | The constraint another developer must not break |
| Related, Supersedes, Follow-up | Optional | `Supersedes: CC-0950` marks the older entry as replaced in searches |

Each line is one line. A continuation may be indented two spaces. An entry is about 12 lines and never more than 28. No code blocks.

Use the ticket ID the team uses, for example from Jira. Never invent one.

## Naming the developer

The name comes from three sources that must be compared and then confirmed by the developer.

| Source | Role |
|---|---|
| The configured display name in `compass.context.local.json` | What the developer chose to be called |
| Commit history, from `context authors` | Evidence of who committed work for the ticket or the files |
| `git config user.name`, shown by `context authors` | An identity the developer may approve using. Never used automatically |

`context check --entry` also searches history for the ticket and warns when no commit author matches the name in the entry. Commit authorship is evidence and is not the same as who did the work. Pairing, reviews and commits made for a colleague are normal, so a mismatch is a question for the developer and never a block. Emails are never printed.

## Reading

`context find <terms>` ranks entries by ticket match, heading, scope and impact, then body. It reports superseded and reverted entries and says when an entry is over a year old. An entry is evidence of a past decision. The code is the current truth.

## Concurrent updates

Entries are appended at the end of the log. With `ENGINEERING-LOG.md merge=union` in `.gitattributes`, Git keeps both sides when two branches append, with no conflict. The blank line between entries can be lost in the merge, so entries are separated by their `###` heading and not by blank lines.

Union merge cannot tell a duplicate from a second entry. `context check` reports duplicate entries and conflict markers after a merge. Edits to an existing entry, and `PROJECT-CONTEXT.md`, merge normally, so Git reports a real conflict. Resolve it with the developer. Never pick a side silently.

## Consolidation

When the log passes its limit, `context check` warns. With the developer's approval, replace the oldest entries with a section like this at the end of the log:

```markdown
## Archived summary
- 2026 Q1, payments: CC-0901 retry limits, CC-0950 saved-card tokens (Gaurav, Priya). Kept: tokens are never logged.
```

Keep ticket IDs, developer names and the lasting constraint. Git history still holds the full text. Do this in its own commit.

## Version

`.context-config.json` has `version`. This release reads and writes version 1.

- A newer version: read only. Update Cartridge Compass first.
- An older version: still readable. Migrate only with the developer's approval, in its own change, and never rewrite history.

## Reusing a folder the team already has

| What is there | What to do |
|---|---|
| A folder in this format | Use it as is, after the developer agrees |
| Notes in another format, such as sprint notes or decision records | Read them as background. Do not edit them. Put the Cartridge Compass files in a subfolder or a new sibling folder the developer chooses, or write entries in the team's own format if the developer prefers |
| Files named `PROJECT-CONTEXT.md` or `ENGINEERING-LOG.md` that are not in this format | Never overwrite. Choose another location |

## One folder or several

Use one folder for the whole project. Put its path in each developer's local settings. Use `Scope` to say which repository or cartridge an entry applies to. Use a second folder only when repositories belong to different teams that do not share a Git remote.
