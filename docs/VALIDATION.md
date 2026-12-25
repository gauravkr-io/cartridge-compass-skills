# Validation report

For versions 3.0.0 to 3.0.2. The checks ran on 2026-12-23. Versions 3.0.1 and 3.0.2 change only documentation, skill text, the license and the version number. It lists what was run, what was not, and the known limits.

**In short:** the script, the installer and the package checks are tested automatically. The skills were checked for structure, sources and working code examples. They were not tested on a live SFCC instance, and how agents behave with them was not measured.

## What was run

| Check | Result |
|---|---|
| Full test suite, Node.js 24 on macOS | 85 tests, all pass |
| Full test suite, Node.js 18.17.1 on macOS | 85 tests, all pass |
| GitHub CI for the 3.0.0 commit: Windows, Linux and macOS, each with Node.js 18, 22 and 24 | All nine runs pass |
| Commands, options, MCP tools and official skill names compared with B2C CLI 2.19.0 | All exist. See [UPSTREAM.md](UPSTREAM.md) |
| Validator: format, names, versions, links between files, script copies, catalog, README, trigger prompts, writing style | 22 skills, 0 errors |
| `claude plugin validate` | Passed. One warning about an install line in the README |
| Official links in the skills, documents and script | 60 addresses opened. Five were wrong and were corrected, then opened again |
| Every rule switched off, one at a time | A test fails for each of the 42 rules |
| Unit test examples in `sfcc-testing` | Run with mocha, chai and proxyquire. 6 of 6 pass |

## Sample projects

They are in `test/fixtures.mjs` and are written to a temporary folder for each test.

| Project | Scenario | What is proven |
|---|---|---|
| `sfra` | A healthy SFRA storefront | Audit reports nothing. All gate stages, sites reached, removed routes and files |
| `pwaKit` | PWA Kit | Audit reports nothing. A secret is allowed in `app/ssr.js` and reported in a component |
| `scapiAndOcapi` | Custom API, API hook and an old OCAPI call | Only the OCAPI call is reported. The profile suggestion adds `sfcc-scapi` |
| `hybrid` | SFRA and PWA Kit in one repository | Both are detected, and the hybrid profile is suggested |
| `risky`, `messy` | Security and performance problems, broken wiring | Each planted problem is found, and nothing else |
| `legacy` | SiteGenesis, pipelines, a dependency cycle, a missing cartridge | Cycle, missing target, broken hook, deprecated registry |

## Public code

| Repository | Result |
|---|---|
| Adyen for SFCC, 348 files | The first run gave about 1,500 lines of `let` and `const` notes. That rule now reports once per file. Salesforce's scanner found a query built in a variable that ours missed. The rule was corrected and now reports it |
| Algolia for SFCC, 101 files | Three places with encoding switched off, and `let` and `const` notes |
| PWA Kit, 1,430 files | The first run reported mock data and build scripts. Those are now recognized |

On the `risky` project the B2C CLI 2.19.0 scanner reported four findings. All four are also reported here. This is one small project, not a measure of accuracy.

## Trying to break it

1,632 runs with dummy data, on top of the test suite:

- **Damaged projects.** 19 kinds of wrong or broken JSON in every configuration file, binary files, unreadable files, link loops, unusual names, Windows line endings, very long lines.
- **Unusual Git states.** No commits, detached head, merge conflict, worktree, deleted and renamed folders, file names with line breaks and quotes, personal Git settings that change the diff format, 1,500 changed files.
- **Installer.** Every agent with every profile, wrong settings in the project and home folder, a read-only folder, a file in the way.
- **B2C CLI route.** A stand-in for `b2c` that returns the documented JSON.

Three problems were found and corrected: the scan could hang on lines of several hundred thousand characters, the installer printed a stack trace for a read-only folder or a file in the way, and it crashed on one invalid agent name. After the corrections no run crashed, hung, changed a project file or printed a planted secret.

This shows that the tool is robust against these cases. It does not prove that no other case exists.

## On the SFRA source

Run on a copy of a project with the complete SFRA base, a custom cartridge and two integration cartridges:

- **Resolution.** 191 answers (125 routes, 66 files) agreed with a separately written resolver.
- **Planted mistakes.** A removed CSRF check, a removed login check, a missing `next()`, a query built from input, a missing hook script and more. All were reported, and harmless changes were not.
- **History.** 52 of its commits were checked with `gate pr`. None failed, and the slowest took under one second.
- **SFRA as new code.** 16 POST routes of the base have no CSRF check. Salesforce's scanner and `audit` report the same 16. They come from Salesforce, so expect them when you copy a base controller.

Four corrections came from this: a route with only `generateToken` counted as protected, a deleted security check and a missing `next()` were not reported and now have their own rules, and `unescaped-output` no longer reports form field attributes, which SFRA encodes itself. That took its findings on the SFRA templates from 277 to 36.

## Selection and safety

Tested: every profile suggestion, switching SCAPI and OCAPI separately, home and project order, repeated installs, dry run, broken configuration, skills from other sources left alone, and that a skill names a fallback when another one is off. Also tested: project scripts are not run, credential files are not opened, secret values are not printed, and a gate that cannot compare exits with 2.

## Speed

On a generated repository with 5,000 script files: `gate commit` 0.1 seconds, `audit` 0.4 seconds, `deps` 0.1 seconds.

## Not tested

- **Agent behavior.** `evals/triggers.json` has prompts for each skill, but no runner. Whether an agent picks the right one of 22 skills, and follows it, is not measured.
- **Site paths through the B2C CLI.** The commands and their output fields were read in the CLI source. The flow was run with a stand-in for the CLI, not against an instance.
- **A live instance.** Nothing was deployed. Services, jobs, custom APIs and forms from the examples did not run on SFCC.
- **PWA Kit examples.** The component and test examples follow the public template and were not executed.
- **The optional Git pre-commit hook on Windows.** The test suite passes there, but the hook itself was not tried.
- **Storefront Next projects**, apart from detection.

## Known limits

- Rules match patterns. They miss problems and report code that is fine. Payment callbacks without CSRF are the typical false alarm.
- Middleware kept in a variable or an array is not resolved, so its protection can look missing.
- Wiring checks (hooks, custom APIs, caches) read the files on disk, not the staged version.
- Files that look like tests or mock data are not checked for secrets. `.env.example` files are not opened.
- A query text built in a variable is followed one step in the same file. `b2c security scan` follows it further.
- Lines over 5,000 characters, as in compiled code, are not checked, also not for secrets. The output says so.
- Removed interfaces are found by text. A moved function can look removed.
- `deps` sees only requires with a fixed cartridge name.
- With the Claude Code plugin, single skills cannot be switched.

## Possible next steps

- Measure skill selection with a live agent, using the prompts in `evals/`.
- Compare the gate with real pull requests of a project.
- Read staged content for the wiring checks.
