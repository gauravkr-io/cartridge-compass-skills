# Changelog

## 3.0.2 (2026-12-25)

- License changed from commercial to MIT. You can use, change and share the skills for free, including in commercial work and in public repositories. Version 3.0.2 onward is open source.
- README, SETUP, CONTRIBUTING, the CI guide and the skill metadata match the new license. Pull requests are welcome.
- Commands, options and rules are the same as in 3.0.1. Run the installer again to get the new license text.

## 3.0.1 (2026-12-23)

Corrections to documentation and skill text. Commands, options and rules are the same as in 3.0.0. Run the installer again to get the new skill text.

- Checked against Salesforce B2C CLI 2.19.0. Details are in `docs/UPSTREAM.md`.
- The B2C CLI setup guide puts `sfcc.*` scopes in Allowed Scopes, as Salesforce now recommends.
- `sfcc-instance-safety` lists the new commands and warns that an import can continue after `site_archive_import` returns an error.
- The validation report includes the Windows and Linux results.

## 3.0.0 (2026-12-23)

The package grows from 10 skills to 22 and becomes a full toolkit, which is why this is a major version. Nothing is removed or renamed, and existing commands, options and defaults behave as before, so upgrading from 2.0.0 needs no changes to a project. Run the installer again to get the new skills. Without a configuration all 22 skills are installed.

- **Sentinel.** New skill `sfcc-sentinel` with three stages: before commit, before push, before a pull request. It judges findings, runs the project's own checks and reports what did not run. It never commits, pushes or opens a pull request without approval.
- New read-only commands `compass.mjs gate`, `audit` and `deps`. `gate` checks added lines, compares controller routes with their previous version so a deleted CSRF check, login check or `next()` is reported, and never runs project scripts.
- **Skill selection.** `compass.skills.json` in the project or home folder, profiles (`core`, `sfra`, `headless`, `hybrid`, `legacy`, `all`), and the installer options `--all`, `--profile`, `--enable`, `--disable`, `--status` and `--recommend`. SCAPI and OCAPI switch separately.
- New build skills: `sfcc-cartridge-build`, `sfcc-headless-build`, `sfcc-scapi`, `sfcc-ocapi`.
- New skills to investigate and verify: `sfcc-debug`, `sfcc-explain`, `sfcc-testing`.
- New audit skills: `sfcc-security-audit`, `sfcc-performance-audit`, `sfcc-health`.
- New skill `sfcc-toolkit` to configure the set from a chat.
- `sfcc-safe-change` can stop at a plan. All skills say what to do when a skill they name is turned off.
- New [B2C CLI setup guide](docs/B2C-CLI-SETUP.md). README and SETUP now show two ways to provide cartridge paths: the official B2C CLI, or `compass.sites.json` as before. `sfcc-orient` reads the paths through a configured CLI, so no sites file is needed.
- New documents: skill catalog, configuration, Sentinel, examples, research with official sources, reference analysis and validation report.
- Six sample projects (SFRA, PWA Kit, SCAPI with OCAPI, hybrid, risky, legacy) and tests for the new commands and the selection.

## 2.0.0 (2026-12-11)

The headline is a new optional skill. Nothing is removed or renamed, and nothing changes until a developer turns the new feature on, so upgrading from 1.2.0 needs no changes to a project. Run the installer again to get the new skill.

- New skill `sfcc-team-context`: optional shared team context. A small engineering memory, kept in Git, that records why meaningful work was done so every developer's agent understands earlier decisions. Before a task the agent reads the matching entries. After a finished task it proposes one compact entry and writes it only after the developer approves the exact text. It never commits, pushes or creates branches, never overwrites an existing context folder, and stays silent while it is off.
- New read-only `compass.mjs context` command with `status`, `discover`, `list`, `find` and `check`. `check` validates a proposed entry for missing fields, a placeholder or AI developer name, secrets, personal data, code blocks, length and duplicates. The script still never writes.
- The context is one log and one project file, merged with Git's `union` driver so two developers appending at the same time keep both entries. `check` reports duplicates and conflict markers after a merge.
- The developer name is double-checked against commit history before it is used. New `context authors` shows who committed work for a ticket or files, matches a display name such as "Gaurav" to a handle such as "gauravk-io", and offers the local Git identity without using it. `context check --entry` warns when no commit for the ticket matches the name. The agent must show the evidence and get the developer's confirmation. Only read-only Git commands run, and email addresses are never printed.
- Per-developer settings (enabled, folder, display name) live in `compass.context.local.json`, which stays out of Git.
- A format version in `.context-config.json`. A newer version is read only and an older one is migrated only with approval.
- New `docs/TEAM-CONTEXT.md`, a README section, a SETUP section and troubleshooting entries. The optional `AGENTS.md` block has one line about it. `sfcc-orient` and `sfcc-safe-change` read team context only when it is on.
- Skill count is now ten. The architecture image is updated.
- 28 new tests cover the scenarios in `docs/TEAM-CONTEXT.md`, including a real Git merge between two developers.

## 1.2.0 (2026-12-11)

Nothing is removed or renamed. Every command, option and output from 1.1.0 behaves the same. Run the installer again to get the new skill text and script.

Checked against Salesforce B2C CLI 2.17.0 (see `docs/UPSTREAM.md`).

- `sfcc-instance-safety` now matches the current Safety Mode. It explains levels, `allow`, `block` and `confirm` rules, the first-match order, the shared `safety.json` file, and where approval cannot be asked (CI, piped input, most MCP tools). It recommends `READ_ONLY` for investigation and review.
- `sfcc-instance-safety` lists more commands and MCP tools as read-only or state-changing, including `b2c validate`, `b2c setup inspect` (never with `--unmask`), `b2c object-types`, `b2c cap`, `scapi_execute` and `site_archive_import`.
- `sfcc-verify-api` and `sfcc-review` use `b2c validate` and the `validate_xml_schema` MCP tool to check import XML offline before it is handed over.
- `sfcc-review` uses `b2c security scan`, `b2c project hooks list --issues`, `b2c project apis list` and `b2c project job-steps list`, respects the project's security baseline, and skips tools the installed CLI does not have.
- `sfcc-what-runs` says when to use compass and when to use `b2c project`, and how to resolve a form definition with `resolve --file`.
- New `compass.mjs metadata --find <id>` command. It finds where a custom attribute, system object extension or custom object type is defined in metadata XML, supports `Product.c_name`, and flags a match that differs only in capitalization. Used by `sfcc-verify-api` so an agent stops assuming an attribute exists.
- Commerce App Packages (`commerce-app.json`) are detected and reported as `commerce-app` in the overview.
- New reference `sfcc-safe-change/references/official-skills.md`. It names the official Salesforce skill to load for each task: building features, running the CLI, operating a live site and Storefront Next.
- New reference `sfcc-cross-repo/references/storefront-next.md`. It maps where a Storefront Next project and the cartridge back end meet, and which official skill owns each topic. `sfcc-legacy` points to it for hybrid migration.
- `sfcc-verify-api` no longer implies an OCAPI end-of-life. Salesforce has announced none.
- New `docs/CI.md` with a GitHub Actions example for `b2c validate`, `b2c security scan` with SARIF, and a change-impact summary, plus how to adopt the scan on an old codebase with a baseline.
- New `docs/UPSTREAM.md`, `npm run check:upstream` and a weekly workflow that reports when Salesforce publishes a newer CLI than the skills were checked against.
- SETUP recommends Safety Mode and explains it in a few lines.
- CI now also tests Node.js 24.
- 12 more trigger prompts in `evals/triggers.json`, including three that must load no skill.

## 1.1.0 (2026-12-01)

- New `install.cjs` entry point. It checks the Node.js version first and prints a clear message, instead of the `ERR_REQUIRE_ESM` crash old Node versions gave.
- `npx github:gauravkr-io/cartridge-compass-skills --agent <name>` installs without cloning. The clone route still works.
- The installer warns when the skills are already installed in another agent folder.
- The installer warns when the active Node.js is older than 22.19, the version the Salesforce B2C Developer Tooling and `b2c-dx-mcp` need. The warning never blocks the install.
- `--dir` now expands a leading `~`.
- SETUP, README, UPGRADING and TROUBLESHOOTING give separate macOS and Windows (PowerShell) commands, and clone into `~/cartridge-compass-skills` / `$HOME\cartridge-compass-skills`.

## 1.0.2 (2026-11-16)

- License changed from MIT to a proprietary commercial license (all rights reserved). Individual and team licenses are described in `LICENSE.txt`.
- Copies obtained while version 1.0.1 was published under the MIT license keep the MIT terms for those copies. Version 1.0.2 onward is proprietary.
- SETUP and CONTRIBUTING restored to the commercial wording, and the skill metadata now reads `Proprietary`.

## 1.0.1 (2026-11-16)

Found by testing against a real SFRA repository.

- `resolve --file` now accepts a repo-relative path (`cartridges/app_x/cartridge/scripts/x.js`) or an absolute path as well as the cartridge-relative form. Before, those paths quietly returned "Contained in: no scanned cartridge".
- `resolve --route` for a controller that does not exist now says "not found" and names what was searched, instead of an empty "precedence unknown".

## 1.0.0 (2026-11-16)

First release.

- Nine skills in the open Agent Skills format: `sfcc-orient`, `sfcc-what-runs`, `sfcc-blast-radius`, `sfcc-safe-change`, `sfcc-legacy`, `sfcc-verify-api`, `sfcc-cross-repo`, `sfcc-review`, `sfcc-instance-safety`.
- `compass.mjs`, a read-only script with no dependencies, bundled in the four skills that need facts. Commands: `overview`, `sites`, `resolve`, `hooks`, `impact`. Answers are computed for every configured site and grouped.
- `install.mjs` for Claude Code, Cursor, GitHub Copilot and Codex, project or user scope, with uninstall and dry run.
- Optional always-on block for `AGENTS.md`.
- Claude Code plugin manifest, so the folder also works as a local plugin marketplace.
- Repository documentation: README, SETUP, CONTRIBUTING, SECURITY, architecture, troubleshooting and upgrading guides, and a CI workflow for Linux, Windows and macOS.
- Platform facts checked against Salesforce documentation and the official B2C Developer Tooling at commit `2149bff` (CLI 2.15.0), including the preview `b2c project` and `b2c security scan` commands.
