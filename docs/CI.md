# Checks in continuous integration

Four read-only checks catch many SFCC problems before a pull request is merged. None of them needs credentials, an instance or the network once the tools are installed.

| Check | Tool | Catches |
|---|---|---|
| Import XML is valid | `b2c validate` | Wrong element order, bad values, misspelled attributes in catalogs, price books, metadata and site archives |
| Code is not obviously unsafe | `b2c security scan` (preview) | Open redirects, query injection, weak crypto, hardcoded credentials, POST routes without CSRF checks |
| The change follows the platform rules | `compass.mjs gate pr` from this package | Lost middleware, edited base files, secrets, broken hook registrations. See [SENTINEL.md](SENTINEL.md) |
| Which sites a change reaches | `compass.mjs impact` from this package | Shared cartridge edits that reach every brand, and files that are shadowed on a site |

The first two are part of Salesforce's B2C CLI. The other two are the script bundled with `sfcc-sentinel` and `sfcc-blast-radius`. The gate lists your lint, test and build commands and does not run them, so keep those steps in the workflow. Nothing here deploys, activates or imports. Keep those steps in a separate, protected workflow.

## GitHub Actions example

```yaml
name: SFCC checks
on: pull_request

permissions:
  contents: read
  security-events: write   # only for the SARIF upload

jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: SalesforceCommerceCloud/b2c-developer-tooling/actions/setup@v2

      - name: Validate import XML
        run: b2c validate site_template

      - name: Security scan
        run: b2c security scan --fail-on high --format sarif --output security.sarif

      - uses: github/codeql-action/upload-sarif@v4
        if: always()
        with:
          sarif_file: security.sarif

      - name: Gate for the pull request
        env:
          BASE_REF: ${{ github.base_ref }}
        run: node .claude/skills/sfcc-sentinel/scripts/compass.mjs gate pr --base "origin/$BASE_REF" --root .

      - name: Sites reached by this change
        env:
          BASE_REF: ${{ github.base_ref }}
        run: |
          SCRIPT=.claude/skills/sfcc-blast-radius/scripts/compass.mjs
          {
            echo '## Sites reached by this change'
            (git diff --name-only "origin/$BASE_REF...HEAD" | grep '/cartridge/' || true) | while read -r file; do
              echo
              echo "### $file"
              echo '```text'
              node "$SCRIPT" impact "$file" --root . || true
              echo '```'
            done
          } >> "$GITHUB_STEP_SUMMARY"
```

Adjust these to your project:

- `site_template` is the folder that holds your import data. Pass any folder or file.
- The impact step needs the script on the runner, so the installed skills must be in the repository. The license allows this in private repositories shared with your team, and not in a public one. See step 5 of [SETUP.md](../SETUP.md). In a public repository, skip this step. The first two checks do not need this package.
- Site-by-site answers need cartridge paths. Commit `compass.sites.json`, or keep `sites/<id>/site.xml` import data in the repository (see "Tell it about your sites" in the README). Without them, the report lists candidates and says that precedence is unknown.
- The step prints to the job summary and never fails the build. A reviewer reads it. Add your own rule if you want a gate, for example failing when a change reaches every configured site.

## Accepting existing findings

A project with years of code will have findings on day one. Do not turn the scan off. Record them once and fail only on new ones:

```bash
b2c security baseline
git add .b2c-security-baseline.json
```

The scan picks the file up automatically. Entries match on the rule, the file and the text of the line, so they survive code moving up or down, and editing a line makes its finding new again. Review the baseline file in pull requests like any other change. A growing baseline is a smell.

To leave out the SFRA and SiteGenesis reference cartridges, add `--exclude-reference-cartridges`. To accept one finding in place, add a comment that names the rule on the line before it. See the official [Code Security](https://github.com/SalesforceCommerceCloud/b2c-developer-tooling/blob/main/docs/guide/code-security.md) guide.

## Notes

- `b2c security scan` is a preview. Rules, output fields and flags can change between CLI releases. Pin the CLI version in the setup action if you need stable output.
- `b2c validate` checks against schemas bundled with the CLI for one platform version. A very new platform feature can fail validation until the CLI catches up. Check the documentation before changing the file.
- The Node.js version needed by the official tools is newer than the one this package needs. This package runs on Node.js 18.17 or newer. The B2C CLI needs 22.19 or newer. The setup action installs its own.
- For deployment automation, use the official CI/CD guide and the instance-safety rules in the `sfcc-instance-safety` skill. Never print secrets in a workflow log.
