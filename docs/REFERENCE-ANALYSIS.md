# Reference analysis: Ponytail

What was learned from [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) and how it shaped this toolkit. Read at commit `c018488` (2026-12-14, 234 files). No text or code was copied.

## How Ponytail works

| Part | How it is done |
|---|---|
| Core | One short rule set that is always active, about 50 lines. A ladder: is it needed, does it exist here, does the platform have it, is a dependency installed, can it be one line, then the minimum |
| Skills | Single-purpose skills for review, audit, debt, gain and help, plus one that takes a task to a pull request and only starts when the user types it |
| Activation | A session start hook injects the rules. Another hook tracks the level while the user types. Subagents get the rules too |
| Project context | A small map of the code base from Git's file list, with a fixed character budget |
| Configuration | One level (off, lite, full, ultra). Environment variable, then a user file, then the default |
| Reports | Numbered findings: what it is, the problem, the fix, what happens if it is skipped. Must fix, should fix, nice to have. A verdict and a "not checked" part |
| Many agents | The same rule text is copied for about 20 agents, and scripts fail when copies or versions differ |
| Quality | Many tests, and benchmarks with published results |

## What was adopted, and in which form

| Idea | Here |
|---|---|
| Every finding needs a concrete case | Rule in `sfcc-sentinel`, `sfcc-security-audit` and `sfcc-debug`. Without a case it is advice |
| Verdict, consequence and "not checked" in reports | Output formats of the audit skills and Sentinel |
| Writing to GitHub needs a clear yes | Stricter: a yes for each commit, push and pull request |
| Reuse before writing | A step in all build skills, extended to platform features and existing overlays |
| Clear order of configuration files | Home file, then project file, with the reason for each skill in `--status` |
| Checks against drift | The validator compares script copies, versions, catalog, README and trigger prompts |

## What was changed or left out

| Limit seen in Ponytail | Decision here |
|---|---|
| Knows no domain, so it cannot tell an override that never runs from one that does | Skills start from SFCC facts: sites, cartridge paths, running copies |
| One level for everything | Each skill can be switched, with profiles per architecture |
| No checks by code, only by instruction | `gate`, `audit` and `deps` give repeatable facts, and the agent judges them |
| No stage before commit or push | Three stages with different depth |
| Rules are injected into every session | Skills load only for matching tasks. The `AGENTS.md` block stays optional |
| Hooks and one adapter per agent | One format and one installer (decision D7), so nothing runs without being asked |

## Resulting architecture

```text
Agent
  |  loads a description, then SKILL.md when the task matches
  v
skills/            method and judgement      22 skills, switched by profile
  |  runs
  v
compass.mjs        repeatable facts         read-only, no dependencies, no network
  |  reads
  v
source, Git, compass.sites.json, compass.skills.json

b2c CLI, b2c docs  platform facts and deeper scans, when installed
```

The reasons for each choice are in [ARCHITECTURE.md](ARCHITECTURE.md).
