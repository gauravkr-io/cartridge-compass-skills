# Shared team context

An optional feature. It gives every developer's AI agent a small, shared record of why work was done, so the agent does not start each task blind to what the team already decided.

The code tells an agent what was built. Team context tells it why.

It is off until a developer turns it on. When it is off, nothing in Cartridge Compass changes and nothing mentions it.

## How it works

```text
Developer starts a task
  -> agent searches the shared context for the area
  -> agent does the task and validates it
  -> developer reviews the result
  -> agent checks commit history to confirm who did the work
  -> agent proposes ONE compact entry, but only if it is worth keeping
  -> developer approves, changes or rejects it
  -> only then is the entry written
  -> developer reviews the Git diff and commits it with the code
```

The agent never writes while working, never writes unapproved text, and never commits, pushes or creates a branch.

## Turn it on

Ask your agent: "Set up shared team context for this project." It asks before each step:

1. Whether you want it at all.
2. Which folder to use. It lists folders it found, such as `AI-context` or `team-context`, with facts about each. It never overwrites or restructures a folder you already have.
3. If none fits, where to create one: inside a repository you pick, or at a path you give. It warns if the path is outside Git. It never creates a repository.
4. The name to put in entries.
5. A plan listing every file it will create. Nothing is written until you confirm.

Then add this file to the project root, next to `compass.sites.json`. It is yours alone, so keep it out of Git:

```json
{ "enabled": true, "path": "AI-context", "developer": "Gaurav" }
```

Each developer on the team does this once, with their own name. The shared folder is the same for everyone.

## What is in the folder

```text
AI-context/
  README.md             the rules, for any agent or developer who opens the folder
  PROJECT-CONTEXT.md    lasting facts: conventions, cross-repository links, constraints
  ENGINEERING-LOG.md    one compact entry per meaningful completed task
  .context-config.json  format name and version, file names, size limits
  .gitattributes        keeps both sides when two developers append to the log together
```

Five small files, however long the project runs. Details and the entry format: `skills/sfcc-team-context/references/format.md`.

A typical entry:

```markdown
### 2026-12-11 | CC-1042 | Payment retry handling
- Developer: Gaurav
- Status: Completed
- Scope: sfcc-storefront, int_payment
- Why: Duplicate payment attempts happened when a customer retried.
- What: The payment service checks the transaction state before starting another attempt.
- Impact: Payment service and the checkout flow.
- Keep: The transaction state check must stay before any retry.
```

## What is worth recording

Worth it: a non-obvious decision, a root cause that was hard to find, a business rule, a platform workaround, a payment or security decision, a new dependency between repositories, an upgrade, a constraint other work must keep.

Not worth it: renames, formatting, small styling, typos, routine cleanup, anything obvious from the code. Never stored: secrets, customer data, code blocks, conversations, lists of changed files.

## Commands

The bundled script has a read-only `context` command. The agent uses it, and so can you.

| Command | Use |
|---|---|
| `context status` | Is it on, which folder, which developer, format version, warnings |
| `context discover` | Folders that could hold team context, with facts about each |
| `context list` | One index line per entry |
| `context find payment retry CC-1042` | The matching entries, ranked, with superseded and old ones marked |
| `context authors --ticket CC-1042 --paths src/payment.js` | Who committed work for that ticket or those files, from Git history. Names only |
| `context check` | Validate the folder after a merge, or before sharing |
| `context check --entry -` | Validate one proposed entry, piped in. Catches missing fields, secrets, duplicates |

The script never writes. The agent writes files with its normal edit tools, after you approve.

## Design decisions

| Decision | Why |
|---|---|
| One log file and one project file, not a file per task | A folder of hundreds of files cannot be navigated or kept small. An index line per entry can |
| Entries are bullet lines with a heading that carries date, ticket and title | Cheap to search, easy to review in a diff, hard to bloat |
| The script is read-only and the agent writes | Keeps the promise that the script never changes your project, and keeps approval in front of every write |
| Per-developer settings live in an untracked local file | Names and choices differ per developer and do not belong in a shared commit |
| `merge=union` for the log only | Two developers appending together get both entries with no conflict. Edits to existing entries and to the project file still conflict, which is what you want for edits |
| `check` reports duplicates and conflict markers | Union merge cannot tell a duplicate from a new entry, so a check does |
| A format version in `.context-config.json` | A newer version is read only. An older one is migrated only with approval |
| The developer name is checked against commit history, then confirmed | Saved settings can be stale or wrong, and a shared record should not carry a wrong name. History is evidence, not proof, so a person decides |
| One folder for the whole project, with a `Scope` line | One place to look. Separate folders only when teams do not share a remote |
| Existing folders are read, never rewritten | Teams keep their sprint notes and decision records. This complements them |

## Scenarios covered by tests

`test/context.test.mjs` runs each of these.

| Scenario | Checked |
|---|---|
| No context folder | Discovery reports none and creates nothing |
| Existing folder, other format | Listed with facts, never marked reusable as is, never written |
| Several candidate folders | All listed, and an enabled setup without a path is reported as ambiguous |
| Folder in a repository, or a custom path | Both resolve. A path outside Git is flagged |
| No developer name | Status says to ask. A placeholder or AI name is rejected |
| Developer rejects an update | No command writes, so the folder is unchanged |
| Name differs from the commits | `check` warns and `authors` shows the evidence. A missing ticket or uncommitted work is a note, never a block |
| Developer approves an update | The entry validates, is indexed and is found by ticket, keyword and component |
| Same ticket by another developer | Warning that points to an update or a `Related` entry |
| Same information again | Identical entry is an error, a near copy is a warning |
| Two developers at once | A real Git merge keeps both entries without a conflict |
| Incomplete or failed task | Anything but Completed is rejected |
| Feature off | Every subcommand is quiet, and other commands give identical output |
| Unrelated documents in the folder | Reported as facts and not treated as context |
| Future format version | Newer is read only, older asks for an approved migration |

The parts that are agent behavior, such as asking before writing, are written into the skill. A test cannot prove an agent follows instructions. The script gives the agent facts and checks, and a person always sees the text before it is written.

## Limits

- Commit history shows who committed. It cannot show who did the work when someone committed for a colleague, so the developer always confirms the name.
- The agent follows the skill. An agent can still make a mistake, so read the entry before you approve it.
- `context check` finds common secret patterns. It cannot know your confidential business facts, so read for those yourself.
- Entries are past decisions. Code that changed since may make one wrong. Agents are told to verify.
