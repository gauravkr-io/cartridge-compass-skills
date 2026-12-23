---
name: sfcc-sentinel
description: Checkpoint for a Salesforce B2C Commerce (SFCC) change before it is committed, pushed or opened as a pull request. Runs read-only checks on the diff, runs the lint, tests and build the project defines, separates verified findings from advice, and drafts the PR description. Use when the user says "ready to commit", "check before I push", "pre-commit", "pre-push", "prepare the PR", or asks to commit SFCC work.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Sentinel: checks before commit, push and pull request

One method, three stages. Each stage includes what the stage before it does. The result is a verdict backed by commands that really ran.

## Rules that are never relaxed

- A check that did not run is reported as NOT RUN, with the reason. It never counts as passed.
- Do not commit, push, tag, open or merge a pull request unless the user asked for that exact action. A clean result is not permission. Ask again for each action.
- Checking changes no files. Offer fixes, and make them only after the user agrees. Do not run a formatter or a linter with a fix option as a check.
- Never open `dw.json`, `.env` files, keys or certificates, and never print a secret you find. Name the file and line.
- Checks that contact an instance, such as integration tests or a deployment, need a yes first (sfcc-instance-safety).

## Step 1: run the gate

```bash
node <skill-dir>/scripts/compass.mjs gate commit --root .
node <skill-dir>/scripts/compass.mjs gate push --root .
node <skill-dir>/scripts/compass.mjs gate pr --base origin/main --root .
```

`<skill-dir>` is the folder of this SKILL.md. The command reads Git and source files and changes nothing. Add `--json` for structured output.

| Stage | What is compared |
|---|---|
| `commit` | Staged content. When nothing is staged, all uncommitted and untracked files |
| `push` | Commits that are not on the upstream branch. Without an upstream, everything since the default branch |
| `pr` | Everything since the branch left the default branch, plus the commit list |

Exit code 0 means no blocking finding, 1 means blocked, 2 means the check could not run. Treat 2 as "not checked", never as a pass. Always tell the user what was compared, because the gate prints it.

## Step 2: judge each finding

The gate matches patterns. Open the code at every critical, high and medium finding and decide:

- **Verified**: you read the code and can name a concrete input or situation that goes wrong.
- **Not a problem**: say why in one line. Typical case: a payment provider callback is a POST route without CSRF, and it verifies a signature instead.
- **Unclear**: say what would settle it.

Then review what patterns cannot see, with the sfcc-review skill: does the edited copy run, does the change reach only the intended sites, does a hook return a value, is the logic right. For an unfamiliar platform API use sfcc-verify-api.

## Step 3: run the project's own checks

The gate lists commands from the nearest `package.json` under "NOT RUN by this tool". Run them yourself.

| Stage | Run |
|---|---|
| Commit | Lint, type check and format check. Tests next to the changed code when they are fast |
| Push | The above, all unit tests, and the build |
| Pull request | The above, coverage, and integration tests only with approval |

- Read what a script does before the first run. Skip one that deploys, uploads or rewrites files, and say so.
- Use only commands the project has. When there is no test script, report that no tests exist.
- If a check fails, find out whether the change caused it. Compare with the base in a separate worktree only when the user agrees, or read the failure. Never call a failure "already there" without evidence.
- Run `b2c validate` on changed import XML and `b2c security scan` on changed cartridges when the B2C CLI has them. Check the number of files the scan reports. Zero files scanned is not a clean result. The scanner finds cartridges by their `.project` file.

## Step 4: adapt to the architecture

| The change touches | Also check |
|---|---|
| SFRA cartridge | Base is unmodified, routes extend the lower copy, security middleware survives a replace, compiled assets match their source |
| SiteGenesis or pipelines | Use sfcc-legacy. SFRA rules do not apply |
| Hook, job step or custom API | The registration file and the script agree, and the metadata it needs is in the same change |
| PWA Kit | `lint`, `test` and `build` from its own folder, no secret in browser code, bundle size script when present |
| Storefront Next | The gates its project defines, normally `lint`, `typecheck` and `test`. The official `sfnext-quality-gates` skill has the details |
| Both sides of a hybrid site | Which side deploys first, and whether each side works with the old version of the other |

## Step 5: extra work for push and pull request

- Compare the change with the requirement the user or ticket gave. List each requirement as met, not met or not verifiable from code.
- Go through "May break other code" and look for callers with sfcc-blast-radius. A removed route, export, attribute or hook can be used by another repository.
- Name the regression scenarios a tester should run, with site and page.
- Say which behavior has a test and which has none.
- List documentation, metadata, preferences, services and jobs that must ship with the code.

## Output

```text
Sentinel: <commit | push | pull request>    Verdict: READY | READY WITH NOTES | BLOCKED | NOT CHECKED
Compared: <what the gate compared>          Architecture: <detected>

Must fix
1. <file:line> <what is wrong>. Case: <input that fails>. Fix: <smallest fix>. If skipped: <consequence>.
Should fix
Advice (not verified as a defect)

Checks
| Check | Result | Evidence |
| gate commit | passed, 6 files | exit 0 |
| npm run lint | failed | 2 errors in Cart.js |
| npm run test:integration | NOT RUN | needs a sandbox, not approved |

Not checked: <what nobody looked at, and why it matters>
```

Leave out an empty section. BLOCKED means a verified critical or high finding, or a failing project check. NOT CHECKED means the gate itself could not run. Keep advice short. A finding without a concrete case is advice, not a defect.

For a pull request, fill in [assets/pull-request.template.md](assets/pull-request.template.md). Use the repository's own template instead when it has one. Draft the text in the chat. Creating the pull request is a separate action that needs a yes.

## Before you finish

- Every row in the table has a command you ran in this session, or says NOT RUN.
- Every "must fix" has a file, a line and a case.
- If files changed after a check, run that check again.

## Settings

Stages, the blocking severity, ignored rules and ignored paths are set in `compass.skills.json` (sfcc-toolkit). A line comment `compass-ignore <rule>: <reason>` accepts one finding. Suppressed findings stay visible in the output. Never add an ignore to make a check pass unless the user decides it.

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [SFRA testing](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-testing-sfra.html), [security rules of the B2C CLI](https://github.com/SalesforceCommerceCloud/b2c-developer-tooling/blob/main/docs/guide/security-rules.md), [customizing SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-customizing-sfra.html).
