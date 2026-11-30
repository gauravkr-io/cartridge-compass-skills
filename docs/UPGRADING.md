# Versions and upgrading

## Versions

One version number covers the package, the Claude Code plugin manifest and every skill. It is in `package.json`, `.claude-plugin/plugin.json` and the `metadata.version` of each `SKILL.md`.

| Change | Version bump |
|---|---|
| A skill removed or renamed, a script command or option removed, output a skill depends on changed | Major |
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

## Rolling back

Check out the previous tag in the package folder and run the installer again.
