# Cartridge Compass Skills

**Cartridge Compass Skills**: agent skills that help AI coding agents work correctly in Salesforce B2C Commerce (SFCC) projects. Works with Claude Code, Cursor, GitHub Copilot and Codex.

[![CI](https://github.com/gauravkr-io/cartridge-compass-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/gauravkr-io/cartridge-compass-skills/actions/workflows/ci.yml)
[![License: commercial](https://img.shields.io/badge/license-commercial-lightgrey.svg)](LICENSE.txt)
![Node.js 18.17+](https://img.shields.io/badge/node-%3E%3D18.17-brightgreen.svg)
![Agent Skills format](https://img.shields.io/badge/format-Agent%20Skills-blue.svg)

AI coding agents know SFCC in general. They do not know which copy of `Cart.js` runs on your UK site, which of your repositories owns a cartridge, or which sites a change to a shared helper reaches. These skills give an agent a method and a tool for exactly those questions, and the discipline to say "unknown" when the project does not tell it.

They complement Salesforce's official [B2C Developer Tooling](https://github.com/SalesforceCommerceCloud/b2c-developer-tooling). The official skills teach the platform and trace one cartridge path. These skills cover many sites at once, several repositories, change impact and legacy code.

![Cartridge Compass Skills overview: project intelligence for AI coding agents working on Salesforce B2C Commerce](assets/images/overview.png)

> New here? Go to [Quick start](#quick-start), or read the complete [SETUP.md](SETUP.md) guide.

## How it works

![Repositories flow through discovery, architecture detection and cartridge resolution into agent context](docs/images/how-it-works.svg)

## The problem it solves

Agents make the same SFCC mistakes again and again:

- editing a controller that never runs, because a cartridge further left on the site path wins
- changing a shared cartridge without knowing it reaches every brand
- assuming one hook runs, when every registered implementation runs in path order
- applying SFRA patterns to SiteGenesis code
- inventing APIs, hooks, endpoints or cartridge paths
- treating the repository they are in as the whole system
- deploying or changing an instance without being asked

Each skill below exists to stop one of these.

## What you get

| Skill | The question it answers |
|---|---|
| `sfcc-orient` | What is this project? Which repositories, which architectures, which sites, what is not configured |
| `sfcc-what-runs` | Which controller chain, template, script or hook actually runs, on which site |
| `sfcc-blast-radius` | Which sites does this change reach, and what depends on the file |
| `sfcc-safe-change` | Where does the code go, which SFRA pattern, how to validate |
| `sfcc-legacy` | How to change SiteGenesis controllers and pipelines, and prove legacy code is unreachable before removing it |
| `sfcc-verify-api` | Does this API, hook, endpoint or custom attribute exist, is it current, and is this import XML valid |
| `sfcc-cross-repo` | How do several repositories, and a headless storefront, fit together |
| `sfcc-review` | Does this change contain an SFCC-specific mistake |
| `sfcc-instance-safety` | What may be run against an instance without asking |
| `sfcc-team-context` | Optional. What did earlier work on this project decide and why, shared through Git. Off until you turn it on |

![Ten skills grouped into understand, change, scope and check](docs/images/skills-architecture.svg)

Five of the skills bundle `compass.mjs`, a read-only script with no dependencies. It resolves these questions for every site at once and groups the sites that share an answer.

## Quick start

> **Full step-by-step guide for macOS and Windows: [SETUP.md](SETUP.md).** It covers prerequisites, choosing the folder, site configuration, validation, updating and removing. Start there if anything below is unclear.

Requirements: [Node.js](https://nodejs.org) 18.17 or newer and an agent that reads the [Agent Skills](https://agentskills.io/) format. Check with `node --version`. That is all these skills need.

| You want | Minimum Node.js |
|---|---|
| These skills and their script | 18.17 |
| Salesforce's B2C Developer Tooling (the `b2c` CLI and the `b2c-dx-mcp` server), optional | 22.19 |
| A Storefront Next project, if you build one | The version in that project. Current projects need 24 |

The B2C Developer Tooling is optional. Without it, every skill still works and the agent falls back to the script, your project code and the official documentation. If your Node.js is older than 22.19, the installer prints a notice and installs normally. Nothing stops or breaks.

Open your terminal in the SFCC project folder (or the folder that contains your repositories), then pick one way.

### Option A: one command, no clone

Works the same on macOS, Linux and Windows. Needs Git installed.

```bash
npx github:gauravkr-io/cartridge-compass-skills --agent claude
```

### Option B: clone once, then install

**macOS or Linux** (Terminal):

```bash
git clone https://github.com/gauravkr-io/cartridge-compass-skills.git ~/cartridge-compass-skills
cd /path/to/your/sfcc/project
node ~/cartridge-compass-skills/install.cjs --agent claude
```

**Windows** (PowerShell):

```powershell
git clone https://github.com/gauravkr-io/cartridge-compass-skills.git $HOME\cartridge-compass-skills
cd "D:\path\to\your\sfcc\project"
node "$HOME\cartridge-compass-skills\install.cjs" --agent claude
```

On Windows, always use `$HOME` and not `~` when you pass a path to `node` or `git`. PowerShell does not expand `~` for them.

Add `--dry-run` to either option to preview without changing anything.

| Agent | Flag | Installs into |
|---|---|---|
| Claude Code | `--agent claude` | `.claude/skills/` |
| Cursor | `--agent cursor` | `.cursor/skills/` |
| GitHub Copilot | `--agent copilot` | `.github/skills/` |
| Codex and others | `--agent agents` | `.agents/skills/` |

Install into one folder per project. Cursor and Copilot also read `.claude/skills/`, so a team that mixes agents can run `--agent claude` once.

Start a new agent session and ask: *"Orient yourself in this SFCC project."*

![Clone, install, configure, start coding](docs/images/quick-start.svg)

Nothing else is required. For the complete guide, including site configuration and troubleshooting, read [SETUP.md](SETUP.md).

## Tell it about your sites

Without cartridge paths the skills still work and say that precedence is unknown. For per-site answers, add `compass.sites.json` to the project root:

```json
{
  "sites": [
    { "id": "Shop_US", "cartridgePath": "app_custom_shop:app_core:app_storefront_base" },
    { "id": "Shop_UK", "cartridgePath": "app_custom_uk:app_custom_shop:app_core:app_storefront_base" }
  ]
}
```

You can skip this file if your repositories already contain site import data (`sites/<id>/site.xml`). The cartridge paths are read from there automatically. A `docs/ai/site-map.json` file in the same shape is also read. See [SETUP.md](SETUP.md) step 6 for the full lookup order.

## See it work

```bash
node .claude/skills/sfcc-what-runs/scripts/compass.mjs resolve --route Cart-Show --root .
```

```text
## Shop_US, Shop_UK
Result: chain
1. app_brand_a          controllers/Cart.js  [sfra]  prepend (line 4)  extends the next file
2. app_brand_core       controllers/Cart.js  [sfra]  append (line 4)   extends the next file
3. app_storefront_base  controllers/Cart.js  [sfra]  get (line 3)

## Shop_DE
Result: error at runtime
1. app_brand_b          controllers/Cart.js  [sfra]  does not define this action
Never reached (shadowed copies): app_brand_core, app_storefront_base
```

![Cart-Show resolves to a chain on Shop_US and fails on Shop_DE](docs/images/cartridge-resolution.svg)

One command shows that the German site has a `Cart.js` that hides every lower route. An agent that edits the first `Cart.js` it finds would never see this.

## Supported architectures

| Kind | Covered |
|---|---|
| Cartridge storefronts | SFRA, SiteGenesis controllers (SGJC), pipelines, classic controllers, and any mix |
| APIs | SCAPI custom APIs, hooks on `dw.ocapi.*` extension points, OCAPI deprecation guidance |
| Headless | PWA Kit and Storefront Next, linked to the cartridges they depend on |
| Packages | Commerce App Packages (`commerce-app.json`), detected and reported |
| Project shapes | One repository or many, one site or many, shared and brand cartridges |

## Shared team context (optional)

When several developers work on one project, each developer's agent starts with no idea what the others decided. Shared team context is a few small Markdown files in Git, in a folder you choose, that record why meaningful work was done. Before a task the agent reads the entries that matter. After a finished task it proposes one compact entry, and writes it only after you approve the exact text.

It is off until you turn it on, and nothing changes while it is off. It never commits, pushes or creates branches. It reuses an existing `AI-context` style folder instead of making another, and never overwrites one. Ask your agent: "Set up shared team context for this project." Details: [docs/TEAM-CONTEXT.md](docs/TEAM-CONTEXT.md).

## Use it with the official skills

These skills answer project questions. Salesforce's official skills teach how a platform feature works. Install both and the agent uses each where it fits:

```bash
claude plugin marketplace add SalesforceCommerceCloud/b2c-developer-tooling
claude plugin install b2c@b2c-developer-tooling
claude plugin install b2c-cli@b2c-developer-tooling
```

The table of which official skill to load for which task is in `skills/sfcc-safe-change/references/official-skills.md`, and the agent reads it when it needs it. Other agents: see Salesforce's [Agent Skills guide](https://github.com/SalesforceCommerceCloud/b2c-developer-tooling/blob/main/docs/guide/agent-skills.md).

## Script commands

| Command | Output |
|---|---|
| `overview` | Repositories, detected architecture with confidence, cartridges missing locally, gaps |
| `sites` | Site list and cartridges shared by every site. `--export <id>` prints one path |
| `resolve --route Cart-Show` | The controller chain per site |
| `resolve --template checkout/cart` | Which template wins per site |
| `resolve --file scripts/x.js` | Which copy of a script or model wins, and whether lower copies still run |
| `hooks --point <name>` | Registrations in cartridge path order per site |
| `impact <file>` | Sites reached, status per site, and what depends on the file |
| `metadata --find c_name` | Where a custom attribute, system object extension or custom object type is defined in metadata XML. `Product.c_name` limits it to one object type |

Add `--json` for structured output, `--site A,B` to limit sites, `--path a:b:c` to test one path.

## How the agent uses it

1. The agent loads only each skill's name and description at startup, about 100 tokens per skill.
2. When a task matches, it reads that skill's instructions, about 1,000 to 1,900 tokens.
3. It runs the bundled script for facts and reads a reference file only when needed.
4. With Salesforce's `b2c project` command installed, `sfcc-what-runs` feeds it each site's path for a deeper trace.
5. With `b2c validate` and `b2c security scan` installed, `sfcc-verify-api` and `sfcc-review` use them as local, read-only checks.

## Safe by design

- The script reads source files only. It never writes. With team context on, it also reads the context folder and a small local settings file, and runs read-only `git log` and `git status` to check who did the work before a name goes into an entry.
- It never reads `dw.json`, `.env` files, keys or certificates.
- It never contacts an instance or the network.
- `sfcc-instance-safety` tells the agent which `b2c` commands and MCP tools are read-only and which change an instance, and recommends Salesforce's Safety Mode (`READ_ONLY`, `confirm` rules) so the tools enforce it.
- The installer copies skill folders and never overwrites a skill it did not install.
- No dependencies.

Details: [SECURITY.md](SECURITY.md).

## Limits

Static analysis sees local code. It does not see computed route or template names, code loaded with `importScript`, Business Manager configuration, content on the instance, or repositories that were not scanned. Every answer says so. Skills guide an agent, and an agent can still be wrong. Review changes before they ship.

## Documentation

| Guide | For |
|---|---|
| **[SETUP.md](SETUP.md)** | **Complete setup guide for macOS and Windows, step by step** |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it is built and why |
| [docs/TEAM-CONTEXT.md](docs/TEAM-CONTEXT.md) | Optional shared team context: setup, format, approval workflow, design decisions |
| [docs/CI.md](docs/CI.md) | Run validation, the security scan and change impact in GitHub Actions |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common problems and fixes |
| [docs/UPGRADING.md](docs/UPGRADING.md) | Versions and updates |
| [docs/UPSTREAM.md](docs/UPSTREAM.md) | Which Salesforce tooling versions the skills were checked against |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each release |

## Updates

macOS or Linux:

```bash
git -C ~/cartridge-compass-skills pull
node ~/cartridge-compass-skills/install.cjs --agent claude
```

Windows (PowerShell):

```powershell
git -C "$HOME\cartridge-compass-skills" pull
node "$HOME\cartridge-compass-skills\install.cjs" --agent claude
```

Running the installer again replaces the installed skills with the new version.

## Roadmap

- Hook return-value analysis in the script
- Pipeline start nodes in route resolution
- Published before-and-after evaluation results on real projects
- A runner that tests skill triggering against a live agent

## Contributing

Bug reports and suggestions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License and trademarks

Commercial license. All rights reserved. See [LICENSE.txt](LICENSE.txt). Viewing the source does not grant a license. Copies obtained while version 1.0.1 was published under the MIT license keep those terms.

Not affiliated with or endorsed by Salesforce or Anthropic. Salesforce, Commerce Cloud and Claude are trademarks of their respective owners.
