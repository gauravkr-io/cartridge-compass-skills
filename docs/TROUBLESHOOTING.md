# Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| The agent does not use a skill | The session started before the install, or the skills are in a folder this agent does not read | Start a new session. Check the folder table in SETUP.md |
| A skill is missing after an install | It is turned off in `compass.skills.json`, in the project or in the home folder | Run the installer with `--status`. It names the reason |
| `gate` exits with 2 and "cannot tell what to compare with" | No upstream and no `main`, `master` or `develop` branch | Pass `--base <branch>` |
| `gate`: "no common commit" in a build pipeline | The checkout has no history | Use `fetch-depth: 0` in the checkout step |
| `b2c security scan` reports nothing | It found no cartridges. It looks for `.project` files | Check `filesScanned` with `--json`, or pass the cartridge folders after adding `.project` files |
| Every skill appears twice | Installed into two folders the same agent reads | Uninstall from one: `install.cjs --agent <name> --uninstall` |
| A skill is missing in GitHub Copilot | The folder name and the `name` in `SKILL.md` differ | Do not rename skill folders. Reinstall |
| `Cartridge paths: NOT CONFIGURED` | No sites file and no `site.xml` found | Let the agent read the paths with the B2C CLI ([setup guide](B2C-CLI-SETUP.md)), add `compass.sites.json` (SETUP.md step 6) or pass `--path` |
| `0 repositories` or `0 cartridges` | `--root` points at the wrong folder | Pass the folder that contains your repositories |
| A cartridge is not detected | It has no `.project` file, no `<name>.properties` and no standard folder under `cartridge/` | Check that the folder has a `cartridge` subfolder with code in it |
| "On a site path but not in the scanned code" | That cartridge lives in a repository that was not scanned | Add its folder with another `--root`, or accept the stated uncertainty |
| "Cartridge names found more than once" | Two folders have the same cartridge name, for example a vendored copy | Narrow `--root` to the copy that is deployed |
| `impact`: "is not inside a scanned cartridge" | The file is outside every `--root` | Pass `--root` for the folder that contains it |
| The scan stopped after 60,000 files | A very large workspace | Pass narrower `--root` folders |
| `skipped <skill>: a different skill with this name is already there` | A skill with the same name from another source | Rename or remove the other skill, or install with `--skills` |
| The script fails with a syntax error | Node.js older than 18 | `node --version`, then upgrade |
| `ERR_REQUIRE_ESM`, or `Must use import to load ES Module` | Node.js is too old (for example version 12) and you ran `install.mjs` | Install Node.js 18.17 or newer from nodejs.org, reopen the terminal, and run `install.cjs` |
| `Cannot find module 'D:\...\~\tools\...'` on Windows | PowerShell does not expand `~` when it passes a path to `node` | Use `$HOME\cartridge-compass-skills\install.cjs` instead of `~/...` |
| `git clone` on Windows created a folder named `~` inside the current folder | Same cause, `~` is not expanded for `git` | Delete that `~` folder and clone to `$HOME\cartridge-compass-skills` |
| `node` is not recognized (Windows) | Node.js is not installed, or the terminal was opened before installing | Install Node.js LTS from nodejs.org and open a new PowerShell window |
| Path with spaces fails (Windows) | The path is not quoted | Wrap it in double quotes: `cd "D:\azadea new"` |
| The agent never mentions team context | It is off. That is the default | Ask: "Set up shared team context". See docs/TEAM-CONTEXT.md |
| `context status` says "not enabled" after setup | `compass.context.local.json` is not in the folder you pass as `--root`, or `"enabled"` is not `true` | Put the file in the project root and check it with `node .claude/skills/sfcc-team-context/scripts/compass.mjs context status --root .` |
| `context check` reports duplicate entries | A merge kept both copies of an entry | Ask the developers which to keep. Do not pick silently |
| `context check` warns about `merge=union` | The folder has no `.gitattributes` rule for the log | Create `.gitattributes` from the skill's `assets/gitattributes.template` |
| Installer warns about Node.js 22.19 | The Salesforce B2C Developer Tooling and `b2c-dx-mcp` need Node.js 22.19 or newer. The skills do not | Ignore it if you only use the skills. Otherwise upgrade Node.js from nodejs.org and reopen the terminal |
