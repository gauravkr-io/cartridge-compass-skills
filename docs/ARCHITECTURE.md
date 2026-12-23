# Architecture

How the package is built and why. For maintainers and for anyone evaluating it.

## Layout

```text
skills/<name>/SKILL.md       instructions an agent loads when a task matches
skills/<name>/scripts/       compass.mjs, copied into the skills that need facts
skills/<name>/references/    detail an agent reads only when needed
src/compass.mjs              the single source of the script
install.cjs                  checks the Node.js version, then runs install.mjs
install.mjs                  copies skills into an agent's folder
skills.catalog.json          group, profiles and summary of each skill
scripts/build.mjs            copies src/compass.mjs and LICENSE.txt into the skills
scripts/validate.mjs         checks every skill against the Agent Skills specification
scripts/check-upstream.mjs   compares the recorded Salesforce CLI version with the latest release (network)
evals/triggers.json          prompts and the skill each one should load
test/                        script and installer tests
```

## Design decisions

### D1. Skills carry no project state

**Decision.** Nothing is generated into the project. Every answer is computed from source when it is asked for.

**Why.** Generated context goes stale and needs a setup step per project. A skill that works on first use, in any agent, is easier to adopt and cannot be out of date.

### D2. One script, bundled per skill

**Decision.** `compass.mjs` is one file with no dependencies, copied by the build into each skill that runs it.

**Why.** The Agent Skills format installs skills as independent folders. A skill that depends on a file in another skill breaks when it is installed alone. Duplication is the price, and the validator fails the build when a copy is stale.

### D3. Per-site answers, grouped

**Decision.** Every resolution runs against the cartridge path of every configured site, and sites with identical answers are reported together.

**Why.** In a multi-site project the correct answer to "which file runs" is a list. Grouping keeps twenty sites readable and makes the odd one out visible.

### D4. Never guess a cartridge path

**Decision.** Paths come from explicit input, a sites file, or `site.xml` in import data. With none of these the script lists candidates and says precedence is unknown.

**Why.** A guessed order produces a confident wrong answer, which is worse than no answer.

### D5. Say what is missing

**Decision.** Cartridges that are on a site path but not in the scanned code are named in every affected answer.

**Why.** A copy in a repository the agent cannot see may win. Hiding that would make the answer look complete when it is not.

### D6. Complement the official tooling

**Decision.** The skills use Salesforce's `b2c project`, `b2c docs`, `b2c validate` and `b2c security scan` when they are installed and do not reimplement them. For platform how-to topics they hand off to the official skills (`sfcc-safe-change/references/official-skills.md`) instead of copying their content.

**Why.** Copied platform content goes stale, and the official tools are maintained by the platform owner. `docs/UPSTREAM.md` records the versions checked. The official index traces middleware chains and hook behavior in more depth for one cartridge path. This package adds the dimensions it lacks: many sites, several repositories, change impact, legacy code and a verify-first workflow.

### D7. Portable by format, not by adapter

**Decision.** One set of `SKILL.md` files follows the open specification. The installer only chooses the destination folder per agent.

**Why.** Claude Code, Cursor, GitHub Copilot and Codex all read the same format. Per-agent variants would drift apart.

### D8. Optional shared team context, written by the agent and read by the script

**Decision.** `sfcc-team-context` adds a read-only `context` command to the script. It reports facts, searches entries and validates a proposed entry. The agent writes the context files with its own edit tools, only after the developer approves the text.

**Why.** The script's promise that it never writes is tested and worth keeping, and every write to a shared file should sit behind a person's approval. The feature is off until a developer turns it on, so it adds no behavior and no output for everyone else. The format is one log and one project file, merged with Git's built-in `union` driver, so there is no database, service or per-task file. See `docs/TEAM-CONTEXT.md`.

### D9. Skills are switched by installing and removing folders

**Decision.** `compass.skills.json` records the choice, and the installer makes the skills folder match it.

**Why.** Each agent has its own way to disable a skill, or none. A folder that is not there works everywhere and costs no context. The price is one installer run after a change.

### D10. The gate reports, the agent judges, the user decides

**Decision.** `gate` matches patterns on added lines and never runs project scripts. It lists them as NOT RUN. `sfcc-sentinel` has the agent read the code, run the scripts and report real results. Nothing in the package commits, pushes or installs a Git hook.

**Why.** Pattern rules are repeatable and cannot judge intent. An agent can judge, and is tempted to claim checks it did not run. A tool that lists what is still open makes that visible. Running unknown scripts from a read-only tool would break its promise.

### D11. Few rules, and the official scanner for depth

**Decision.** The rule set covers mistakes that `b2c security scan` does not see, that need site paths, or that must work without the CLI. A handful overlap on purpose, such as CSRF and query concatenation.

**Why.** D6 still holds. A long rule list creates noise, and people stop reading it.

### D12. One skill per method, not per feature

**Decision.** Forms, hooks, services and jobs are references of one build skill. Planning is a mode of `sfcc-safe-change`.

**Why.** Agents load every description in each session. More skills cost context and make the right one harder to pick.

## Resolution rules implemented

| Artifact | Rule |
|---|---|
| Controller | First `controllers/<Name>.js` on the path wins as a file. A file that extends pulls in the next one to the right. No fall-through when the action is missing |
| Pipeline | Used only when no controller of that name is on the path |
| Template, script, model | First match from the left. Lower copies run only through `module.superModule` |
| Hooks | Every registration, in path order |

Sources are listed in `skills/sfcc-what-runs/references/resolution-rules.md`.

## Extension points

| To add | Where |
|---|---|
| A script command | `main()` in `src/compass.mjs`, the help text, a test, the command table in README |
| A gate or audit rule | `RULES` and `LINE_RULES` or a `...Findings()` function in `src/compass.mjs`, a sample in `test/fixtures.mjs`, the table in `docs/SENTINEL.md` |
| A profile | `skills.catalog.json` and `docs/CONFIGURATION.md` |
| An architecture signal | `architectureOf()` in `src/compass.mjs` and `skills/sfcc-orient/references/architecture-signals.md` |
| A `context` subcommand | `contextCommand()` in `src/compass.mjs`, a test in `test/context.test.mjs`, the table in `docs/TEAM-CONTEXT.md` |
| An agent | `TARGETS` in `install.mjs` |
| A skill | See CONTRIBUTING.md |
