# Security

## Reporting

Report vulnerabilities privately to the repository owner through GitHub's private vulnerability reporting, not in a public issue.

## Security model

| Concern | Protection |
|---|---|
| Credentials | The script never opens `dw.json`, `.env` files, `*.pem`, `*.key`, `*.p12`, `*.pfx` or `*.jks`. A test plants a `dw.json` and proves nothing from it is printed |
| Writing to your project | The script has no write calls. A test proves the folder is unchanged after every command, including every `context` subcommand. Team context files are written by the agent, only after the developer approves the exact text |
| Team context content | `context check` rejects common secret patterns and flags personal data before an entry is shown. The developer reads every entry before it is written. The folder is shared through Git, so keep confidential business facts out of it |
| Network | The script and the installer make no network requests and have no dependencies |
| Git | Only `gate`, `context authors` and `context check --entry` run Git, and only read commands (`diff`, `show`, `log`, `status`, `ls-files`, `merge-base`, `symbolic-ref`, `rev-parse`, `config --get`) with optional locks off, so nothing in the repository changes. Commit author names are printed and email addresses never are |
| Project scripts | `gate` lists lint, test and build commands and never runs them. A test proves it |
| Secrets in a change | `gate` reports a credential file by name without opening it, and a secret by file and line. Tests prove that the value is not printed |
| Instance changes | None. The script reads local source only. The `sfcc-instance-safety` skill tells agents to ask before any state-changing command |
| Installer scope | Writes only into the chosen skills folder, `compass.skills.json` when you change the selection and, with `--agents-md`, one marked block in `AGENTS.md` |
| Foreign skills | A skill folder that did not come from this package is never overwritten or removed |
| Large or hostile repositories | Scans stop at 60,000 files, skip files over 768 KB, and do not follow dependency or build folders |

## Limitations

- Skills are instructions to an agent. An agent can ignore them. For hard limits use your agent's permission settings and Salesforce's Safety Mode in `dw.json`.
- The script reports what it finds in local source. It can miss dependencies that are computed at runtime or configured on the instance.
- Skill scripts run with your user's permissions. Review any skill before installing it, including this one.
