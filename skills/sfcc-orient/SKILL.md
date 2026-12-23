---
name: sfcc-orient
description: Map a Salesforce B2C Commerce (SFCC) workspace before working in it. Finds the repositories, the architecture of each one (SFRA, SiteGenesis controllers, pipelines, SCAPI custom APIs, PWA Kit, Storefront Next, integrations), the sites and cartridge paths that are configured, and what is NOT configured. Use at the start of any SFCC task in an unfamiliar project, when the user asks "what is this project", "is this SFRA or SiteGenesis", "which repo owns this", "how is this codebase structured", when onboarding a developer, or before a change that may touch more than one cartridge, site or repository.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Orient in an SFCC workspace

An SFCC project is rarely one repository with one architecture. Before reading code in depth, establish what exists and what is unknown. Do this once per session and reuse the result.

## Running the compass script

This skill bundles `scripts/compass.mjs`. It needs Node.js 18 or newer, has no dependencies, never writes files, never reads `dw.json` or other credential files and never contacts an instance.

Run it from the workspace root. `<skill>` below is the folder that contains this SKILL.md:

```bash
node <skill>/scripts/compass.mjs <command> --root .
```

When several repositories sit side by side, use the folder that contains them as `--root`, or repeat `--root` once per repository. Add `--json` for structured output.

## Steps

1. Run the overview:

   ```bash
   node <skill>/scripts/compass.mjs overview --root .
   ```

2. If the user has told you what a repository is, or the project has a mapping file (for example `docs/ai/repositories.md`), that statement wins over anything detected. Detection is evidence, not a verdict.
3. If the overview says cartridge paths are not configured, look for them in this order and stop at the first that works:
   - a site list the user can provide as JSON (see "Site configuration")
   - `sites/<site-id>/site.xml` in import data in the repositories, which the script reads by itself
   - the B2C CLI, when it is configured (see "Paths from the B2C CLI")
   - ask the user to copy the paths from Business Manager
4. Write the orientation brief below into your reply before doing anything else.

## Orientation brief

Keep it short and separate facts from gaps:

```text
Repositories: <name> = <architecture> (configured | detected, confidence), ...
Sites: <count> from <source>   or   NOT CONFIGURED
Shared by every site: <cartridges>
Not in the scanned code: <cartridges on a path that are missing locally>
Unknown: <each gap, and how it limits the task>
```

## Reading the result

- **Confidence** is `high`, `medium` or `low`. High needs two independent strong signals. Treat `low` as a question for the user.
- **A repository can carry several architectures.** SFRA plus API hooks plus custom APIs in one repository is normal.
- **Headless repositories** (`storefront-next`, `pwa-kit`) have no cartridge path. Their server-side behavior lives in cartridges of other repositories. Use the sfcc-cross-repo skill.
- **"On a site path but not in the scanned code"** means part of the system is invisible to you. Any conclusion about precedence left of those cartridges is uncertain. Say so.
- **"In the code but on no configured path"** may be Business Manager extensions, job-only cartridges or dead code. Do not call it dead without the reachability checks in the sfcc-legacy skill.

## Looking up metadata

Before code reads or writes a custom attribute or custom object, confirm it is defined in the project:

```bash
node <skill>/scripts/compass.mjs metadata --find c_giftMessage --root .
node <skill>/scripts/compass.mjs metadata --find Product.c_giftMessage --root .
```

It searches metadata XML (the `impex/metadata` namespace) in the scanned folders and reports the object type and file. IDs are case sensitive, and it points out a match that differs only in capitalization. No match means the definition is not in the scanned code. It may exist only on the instance, so ask. Do not assume.

## Site configuration

The script looks for `docs/ai/site-map.json` or `compass.sites.json` under a root, or takes `--sites <file>`:

```json
{ "sites": [ { "id": "Shop_US", "cartridgePath": "app_custom_shop:app_storefront_base" } ],
  "businessManager": { "cartridgePath": "bm_tools" } }
```

`cartridgePath` may be a colon-separated string or an array. `businessManager` is optional. Never invent a path to fill this file.

## Paths from the B2C CLI

When the B2C CLI is configured, the user does not need a sites file. Use this when no paths are configured, or when the user asks for the CLI. Both commands are read-only:

1. `b2c sites list --json`. The site IDs are in `data[].id`.
2. `b2c sites cartridges list --site-id <id> --json` for each site the task needs. Use `siteId` and `cartridges` from the answer. `--bm` gives the Business Manager path.
3. Write the result in the format above to a file in the system's temporary folder, not into the project.
4. Add `--sites <that file>` to every `compass.mjs` command in this session, also in other skills. The script never contacts an instance by itself.

Say which instance the paths come from (`b2c setup inspect` shows the hostname), because a sandbox can differ from production. If a command fails, report the error, do not guess a path, and continue with the next source. The user can find setup help in the B2C CLI setup guide of this package. Never open `.env` or `dw.json`, and never print a token. Save `compass.sites.json` in the project only when the user asks.

## Rules

- Never assume an SFCC project is SFRA. Decide from evidence.
- Never assume the repository you are in is the whole system.
- If shared team context is turned on, use the sfcc-team-context skill to read what earlier work says about the area. If it is off, say nothing about it.
- A missing value is unknown. Continue with what is known and name the conclusions that depend on the gap.
- Architecture signatures are in [references/architecture-signals.md](references/architecture-signals.md). Read it only when detection is unclear.
- A `commerce-app` result means the repository holds a Commerce App Package. Its cartridges are on no site path until the app is installed, so "on no configured path" is expected for them.
- For platform how-to questions, hand off to Salesforce's official skills. The table is in the sfcc-safe-change skill, in `references/official-skills.md`.

If a skill named here is not installed, do that step yourself from its description and say so.
