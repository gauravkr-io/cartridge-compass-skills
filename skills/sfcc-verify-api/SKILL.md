---
name: sfcc-verify-api
description: Stop invented or outdated platform usage in Salesforce B2C Commerce (SFCC) code. A verification protocol for dw.* Script API classes and methods, hook extension points, OCAPI and SCAPI endpoints, custom API contracts, metadata and import XML, Business Manager settings, cartridge paths and site IDs, with the OCAPI deprecation rule. Use before writing or approving code that calls a dw.* API, registers a hook, calls or defines an API endpoint, or writes metadata XML, when the user asks "does this API exist", "is this deprecated", "what is the SCAPI equivalent", or whenever you are about to rely on memory for an SFCC name, signature or setting.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Verify before you write

SFCC has many platform-specific names that look guessable and are not. A method that exists on one manager class often does not exist on its neighbor. Plausible is not verified.

## The rule

Never invent an SFCC API, class, method, hook, endpoint, metadata element, Business Manager setting, cartridge path, site ID, realm or instance URL. For each one you rely on, do one of three things: **verify it, state the uncertainty, or ask.**

## Verification ladder

Use the first tier that applies.

| Tier | Situation | How to verify | What it proves |
|---|---|---|---|
| 1 | The project already uses it the same way | Cite the file and line | That it exists. Not that it is current |
| 2 | A `dw.*` class or method not yet used here | `b2c docs read dw.catalog.ProductMgr` | Signature and deprecation status |
| 3 | An endpoint, hook, custom API rule or XML element | `b2c docs search "<topic>"`, `b2c docs schema <name>` | Official guide or schema |
| 3b | An import or export XML file you wrote or changed | `b2c validate <path>`, or the `validate_xml_schema` MCP tool | The file is well formed and matches the schema. Not that the data is right |
| 4 | None of the above works | Say exactly: "This could not be verified from the project code or official Salesforce documentation." | Nothing. Do not write code that depends on it |

`b2c docs` and `b2c validate` are part of the Salesforce B2C CLI and use documentation and schemas bundled with the CLI, so they work offline and need no credentials. If the CLI is not installed, use the official documentation at developer.salesforce.com, or tier 1, or tier 4. Do not fall back to memory and present it as fact.

## Exists is not the same as current

Old code is full of APIs that still work and are deprecated, for example `dw.svc.ServiceRegistry`. Before copying a tier 1 pattern into **new** code, check its deprecation status with tier 2. If it is deprecated, use the replacement the reference names and tell the user that existing usages remain.

## OCAPI and SCAPI

- OCAPI is deprecated as of April 2026. Salesforce has announced no end-of-life date, and says any future date would come at least two years after a formal retirement decision. Treat it as maintained for security and not extended with new features. Check the OCAPI versioning and deprecation policy before quoting a timeline.
- Do not add new OCAPI endpoints, OCAPI-only settings or new OCAPI client calls without the user's explicit agreement. Propose the SCAPI equivalent. Salesforce publishes an OCAPI to SCAPI resource mapping in "Why Use SCAPI".
- Hook extension points named `dw.ocapi.shop.*` are shared by OCAPI and SCAPI. Existing hooks with those names are not made obsolete by the deprecation.
- Server-side customization for a headless storefront is done with hooks and SCAPI custom APIs in cartridges.
- A SCAPI custom API has `cartridge/rest-apis/<api-name>/schema.yaml`, `api.json` and the implementing script. Check registration with `b2c scapi custom status` when an instance is available.

## Validate XML before it is imported

Import XML is the most common source of failures that look fine in review: a wrong element order, a misspelled attribute, a value of the wrong type. Before you hand over catalog, price book, inventory, custom object, preference or site archive XML, run:

```bash
b2c validate path/to/site_template
```

It checks every file against the bundled XSD for its namespace and exits with a failure if any file is invalid. It never contacts an instance. A file whose namespace has no bundled schema is reported as skipped, so say that it was not checked. The bundled schemas follow one platform version, and newer features may be missing, so a failure on a brand-new element is worth confirming against the documentation before changing the file.

Passing validation does not prove the data is correct. It does not check that referenced products, categories or attributes exist.

## Project facts are not guessable either

| Fact | Where it comes from | If missing |
|---|---|---|
| Cartridge path of a site | Site configuration, `site.xml` in import data, `b2c sites cartridges list --site-id <id>`, the user | Unknown. List candidates. Do not order them |
| Business Manager cartridge path | `b2c sites cartridges list --bm`, the user | Unknown |
| Site IDs, locales, currencies | Site configuration or import data | Ask |
| Custom attributes and custom objects | System and custom object metadata XML in the repository. `compass.mjs metadata --find <id>` from the sfcc-orient skill searches it, and `--find Product.c_name` limits it to one object type | Search the metadata. Do not assume an attribute exists because it would be convenient. IDs are case sensitive |
| Service IDs and credentials | Services metadata. Reference where a credential is configured, never its value | Ask |
| Site preferences | Preferences metadata | Search, then ask |

## How to report

Mark non-obvious claims so the reader can tell what kind they are:

- `[code]` seen in this project, with the file
- `[docs]` confirmed in official documentation or `b2c docs`
- `[inferred]` reasoning from evidence, not confirmed
- `[unknown]` could not be established

If the reason for a design is not in code, commit history or documentation, write "Reason unknown. Do not assume intent."

If a skill named here is not installed, do that step yourself from its description and say so.
