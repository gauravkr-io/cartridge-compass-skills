---
name: sfcc-instance-safety
description: Guard rails for anything that touches a Salesforce B2C Commerce (SFCC) instance from an AI coding agent: deploying or activating code, running or importing jobs, WebDAV uploads, changing cartridge paths, preferences, users or roles, replication, sandbox lifecycle, Managed Runtime bundles and MCP tools that write. Separates read-only commands from state-changing ones, requires explicit approval for the latter, and protects credential files. Use before running any b2c CLI command or B2C MCP tool, when the user asks to deploy, upload, activate, import, replicate, run a job or change instance configuration, and whenever a task could read dw.json, .env files, keys or certificates.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.1"
---

# Instance and credential safety

Some agents enforce permissions and some do not. This skill is the same discipline for all of them: read freely, change an instance only when the user asked for that specific action in this session.

## Credentials

- Never open, print, copy or summarize `dw.json`, `.env` files, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks` or any file that holds tokens or passwords.
- Never run commands whose purpose is to print a token or client secret.
- In documentation and explanations, say where a credential is configured. Never include its value.
- Logs, debugger variables and API responses can contain customer data or secrets. Quote only what the task needs.

## Which instance

- Treat every configured instance as a shared resource. Work against sandboxes. Never target staging or production unless the user names it and asks, in this session.
- The B2C CLI finds `dw.json` by searching upward from the current folder. A repository with its own `dw.json` can silently point at a different instance than the workspace root. Before a state-changing command, confirm the folder you are in, or pass `--config`.

## Read-only: fine without asking

- `b2c docs read`, `b2c docs search`, `b2c docs schema`
- `b2c validate`, which checks import and export XML against the bundled schemas offline
- `b2c project ...` and `b2c security scan`, which read local source
- `b2c code list`, `b2c sites list`, `b2c sites cartridges list`
- `b2c logs ...` (mind personal data in the output)
- `b2c metrics ...`, `b2c search status` and `b2c mrt project manage-access get`
- `b2c scapi custom status`, `b2c scapi replications list` and `get`
- `b2c setup inspect`, which shows the resolved configuration and safety settings with secrets masked. Never add `--unmask`
- `b2c content export` and `list`, `b2c cap validate`, `b2c cap list`, which change nothing on the instance
- MCP tools that only read: `docs_*`, `validate_xml_schema`, `project_inspect`, `security_scan`, `scapi_schemas_list`, `scapi_search`, `object_types_describe`, `config_inspect`, `logs_*`, `webdav_list`, `webdav_get`

## State-changing: ask first, every time

Name the exact command, the instance and the effect, then wait for a clear yes. One approval covers one action.

| Area | Examples |
|---|---|
| Code versions | `b2c code deploy`, `activate`, `delete`, `watch` |
| Jobs and data | `b2c job run`, `job import`, site imports, `b2c object-types` create, update, delete and apply |
| Files | `b2c webdav put`, `rm`, `mkdir`, `unzip` |
| Site setup | `b2c sites cartridges add`, `remove`, `set`, `b2c preferences` updates |
| Replication | `b2c scapi replications publish` |
| Sandboxes | create, delete, reset, start, stop, restart |
| Access | `b2c am` and `b2c bm` users and roles, API clients, `b2c slas` clients |
| Edge and runtime | `b2c ecdn` changes, `b2c mrt` bundle pushes, environment changes and `project manage-access set` |
| Commerce apps | `b2c cap install` and `uninstall` |
| Debugger | `b2c debug` sessions and breakpoints. Evaluating an expression can change application state |
| Configuration | `b2c setup` commands that write a value, which can edit `dw.json` or `.env` |
| MCP tools | `cartridge_deploy`, `webdav_put`, `scapi_execute`, `site_archive_import`, `debug_evaluate`, `debug_set_breakpoints`, `debug_capture_at_breakpoint`, `debug_control` |

`scapi_execute` and `site_archive_import` can write business data without any CLI command, for example products, promotions and catalog assignments. A `scapi_execute` call that only reads (a GET, or a search) needs no approval. Ask before any call that creates, updates or deletes, and before every `site_archive_import`. Run `validate_xml_schema` or `b2c validate` on the XML first.

An error from `site_archive_import` does not prove that the import stopped. After 15 minutes the tool returns an error that names the job execution, and the import continues on the instance. Check that job before you run anything again.

This list is not complete, and new commands appear with each CLI release. If a command is not clearly read-only, treat it as state-changing.

## Recommend the tool-level boundary

Instructions can be ignored. The B2C CLI, its IDE extension and its MCP server share Safety Mode, which the tools enforce themselves. It is off by default (`NONE`), so suggest it to the user when it is not in place. They set it, since you do not read `dw.json`. To see what is active, `b2c setup inspect --verbose` prints the resolved safety settings, with secrets masked.

### Levels

| Level | Effect |
|---|---|
| `NONE` | No level-based limits. Explicit rules still apply |
| `NO_DELETE` | Blocks DELETE. Create and update still work |
| `READ_ONLY` | Blocks POST, PUT, PATCH and DELETE, except a fixed list of known search endpoints |

`NO_UPDATE` is a legacy level that does not block all updates. Do not recommend it for new setups.

A sensible default for investigation, review and onboarding work is `READ_ONLY`. Set it in the instance entry of `dw.json`:

```json
"safety": { "level": "READ_ONLY" }
```

or for one terminal session with `export SFCC_SAFETY_LEVEL=READ_ONLY`. A shared policy for every instance goes in `safety.json` in the B2C configuration directory (`~/.config/b2c/` on macOS and Linux, `%LOCALAPPDATA%\b2c\` on Windows), or at the path in `SFCC_SAFETY_CONFIG`. The file holds the safety object directly, with no outer `safety` key. The strictest level from the instance, the shared file and the environment wins.

### Rules for single actions

Rules go in a `rules` array, are checked in order, and the first match decides. Each has an `action`:

| Action | Result |
|---|---|
| `allow` | Permits the action even if the level would block it |
| `block` | Blocks it. Nothing later can override this |
| `confirm` | Asks for approval. Where the tool cannot ask, the action is blocked |

```json
"safety": {
  "level": "READ_ONLY",
  "rules": [
    { "command": "code:deploy", "action": "confirm" },
    { "command": "job:run", "action": "confirm" }
  ]
}
```

Matchers include `command` (CLI commands with colons), `job` (a job ID), `method` with `path`, and `operationId` for SCAPI Code Mode.

Three limits to tell the user about:

- A `code:deploy` rule covers the CLI only. The IDE extension and each MCP tool have their own names, so cover each surface the team uses.
- Approval needs a place to ask. In CI, with piped input, and for most MCP tools other than SCAPI Code Mode, a `confirm` becomes a block.
- Safety Mode limits supported B2C operations. It does not limit your other tools or local files, and it grants no access the account does not already have.

Approval inside the tool is separate from approval by the user. A `confirm` prompt or a tool-permission dialog does not replace the explicit yes this skill requires.

## Repositories

- Never reset, revert, force-push or discard changes you did not make without explicit instruction.
- Do not commit generated files, credentials or instance exports that contain customer data.

If a skill named here is not installed, do that step yourself from its description and say so.
