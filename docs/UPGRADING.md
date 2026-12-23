# Versions and upgrading

## Versions

One version number covers the package, the Claude Code plugin manifest and every skill. It is in `package.json`, `.claude-plugin/plugin.json` and the `metadata.version` of each `SKILL.md`.

| Change | Version bump |
|---|---|
| A skill removed or renamed, a script command or option removed, output a skill depends on changed, or a release that clearly widens what the package is, such as 3.0.0 | Major |
| A new skill, command, option or agent | Minor |
| Corrections and fixes | Patch |

## Upgrading

macOS or Linux:

```bash
git -C ~/cartridge-compass-skills pull
cd /path/to/your/project
node ~/cartridge-compass-skills/install.cjs --agent claude
```

Windows (PowerShell):

```powershell
git -C "$HOME\cartridge-compass-skills" pull
cd "D:\path\to\your\project"
node "$HOME\cartridge-compass-skills\install.cjs" --agent claude
```

The installer replaces each installed skill folder with the new version. Start a new agent session afterwards.

If you edited an installed skill, your edits are replaced. Keep project-specific rules in your own `AGENTS.md` or `CLAUDE.md`, not in the installed skills.

Your `compass.sites.json` is never touched.

### New skills and your selection

- Without a `compass.skills.json`, an upgrade also installs the skills that are new in that version.
- With one, the upgrade follows it. A new skill appears only when your profile includes it. Use `--status` to see what is off, `--enable <skill>` to add one, or `--all` for everything. See [CONFIGURATION.md](CONFIGURATION.md).
- If you installed with `--skills`, use the same list again. A plain install adds the other skills.

## Rolling back

Check out the previous tag in the package folder and run the installer again. Version 2.0.0 and older do not read `compass.skills.json` and do not remove newer skills, so run `--uninstall` with the newer version first.
