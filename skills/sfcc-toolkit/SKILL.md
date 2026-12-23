---
name: sfcc-toolkit
description: Configure this SFCC skill set itself: list the sfcc skills, turn single skills or whole profiles (SFRA, headless, hybrid, legacy) on or off for a project or for all projects, toggle SCAPI and OCAPI separately, and set the rules of the commit, push and pull request gate. Use when the user asks which sfcc skills exist, wants to enable, disable or recommend skills, or wants to change or ignore a gate rule.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.1"
---

# Configure the toolkit

## How switching works

Agents load the skills they find in their skills folder. So a skill that is off is removed from that folder, and one that is on is copied into it. This works the same in every agent, and a skill that is off costs no context. The choice is saved in `compass.skills.json`.

| File | Applies to |
|---|---|
| `compass.skills.json` in the home folder | All projects of this user |
| `compass.skills.json` in the project root | This project. Wins over the home file. Commit it to share the choice with the team |

```json
{
  "profile": "sfra",
  "enable": ["sfcc-scapi"],
  "disable": ["sfcc-ocapi"],
  "gate": { "commit": true, "push": true, "pr": true, "failOn": "high", "ignoreRules": [], "ignorePaths": [] }
}
```

- Without a file, every skill is on.
- `profile` is `core`, `sfra`, `headless`, `hybrid`, `legacy` or `all`. Each includes `core`.
- `enable` and `disable` change single skills on top of the profile.
- `gate` is read from the project file only, so that every developer gets the same result.

## Commands

Run them in the project root. `<installer>` is `npx github:gauravkr-io/cartridge-compass-skills` or `node <clone>/install.cjs`. `--agent` is the agent in use.

| Goal | Command |
|---|---|
| Show what is on and why | `<installer> --agent claude --status` |
| Suggest a profile from the code | `<installer> --recommend` |
| Turn every skill on | `<installer> --agent claude --all` |
| Use a profile | `<installer> --agent claude --profile hybrid` |
| Turn SCAPI on and OCAPI off | `<installer> --agent claude --enable sfcc-scapi --disable sfcc-ocapi` |
| Same for all projects | add `--scope user` |
| Apply a file that a colleague changed | `<installer> --agent claude` |
| Preview | add `--dry-run` |

## Method

1. Show the status, or the recommendation when the user is unsure.
2. Explain in one line per skill what would change. Detection is a suggestion. Never apply it without a yes.
3. Run the command with `--dry-run`, show the result, and apply it after approval. It writes `compass.skills.json` and changes the agent's skills folder.
4. Tell the user to start a new session. Running sessions keep the old list.

## Rules

- Do not delete skill folders by hand, and do not touch skills from other sources. The installer leaves them alone.
- Advise against turning off sfcc-instance-safety. It keeps the agent from changing an instance without asking.
- Use `ignoreRules` only for a rule the team does not want at all. For one place use the comment `compass-ignore <rule>: <reason>`. Ignored findings are still counted in the output.
- Turning a gate stage off means that nothing is checked. The gate says so, and it must not be reported as passed.
- Installed as a Claude Code plugin, all skills come and go together. For single skills, uninstall the plugin and use the installer.

## Output

The status before and after, the file that was written, and what the user has to do next.

## Validation

Run `--status` again. No line may say "NOT INSTALLED YET" or "STILL INSTALLED".

If a skill named here is not installed, that is probably the user's choice. Do not turn it on without asking.
