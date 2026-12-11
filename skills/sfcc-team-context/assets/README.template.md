# Team context

A small, shared engineering memory for this project. The code shows what was built. This folder records why.

## Reading it before a task

1. Read `PROJECT-CONTEXT.md` for architecture, conventions and constraints.
2. Search `ENGINEERING-LOG.md` by ticket, feature, cartridge or keyword. Read only the matching entries.
3. Treat entries as past decisions, not current facts. Verify them against the code. A newer entry, or a status of Superseded, wins.

## Writing it after a task

1. Only when the task is finished and the developer has reviewed the result. Never while working.
2. Only for work worth remembering, such as a non-obvious decision, a root cause, a business rule, a workaround or a dependency between repositories. Skip renames, formatting and routine changes.
3. Show the developer the exact entry and write it only after they approve.
4. Add one entry at the end of `ENGINEERING-LOG.md`. Do not commit, push or create branches. The developer reviews the diff and commits it with the code.

## Rules

- No secrets, tokens, customer data or personal information.
- No code blocks, conversations or lists of changed files.
- Name the person who did the work in the Developer line.
- Keep an entry to about 12 lines. Update or supersede an earlier entry instead of duplicating it.
- Consolidating or removing old entries needs the developer's approval.

## Entry format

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

Format version 1.
