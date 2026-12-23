# Cartridge Compass Skills

**Cartridge Compass Skills**: agent skills that help AI coding agents work correctly in Salesforce B2C Commerce (SFCC) projects. Works with Claude Code, Cursor, GitHub Copilot and Codex.

**Know what runs. Change what you mean. Ship what you checked.**

[![CI](https://github.com/gauravkr-io/cartridge-compass-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/gauravkr-io/cartridge-compass-skills/actions/workflows/ci.yml)
[![License: commercial](https://img.shields.io/badge/license-commercial-lightgrey.svg)](LICENSE.txt)
![Node.js 18.17+](https://img.shields.io/badge/node-%3E%3D18.17-brightgreen.svg)
![Agent Skills format](https://img.shields.io/badge/format-Agent%20Skills-blue.svg)

AI coding agents know SFCC in general. They do not know which copy of `Cart.js` runs on your UK site, which of your repositories owns a cartridge, or which sites a change to a shared helper reaches. These skills give an agent a method and a tool for exactly those questions, and the discipline to say "unknown" when the project does not tell it.

They complement Salesforce's official [B2C Developer Tooling](https://github.com/SalesforceCommerceCloud/b2c-developer-tooling). The official skills teach the platform and trace one cartridge path. These skills cover many sites at once, several repositories, change impact and legacy code, and they check a change before it leaves your machine.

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
- saying "all checks pass" when no check ran

Each skill below exists to stop one of these.

## What you get

**Understand**

| Skill | The question it answers |
|---|---|
| `sfcc-orient` | What is this project: repositories, architectures, sites, and what is not configured |
| `sfcc-what-runs` | Which controller chain, template, script or hook actually runs, on which site |
| `sfcc-explain` | How does this flow work, end to end, and write it down as documentation |
| `sfcc-cross-repo` | How several repositories, and a headless storefront, fit together |
| `sfcc-team-context` | Optional. What earlier work decided and why, shared through Git |

**Build**

| Skill | The question it answers |
|---|---|
| `sfcc-safe-change` | Where does this change go, and what is the plan before writing code |
| `sfcc-cartridge-build` | Build in cartridges: routes, models, ISML, forms, hooks, services, jobs, custom objects, caching |
| `sfcc-headless-build` | Build in PWA Kit or Storefront Next: data, state, rendering, SEO, checkout, Managed Runtime |
| `sfcc-scapi` | Choose, call, extend and secure SCAPI, SLAS and custom APIs |
| `sfcc-ocapi` | Keep existing OCAPI integrations working and move them to SCAPI |
| `sfcc-legacy` | Work in SiteGenesis and pipelines, and prove what can be deleted |
| `sfcc-debug` | Find the root cause of a defect before changing code |

**Verify**

| Skill | The question it answers |
|---|---|
| `sfcc-testing` | What to test, at which level, with which mocks, and what is not covered |
| `sfcc-review` | Does this change contain an SFCC-specific mistake |
| `sfcc-sentinel` | Is this ready to commit, push or open as a pull request |
| `sfcc-blast-radius` | Which sites a change reaches, and what depends on the file |
| `sfcc-verify-api` | Does this API, hook, endpoint or attribute exist, and is it current |

**Audit**

| Skill | The question it answers |
|---|---|
| `sfcc-security-audit` | Where can this code base be attacked, with evidence |
| `sfcc-performance-audit` | What makes the storefront slow or unstable under load |
| `sfcc-health` | Technical debt, cartridge dependencies, configuration problems and what to refactor first |

**Protect**

| Skill | The question it answers |
|---|---|
| `sfcc-instance-safety` | What may be run against an instance without asking |
| `sfcc-toolkit` | Choose which of these skills are on, and set the gate rules |

![Twenty-two skills grouped into understand, build, verify, audit and protect](docs/images/skills-architecture.svg)

Nine of the skills bundle `compass.mjs`, a read-only script with no dependencies. It answers these questions from your code, for every site at once. Prompts and details for each skill: [docs/SKILLS.md](docs/SKILLS.md).

## Quick start

> **Full step-by-step guide for macOS and Windows: [SETUP.md](SETUP.md).** It covers prerequisites, choosing the folder, site configuration, validation, updating and removing. Start there if anything below is unclear.

Requirements: [Node.js](https://nodejs.org) 18.17 or newer and an agent that reads the [Agent Skills](https://agentskills.io/) format. Check with `node --version`. That is all these skills need.

| You want | Minimum Node.js |
|---|---|
| These skills and their script | 18.17 |
| Salesforce's B2C Developer Tooling (the `b2c` CLI and the `b2c-dx-mcp` server), optional | 22.19 |
| A Storefront Next project, if you build one | The version in that project. Current projects need 24 |

The B2C Developer Tooling is optional ([setup guide](docs/B2C-CLI-SETUP.md)). Without it, every skill still works and the agent falls back to the script, your project code and the official documentation. If your Node.js is older than 22.19, the installer prints a notice and installs normally. Nothing stops or breaks.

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

## Sentinel: check before you commit, push or open a pull request

Ask: *"I am ready to commit, check it first."* The `sfcc-sentinel` skill reads the change, finds SFCC-specific problems, runs the lint, tests and build your project has, and gives a verdict.

```text
## high (1)
- [replace-drops-middleware] server.replace drops protection the replaced route had. Fix: Repeat the listed middleware in the new chain.
    cartridges/app_custom_shop/cartridge/controllers/Account.js:4  Route Save in app_storefront_base had: CSRF check, POST restriction.

## NOT RUN by this tool
- (.) npm run lint

Result: BLOCKED by 1 finding(s) of severity high or higher.
```

A check that did not run is reported as NOT RUN. The agent never commits, pushes or opens a pull request without your yes for that action. Details: [docs/SENTINEL.md](docs/SENTINEL.md).

## Choose your skills

You can install all skills or only the ones a project needs.

| You want | Command |
|---|---|
| All skills (the default) | `node ~/cartridge-compass-skills/install.cjs --agent claude` |
| All skills again, after turning some off | `node ~/cartridge-compass-skills/install.cjs --agent claude --all` |
| A suggestion for this project | `node ~/cartridge-compass-skills/install.cjs --recommend` |
| A set for one architecture | `node ~/cartridge-compass-skills/install.cjs --agent claude --profile hybrid` |
| Single skills on or off | `node ~/cartridge-compass-skills/install.cjs --agent claude --enable sfcc-scapi --disable sfcc-ocapi` |
| To see what is on, and why | `node ~/cartridge-compass-skills/install.cjs --agent claude --status` |

On Windows use `"$HOME\cartridge-compass-skills\install.cjs"`. The choice is saved in `compass.skills.json`.

Profiles: `core`, `sfra`, `headless`, `hybrid`, `legacy`, `all`. Single skills, such as SCAPI and OCAPI, switch separately, per project or for all your projects. Nothing is detected and changed on its own. Details: [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Tell it about your sites

Without cartridge paths the skills still work and say that precedence is unknown. For per-site answers, choose one of two ways:

| | Option A: official B2C CLI | Option B: manual setup |
|---|---|---|
| Choose it when | You have the B2C CLI configured, or can get a Client ID and Client Secret for it | You do not have the B2C CLI and do not plan to set it up |
| Where the paths come from | The agent reads them from your Business Manager instance through the CLI | You write them into `compass.sites.json` once |
| `compass.sites.json` | Not needed | Needed, unless your repositories contain `site.xml` files |
| Keeping it current | Read again in each session | You update the file when a path changes |
| Needs | Node.js 22.19 or newer, an Account Manager API client, access to the instance | Nothing beyond these skills |

### Option A: with the official B2C CLI

1. Install and configure the CLI with your Client ID, Client Secret, hostname, short code and tenant ID. Follow the **[B2C CLI setup guide](docs/B2C-CLI-SETUP.md)**.
2. Check that `b2c sites list` shows your sites.
3. Ask your agent: *"Orient yourself in this SFCC project. Get the cartridge paths with the B2C CLI."*

You do not need to create or maintain `compass.sites.json`. The agent uses read-only CLI commands. The bundled script itself never contacts an instance.

### Option B: manual setup, without the CLI

Add `compass.sites.json` to the project root:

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
| `gate commit`, `gate push`, `gate pr` | Findings in a change, sites reached, removed interfaces, project checks that still have to run. Exits with 1 when blocked and 2 when it could not check |
| `audit security`, `audit performance`, `audit quality` | The same rules over the whole code base |
| `deps` | Cartridges that require each other by name, cycles, `superModule` without a base |
| `metadata --find c_name` | Where a custom attribute, system object extension or custom object type is defined in metadata XML. `Product.c_name` limits it to one object type |

Add `--json` for structured output, `--site A,B` to limit sites, `--path a:b:c` to test one path, `--base <ref>` to compare a gate with another branch.

## How the agent uses it

1. The agent loads only each skill's name and description at startup, about 100 to 150 tokens per skill. A profile keeps the list short.
2. When a task matches, it reads that skill's instructions, about 1,000 to 2,000 tokens.
3. It runs the bundled script for facts and reads a reference file only when needed.
4. With Salesforce's `b2c project` command installed, `sfcc-what-runs` feeds it each site's path for a deeper trace.
5. With `b2c validate` and `b2c security scan` installed, `sfcc-verify-api`, `sfcc-review` and `sfcc-sentinel` use them as local, read-only checks.

## Safe by design

- The script reads source files only. It never writes. `gate` also runs read-only Git commands, and never your project's scripts. With team context on, it also reads the context folder and a small local settings file, and runs read-only `git log` and `git status` to check who did the work before a name goes into an entry.
- It never reads `dw.json`, `.env` files, keys or certificates.
- It never contacts an instance or the network.
- `sfcc-instance-safety` tells the agent which `b2c` commands and MCP tools are read-only and which change an instance, and recommends Salesforce's Safety Mode (`READ_ONLY`, `confirm` rules) so the tools enforce it.
- The installer copies skill folders, removes the ones you turn off, and never touches a skill it did not install.
- No dependencies.

Details: [SECURITY.md](SECURITY.md).

## Limits

Static analysis sees local code. It does not see computed route or template names, code loaded with `importScript`, Business Manager configuration, content on the instance, or repositories that were not scanned. Every answer says so. Skills guide an agent, and an agent can still be wrong. Review changes before they ship. What was tested, and what was not, is in [docs/VALIDATION.md](docs/VALIDATION.md).

## Documentation

| Guide | For |
|---|---|
| **[SETUP.md](SETUP.md)** | **Complete setup guide for macOS and Windows, step by step** |
| **[docs/B2C-CLI-SETUP.md](docs/B2C-CLI-SETUP.md)** | **Install and configure the official B2C CLI and MCP tools (optional)** |
| [docs/SKILLS.md](docs/SKILLS.md) | Every skill, with prompts, and which SFCC feature it covers |
| [docs/CONFIGURATION.md](docs/CONFIGURATION.md) | Profiles, turning skills on and off, gate settings |
| [docs/SENTINEL.md](docs/SENTINEL.md) | Checks before commit, push and pull request, with all rules |
| [docs/EXAMPLES.md](docs/EXAMPLES.md) | SFRA, PWA Kit, hybrid and legacy examples |
| [docs/SFCC-RESEARCH.md](docs/SFCC-RESEARCH.md) | Platform facts and their official sources |
| [docs/REFERENCE-ANALYSIS.md](docs/REFERENCE-ANALYSIS.md) | What was learned from the Ponytail project |
| [docs/VALIDATION.md](docs/VALIDATION.md) | What was tested, what was not, known limits |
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
