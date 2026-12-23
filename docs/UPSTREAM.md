# Upstream versions this package was checked against

The platform facts in the skills come from Salesforce documentation and the official B2C Developer Tooling. This file records which versions the skills were last checked against, so a maintainer can tell when a re-check is due.

| Source | Version | Checked |
|---|---|---|
| `@salesforce/b2c-cli` | 2.19.0 | 2026-12-23 |
| B2C Developer Tooling repository (`SalesforceCommerceCloud/b2c-developer-tooling`) | commit `109f2f4` | 2026-12-23 |
| PWA Kit (`SalesforceCommerceCloud/pwa-kit`) | 3.22.0-dev | 2026-12-23 |

What was checked at that version:

- The `b2c` commands named in the skills exist. Read-only and state-changing lists in `sfcc-instance-safety`.
- Safety Mode levels, rules, confirmation and the shared `safety.json` file.
- `b2c validate`, `b2c project`, `b2c security scan` and `b2c security baseline`.
- MCP tool names, including `scapi_execute`, `site_archive_import` and `validate_xml_schema`.
- Names of the official skills listed in `sfcc-safe-change/references/official-skills.md` and `sfcc-cross-repo/references/storefront-next.md`.
- OCAPI deprecation wording, from the OCAPI versioning and deprecation policy.

Result of the check from 2.17.0 to 2.19.0:

- Every `b2c` command and option, MCP tool and official skill named in this package still exists. Commands were compared with the CLI's own manifest.
- The Safety Mode and security rule guides did not change.
- Scope guidance changed: `sfcc.*` scopes belong in Allowed Scopes. `docs/B2C-CLI-SETUP.md` follows it.
- `site_archive_import` can return an error while the import continues. `sfcc-instance-safety` warns about it.
- New: the `b2c-agentic` plugin, `b2c search`, `b2c agentic-search` and `b2c mrt project manage-access set`.

## Checking for drift

```bash
npm run check:upstream
```

This calls the GitHub API once, so it needs network access and is not part of `npm run check`. It compares the latest published `@salesforce/b2c-cli` release with the version in the table above and exits with status 1 when upstream is newer. A scheduled workflow runs it weekly.

When it reports drift, read the CLI release notes, re-check the items above, then update the table and `CHANGELOG.md`.
