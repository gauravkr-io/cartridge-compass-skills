# Upstream versions this package was checked against

The platform facts in the skills come from Salesforce documentation and the official B2C Developer Tooling. This file records which versions the skills were last checked against, so a maintainer can tell when a re-check is due.

| Source | Version | Checked |
|---|---|---|
| `@salesforce/b2c-cli` | 2.17.0 | 2026-12-11 |
| `@salesforce/b2c-cli`, only `docs` and `security scan` | 2.19.0 | 2026-12-23 |
| B2C Developer Tooling repository (`SalesforceCommerceCloud/b2c-developer-tooling`) | commit `2f17953` | 2026-12-11 |
| The same repository, only the security rules and skill names | commit `109f2f4` | 2026-12-23 |
| PWA Kit (`SalesforceCommerceCloud/pwa-kit`) | 3.22.0-dev | 2026-12-23 |

What was checked at that version:

- The `b2c` commands named in the skills exist. Read-only and state-changing lists in `sfcc-instance-safety`.
- Safety Mode levels, rules, confirmation and the shared `safety.json` file.
- `b2c validate`, `b2c project`, `b2c security scan` and `b2c security baseline`.
- MCP tool names, including `scapi_execute`, `site_archive_import` and `validate_xml_schema`.
- Names of the official skills listed in `sfcc-safe-change/references/official-skills.md` and `sfcc-cross-repo/references/storefront-next.md`.
- OCAPI deprecation wording, from the OCAPI versioning and deprecation policy.

## Checking for drift

```bash
npm run check:upstream
```

This calls the GitHub API once, so it needs network access and is not part of `npm run check`. It compares the latest published `@salesforce/b2c-cli` release with the version in the table above and exits with status 1 when upstream is newer. A scheduled workflow runs it weekly.

When it reports drift, read the CLI release notes, re-check the items above, then update the table and `CHANGELOG.md`.
