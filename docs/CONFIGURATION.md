# Configuration

Choose which skills are on, for one project or for all of them, and set the rules of the commit, push and pull request gate.

## The short version

```bash
node ~/cartridge-compass-skills/install.cjs --recommend
node ~/cartridge-compass-skills/install.cjs --agent claude --profile sfra --dry-run
node ~/cartridge-compass-skills/install.cjs --agent claude --profile sfra
```

On Windows use `"$HOME\cartridge-compass-skills\install.cjs"`. With npx, replace `node ~/cartridge-compass-skills/install.cjs` by `npx github:gauravkr-io/cartridge-compass-skills`.

`--recommend` reads the code and suggests a profile. It changes nothing.

## Install all skills

Without any configuration every skill is on, so a plain install gives you all of them. If skills were turned off before, in this project or in your home folder, bring them all back with:

```bash
node ~/cartridge-compass-skills/install.cjs --agent claude --all
```

`--all` cannot be combined with `--profile`, `--enable`, `--disable`, `--skills` or `--uninstall`. More skills mean more descriptions in every session, so a profile is the better choice when you know the architecture.

## Profiles

Every profile includes the core skills.

| Profile | For | Skills in addition to core |
|---|---|---|
| `core` | A minimal set | None |
| `sfra` | Cartridge storefronts on SFRA, and integration cartridges | `sfcc-cartridge-build`, `sfcc-testing`, `sfcc-security-audit`, `sfcc-performance-audit`, `sfcc-health` |
| `headless` | PWA Kit and Storefront Next | `sfcc-headless-build`, `sfcc-scapi`, `sfcc-cross-repo`, `sfcc-testing`, `sfcc-security-audit`, `sfcc-performance-audit` |
| `hybrid` | SFRA or SiteGenesis pages together with a headless storefront | Everything in `sfra` and `headless` |
| `legacy` | SiteGenesis and pipelines | `sfcc-legacy`, `sfcc-ocapi`, `sfcc-cartridge-build`, `sfcc-testing`, `sfcc-security-audit`, `sfcc-performance-audit`, `sfcc-health` |
| `all` | Default | Everything, including `sfcc-team-context` |

Core: `sfcc-orient`, `sfcc-what-runs`, `sfcc-explain`, `sfcc-safe-change`, `sfcc-debug`, `sfcc-review`, `sfcc-sentinel`, `sfcc-blast-radius`, `sfcc-verify-api`, `sfcc-instance-safety`, `sfcc-toolkit`.

## Options

| Option | Effect | Writes |
|---|---|---|
| `--recommend` | Shows the detected architecture and a suggested profile | Nothing |
| `--status` | Shows each skill, on or off, and the reason. With `--agent` also what is out of date | Nothing |
| `--all` | Turns every skill on, also ones that were turned off before, in the project or the home folder | `compass.skills.json` and the skills folder |
| `--profile <name>` | Uses a profile. Earlier single choices stay | `compass.skills.json` and the skills folder |
| `--enable a,b` | Turns single skills on, on top of the profile | Same |
| `--disable a,b` | Turns single skills off | Same |
| `--scope user` | Applies the choice to all projects of this user | The same files in the home folder |
| `--skills a,b` | Copies these skills once and ignores the configuration. Removes nothing | The skills folder |
| `--dry-run` | Shows the result | Nothing |

SCAPI and OCAPI are separate switches:

```bash
node ~/cartridge-compass-skills/install.cjs --agent claude --enable sfcc-scapi --disable sfcc-ocapi
```

Start a new agent session afterwards. A running session keeps its list of skills.

## compass.skills.json

```json
{
  "profile": "hybrid",
  "enable": ["sfcc-team-context"],
  "disable": ["sfcc-ocapi"],
  "gate": {
    "commit": true,
    "push": true,
    "pr": true,
    "failOn": "high",
    "ignoreRules": ["block-scoped"],
    "ignorePaths": ["cartridges/int_vendor/"]
  }
}
```

Every key is optional.

| Key | Meaning | Default |
|---|---|---|
| `profile` | One of the profiles above | `all` |
| `enable`, `disable` | Single skills | Empty |
| `gate.commit`, `gate.push`, `gate.pr` | Whether the stage runs. A stage that is off says "NOTHING WAS CHECKED" | `true` |
| `gate.failOn` | Lowest severity that blocks: `critical`, `high`, `medium` or `low` | `high` |
| `gate.ignoreRules` | Rule names to leave out | Empty |
| `gate.ignorePaths` | Path prefixes to leave out, relative to the repository | Empty |

Order: the file in the home folder first, then the one in the project root. The project's profile replaces the home profile. For a single skill the project's choice wins. `gate` is read from the project root only, so every developer and the build server get the same result.

Commit the project file so the team shares the choice. A colleague runs the installer once to apply it. A file with an unknown name or broken JSON stops the installer and the gate with exit code 2, and nothing is changed.

## Accept a single finding

Put a comment on the line, or on the line before, with a reason:

```js
// compass-ignore open-redirect: target is checked against the list in redirectHelpers
res.redirect(req.querystring.rurl);
```

Suppressed findings stay listed in the output. The rule names are in [SENTINEL.md](SENTINEL.md).

## How switching works

A skill that is off is removed from the agent's skills folder, so the agent never sees it and it uses no context. Only folders that came from this package are touched. This works the same in Claude Code, Cursor, Copilot and Codex.

As a Claude Code plugin all skills come together, because Claude Code switches a plugin as a whole. For single skills use the installer instead of the plugin.

Turning off `sfcc-instance-safety` prints a warning. That skill tells the agent to ask before it changes an instance.
