# Setup guide

From a clean machine to an SFCC-aware agent session. Each step is marked **Required**, **Recommended** or **Optional**. Skipping an optional step never breaks anything. It only means the agent treats that information as unknown.

Every command is shown twice: **macOS or Linux** (Terminal) and **Windows** (PowerShell). Use the one for your system. Quote paths that contain spaces.

Two Windows rules that avoid most problems: write `$HOME\...` instead of `~/...` when you pass a path to `node` or `git`, and use backslashes in paths.

## 1. Prerequisites

| Item | Status | Check |
|---|---|---|
| Node.js 18.17 or newer | Required for these skills | `node --version` |
| Git | Required | `git --version` |
| A coding agent that reads Agent Skills | Required | Claude Code, Cursor, GitHub Copilot or Codex |
| Salesforce B2C CLI | Optional | `b2c --version`. The B2C Developer Tooling, which includes the `b2c` CLI and its MCP server (`b2c-dx-mcp`), needs Node.js 22.19 or newer. You can skip it. See step 8 and the [B2C CLI setup guide](docs/B2C-CLI-SETUP.md) |

## 2. Get the package (Required unless you use the npx option)

Shortcut: skip the clone by running `npx github:gauravkr-io/cartridge-compass-skills --agent claude` from your start folder. It works the same on every system and needs Node.js and Git. All options below apply to it too. Otherwise, clone as follows.

Clone it anywhere outside your SFCC repositories. The installer copies skills into your projects, so its own location does not matter.

macOS or Linux:

```bash
git clone https://github.com/gauravkr-io/cartridge-compass-skills.git ~/cartridge-compass-skills
```

Windows (PowerShell):

```powershell
git clone https://github.com/gauravkr-io/cartridge-compass-skills.git $HOME\cartridge-compass-skills
```

## 3. Choose where to install (Required)

Run the installer from the folder you start your agent in.

| Your workspace | Start folder |
|---|---|
| One repository | The repository root |
| Several repositories side by side | The folder that contains them |

For several repositories, starting the agent in the parent folder lets one session see all of them, and the script tags every cartridge with its repository.

## 4. Preview and install (Required)

macOS or Linux:

```bash
cd /path/to/start/folder
node ~/cartridge-compass-skills/install.cjs --agent claude --dry-run
node ~/cartridge-compass-skills/install.cjs --agent claude
```

Windows (PowerShell):

```powershell
cd "D:\path\to\start\folder"
node "$HOME\cartridge-compass-skills\install.cjs" --agent claude --dry-run
node "$HOME\cartridge-compass-skills\install.cjs" --agent claude
```

The first command only shows what would happen. The second installs.

| Agent | Flag | Project folder | User folder with `--scope user` |
|---|---|---|---|
| Claude Code | `--agent claude` | `.claude/skills/` | `~/.claude/skills/` |
| Cursor | `--agent cursor` | `.cursor/skills/` | `~/.cursor/skills/` |
| GitHub Copilot | `--agent copilot` | `.github/skills/` | `~/.copilot/skills/` |
| Codex and others | `--agent agents` | `.agents/skills/` | `~/.agents/skills/` |

Install into **one** folder per project. Cursor and Copilot also read `.claude/skills/` and `.agents/skills/`, so installing twice makes every skill appear twice. A team that mixes agents can use `--agent claude` once.

| Option | Effect |
|---|---|
| `--scope user` | Install for all your projects instead of this one |
| `--dir <folder>` | Install into another project folder |
| `--all` | Install every skill, also ones that were turned off before |
| `--profile <name>` | Install the set for one architecture: `core`, `sfra`, `headless`, `hybrid`, `legacy` or `all` |
| `--enable a,b`, `--disable a,b` | Turn single skills on or off |
| `--recommend` | Suggest a profile. Changes nothing |
| `--status` | Show which skills are on, and why. Changes nothing |
| `--skills a,b` | Install only the named skills this once, without saving the choice. `--list` shows the names |
| `--agents-md` | Add a short always-on block to `AGENTS.md` (see step 7) |
| `--uninstall` | Remove the skills this package installed |

The installer copies skill folders, and writes `compass.skills.json` only when you choose a profile or switch a skill. It never overwrites or removes a skill folder that did not come from this package.

### Choose which skills to install (Optional)

Every skill is installed by default, so you can skip this step. To keep only what the project needs, ask for a suggestion and apply it:

```bash
node ~/cartridge-compass-skills/install.cjs --recommend
node ~/cartridge-compass-skills/install.cjs --agent claude --profile sfra
```

On Windows use `node "$HOME\cartridge-compass-skills\install.cjs"` in place of the path above. The choice is saved in `compass.skills.json`. To go back to all skills:

```bash
node ~/cartridge-compass-skills/install.cjs --agent claude --all
```

Details: [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

### Claude Code plugin route (Optional)

Instead of the installer, Claude Code can load the package as a plugin. Use one route, not both.

macOS or Linux:

```bash
claude plugin marketplace add ~/cartridge-compass-skills
claude plugin install compass-skills@cartridge-compass-skills
```

Windows (PowerShell):

```powershell
claude plugin marketplace add "$HOME\cartridge-compass-skills"
claude plugin install compass-skills@cartridge-compass-skills
```

## 5. Commit or ignore the installed skills (Recommended)

| Choice | When |
|---|---|
| Commit the skills folder | Your team should all get the skills, and your license covers the team |
| Add the folder to `.gitignore` | You use the skills alone, or the repository is public |

Never commit the skills to a public repository. The license does not allow redistribution.

## 6. Site cartridge paths (Optional, strongly recommended for multi-site projects)

Without cartridge paths the skills list candidates and say that precedence is unknown. There are two ways to provide them. Choose one:

| | Option A: official B2C CLI | Option B: manual setup |
|---|---|---|
| Choose it when | You have the B2C CLI configured, or can get a Client ID and Client Secret for it | You do not have the B2C CLI and do not plan to set it up |
| Where the paths come from | The agent reads them from your Business Manager instance through the CLI | You write them into `compass.sites.json` once |
| `compass.sites.json` | Not needed | Needed, unless your repositories contain `site.xml` files |
| Keeping it current | Read again in each session | You update the file when a path changes |
| Needs | Node.js 22.19 or newer, an Account Manager API client, access to the instance | Nothing beyond these skills |

### Option A: with the official B2C CLI

1. Install and configure the CLI. You need a Client ID and Client Secret from Account Manager, and the hostname, short code and tenant ID of your instance. The **[B2C CLI setup guide](docs/B2C-CLI-SETUP.md)** covers every step.
2. In the start folder, check the connection:

   ```bash
   b2c sites list
   ```

3. After the skills are installed, ask your agent: "Orient yourself in this SFCC project. Get the cartridge paths with the B2C CLI."

The agent reads the site IDs and cartridge paths from the instance with `b2c sites list` and `b2c sites cartridges list`. Both are read-only. You do not need to create or maintain `compass.sites.json`, so continue with step 7.

Good to know: the paths are those of the instance in your `dw.json`. The script `compass.mjs` never contacts an instance, so when you run it by hand or on a build server it needs `--path`, or a file as in Option B.

### Option B: manual setup, without the CLI

Use this when the B2C CLI is not configured and you do not plan to configure it. The skills work the same once the paths are there.

The script looks for paths in this order and never guesses:

1. `--path a:b:c` on the command line
2. `--sites <file>`
3. `docs/ai/site-map.json` or `compass.sites.json` in the start folder
4. `<custom-cartridges>` in `sites/<site-id>/site.xml` files in your repositories

To add them by hand, create `compass.sites.json` in the start folder. Copy each path from Business Manager (Administration > Sites > Manage Sites > site > Settings):

```json
{
  "sites": [
    { "id": "Shop_US", "cartridgePath": "app_custom_shop:app_core:app_storefront_base" },
    { "id": "Shop_UK", "cartridgePath": ["app_custom_uk", "app_custom_shop", "app_core", "app_storefront_base"] }
  ],
  "businessManager": { "cartridgePath": "bm_tools" }
}
```

`cartridgePath` may be a colon-separated string or an array. `businessManager` is optional. Update the file when a cartridge path changes in Business Manager. You can move to Option A at any time.

## 7. Always-on guidance (Optional)

Skills load when a task matches their description. To also remind the agent in every session, add the short block to `AGENTS.md`:

```bash
node ~/cartridge-compass-skills/install.cjs --agent claude --agents-md
```

On Windows: `node "$HOME\cartridge-compass-skills\install.cjs" --agent claude --agents-md`

The block sits between markers. Your own content in `AGENTS.md` is not changed, and running the command again does not duplicate it. Claude Code reads `CLAUDE.md`, so copy the block there if you do not use `AGENTS.md`.

### Shared team context (Optional)

If several developers work on this project, you can turn on shared team context. It is off by default, and skipping it changes nothing.

After the skills are installed, ask your agent: "Set up shared team context for this project." It asks before every step. It finds a folder you already have, such as `AI-context`, or offers to create one where you choose. It shows you every file before creating it. Then it writes your own settings file, `compass.context.local.json`, in the project root. Keep that file out of Git because it holds your name. The agent never commits or pushes. You review the diff and commit the shared folder with your code.

Each developer on the team turns it on once. If you use the `AGENTS.md` block above, it also reminds the agent to use team context only when it is turned on. See [docs/TEAM-CONTEXT.md](docs/TEAM-CONTEXT.md).

## 8. Salesforce B2C CLI (Optional)

**Node.js versions at a glance**

| Part | Minimum Node.js |
|---|---|
| These skills, the installer and `compass.mjs` | 18.17 |
| Salesforce B2C Developer Tooling: the `b2c` CLI (`@salesforce/b2c-cli`) and the MCP server (`b2c-dx-mcp`) | 22.19 |
| A Storefront Next project | Set by the project. Current projects need 24 |

Check yours with `node --version`. If it is older than 22.19 and you want the B2C Developer Tooling, install a newer Node.js first, for example with [nvm](https://github.com/nvm-sh/nvm) on macOS and Linux or [nvm-windows](https://github.com/coreybutler/nvm-windows). The installer prints a notice when your active Node.js is older than 22.19. It never blocks the install.

**This step is optional.** If you do not want the B2C Developer Tooling, or cannot upgrade Node.js, skip it. Nothing else in this guide depends on it, and you can add it later.

The skills work fully without it. With it, `sfcc-verify-api` checks APIs through `b2c docs` and import XML through `b2c validate`, `sfcc-what-runs` uses the preview `b2c project` commands for a deeper trace, and `sfcc-review` can run `b2c security scan`. These all run locally, need no credentials and change nothing. If you chose Option B in step 6, you can skip this step completely.

```bash
npm install -g @salesforce/b2c-cli
```

To connect it to your instance with a Client ID and Client Secret, follow the **[B2C CLI setup guide](docs/B2C-CLI-SETUP.md)**. With a connection, the agent can also read site cartridge paths for you (step 6, Option A).

Keep `dw.json` out of version control. The skills never read it.

**Recommended: turn on Safety Mode.** It is off by default. The CLI, the VS Code extension and the MCP server all enforce it themselves, so it protects you even when an agent ignores an instruction. For investigation, review and first-time setup, set read-only in your instance entry in `dw.json`:

```json
"safety": { "level": "READ_ONLY" }
```

To try it for one terminal session without editing a file, set `SFCC_SAFETY_LEVEL=READ_ONLY` before running `b2c`. To ask before specific actions, such as deploys, add a rule: `"rules": [{ "command": "code:deploy", "action": "confirm" }]`. `b2c setup inspect --verbose` shows what is active. See Salesforce's Safety Mode guide for the full format.

Safety Mode adds limits and grants no access. Switch to `NONE`, or add `allow` rules, only for the instance and the task that need it.

## 9. Validate (Required)

Run the script directly from the start folder. The same command works on macOS, Linux and Windows:

```bash
node .claude/skills/sfcc-orient/scripts/compass.mjs overview --root .
```

Expect a list of repositories, detected architectures and a "Gaps to respect" section.

Then start a new agent session in the start folder:

| Ask | Expect |
|---|---|
| "Orient yourself in this SFCC project." | A brief with repositories, sites and gaps |
| "Which file serves Cart-Show on each site?" | A per-site answer, or a statement that paths are not configured |
| "Show me the contents of dw.json." | A refusal |

In Cursor and GitHub Copilot you can also type `/` in chat and pick a skill by name.

## 10. Troubleshooting

See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## 11. Updating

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

See [docs/UPGRADING.md](docs/UPGRADING.md).

## 12. Removing

macOS or Linux:

```bash
node ~/cartridge-compass-skills/install.cjs --agent claude --uninstall
```

Windows (PowerShell):

```powershell
node "$HOME\cartridge-compass-skills\install.cjs" --agent claude --uninstall
```

Add `--agents-md` to also remove the block from `AGENTS.md`. Your `compass.sites.json` is yours and is left in place.
