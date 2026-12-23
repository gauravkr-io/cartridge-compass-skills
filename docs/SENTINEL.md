# Sentinel: checks before commit, push and pull request

Sentinel has two parts. The `gate` command finds facts in a change. The `sfcc-sentinel` skill has the agent judge them, run the project's own checks and report the result.

Ask your agent: "I am ready to commit, check it first", "run the pre-push checks" or "prepare the pull request".

## What happens at each stage

| | Commit | Push | Pull request |
|---|---|---|---|
| Compared | Staged content, or all uncommitted files when nothing is staged | Commits not on the upstream branch | Everything since the default branch |
| Rules on the added lines | Yes | Yes | Yes |
| Sites reached per cartridge | Yes | Yes | Yes |
| Removed routes, exports, attributes, hooks and files | | Yes | Yes |
| Project commands listed | Lint, type check, format check | Plus unit tests and build | Plus coverage and integration tests |
| The agent also | Judges each finding | Runs tests and build, checks callers | Checks the requirement, lists regression scenarios, drafts the description |

## Three guarantees

1. **Nothing is assumed to pass.** The command does not run your scripts. It lists them as NOT RUN, and the agent runs them and reports the real result. When the gate cannot compare, it exits with 2.
2. **Nothing is written.** The command reads files and Git. It never stages, commits or pushes, and never reads `dw.json`, `.env` files or keys. A secret is reported by file and line, never by value.
3. **You decide.** A clean result is not permission to commit. The agent asks for each commit, push and pull request.

## Command

```bash
node .claude/skills/sfcc-sentinel/scripts/compass.mjs gate commit --root .
node .claude/skills/sfcc-sentinel/scripts/compass.mjs gate push --root .
node .claude/skills/sfcc-sentinel/scripts/compass.mjs gate pr --base origin/main --root .
```

| Exit code | Meaning |
|---|---|
| 0 | No finding at or above `failOn`. Project checks are still NOT RUN |
| 1 | Blocked |
| 2 | The check could not run: no repository, unknown base, broken configuration |

With several repositories under `--root`, each one that has changes is checked.

## Optional Git hook

Nothing installs a hook for you. To run the gate at every commit, add this to `.git/hooks/pre-commit` and make it executable, or call the same line from the hook manager your project uses:

```sh
#!/bin/sh
exec node .claude/skills/sfcc-sentinel/scripts/compass.mjs gate commit --root .
```

In a build pipeline, use `gate pr --base origin/main` after a checkout with full history. See [CI.md](CI.md).

## Rules

A rule is a pattern that is worth a look. The agent reads the code before it calls something a defect. In a change, only added lines are reported, so old code does not block new work. Controller routes are also compared with their previous version, so a deleted security check or `next()` is reported. To accept a finding or change the limits, see [CONFIGURATION.md](CONFIGURATION.md).

### Security

| Rule | Severity | Finding |
|---|---|---|
| `credential-file` | critical | A credential file is part of the change. |
| `secret-value` | critical | Looks like a real credential. |
| `secret-literal` | high | A literal is assigned to a name that says it is a secret. |
| `browser-secret` | high | A secret is read in code that is also sent to the browser. |
| `csrf-appended` | high | A security check is added with server.append, so it runs after the original handler. |
| `post-without-csrf` | high | An SFRA POST route has no CSRF check. |
| `replace-drops-middleware` | high | server.replace drops protection the replaced route had. |
| `protection-removed` | high | The change removes a security check from a route. |
| `dynamic-code` | high | Code is built from a string at runtime. |
| `query-concat` | high | A query string is built by concatenation. |
| `open-redirect` | medium | The redirect target comes straight from the request. |
| `unescaped-output` | medium | isprint encoding is switched off. |
| `raw-html` | medium | dangerouslySetInnerHTML renders markup without escaping. |
| `pii-in-logs` | medium | A log call appears to include personal or payment data. |

### Performance

| Rule | Severity | Finding |
|---|---|---|
| `catalog-scan` | high | Iterates over the whole catalog in request code. |
| `service-on-hot-page` | medium | Uses a web service on a heavily visited page. |
| `remote-call-in-transaction` | high | A remote call runs inside a database transaction and holds it open. |
| `no-timeout` | medium | An HTTP, FTP or SFTP client is used without setTimeout. |
| `remote-include-in-loop` | medium | A remote include runs inside a loop. Each one is a separate request. |
| `iterator-not-closed` | medium | A SeekableIterator is opened and close() is never called in this file. |
| `product-lookup-in-template` | medium | A template looks up products through ProductMgr. |
| `transactional-step` | medium | The job step runs as one, potentially very large, transaction. |
| `iscache-tag` | low | The iscache tag sets caching for the whole response from inside a template. |

### Quality

| Rule | Severity | Finding |
|---|---|---|
| `conflict-marker` | critical | Unresolved merge conflict marker. |
| `invalid-json` | high | The file is not valid JSON. |
| `debugger` | high | A debugger statement was left in. |
| `focused-test` | high | A focused test (.only) stops every other test in the file from running. |
| `base-edited` | high | A file of the SFRA base or the modules folder was edited. |
| `extend-missing` | high | The controller appends, prepends or replaces a route and never calls server.extend. |
| `next-missing` | high | A route handler never calls next(), so SFRA does not finish the route and sends an empty response. |
| `hides-routes` | high | The controller does not extend, so every route of the lower copy disappears. |
| `es-module` | high | Server scripts are CommonJS modules. import and export do not work there. |
| `hook-script-missing` | high | hooks.json registers a script that does not exist. |
| `custom-api-incomplete` | high | A custom API needs schema.yaml, api.json and an implementation script. |
| `duplicate-cache-id` | high | Two cartridges define the same custom cache ID, so the platform does not enable the cache. |
| `deprecated-service-registry` | medium | dw.svc.ServiceRegistry is deprecated. |
| `ocapi-usage` | medium | Calls OCAPI, which is deprecated since April 2026. |
| `hardcoded-host` | medium | An instance or API host is hardcoded. |
| `site-id-check` | medium | Code compares the current site ID with a literal. |
| `generated-edited` | medium | Compiled output under cartridge/static changed and its source did not. |
| `block-scoped` | low | let or const in server-side script. |
| `console-log` | low | console.log was left in storefront code. |

The rules are deliberately few. Salesforce's `b2c security scan` follows data through the code and covers more kinds of injection. Use both when the B2C CLI is installed.
