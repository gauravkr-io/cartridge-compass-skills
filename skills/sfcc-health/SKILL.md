---
name: sfcc-health
description: Assess the condition of a Salesforce B2C Commerce (SFCC) code base and plan improvement: cartridge dependencies and cycles, broken hooks and custom API wiring, configuration problems, copied base files, duplicate code, dead cartridges, deprecated APIs, technical debt and refactoring steps. Use when the user asks for a health check, technical debt list, dependency map, configuration validation, upgrade readiness, or what to refactor or clean up first.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.1"
---

# Code base health, debt and refactoring

## You need first

- A map of the workspace and the site paths (sfcc-orient). Without cartridge paths, "unused" cannot be decided.
- The reason: a planned upgrade, a new team, a migration, slow delivery. Debt that does not get in the way of anything can stay.

## Method

1. Collect facts. The script only reads files.

```bash
node <skill-dir>/scripts/compass.mjs overview --root .
node <skill-dir>/scripts/compass.mjs deps --root .
node <skill-dir>/scripts/compass.mjs audit quality --root .
node <skill-dir>/scripts/compass.mjs sites --root .
```

2. Read the code behind each result. A pattern match is a lead.
3. Look for what the script does not see. See the table below.
4. Rank by cost now and risk later. Then plan small steps.

## What to look for

| Area | Signs |
|---|---|
| Dependencies | A shared cartridge that requires a brand cartridge by name, cycles, a named cartridge that is missing on a site path, `module.superModule` with nothing below |
| Overrides | Whole base files copied for a small change. Compare the copy with the base. Few differences mean that it should be an extension |
| Base | Edited `app_storefront_base`. List the differences first, because an upgrade would lose them |
| Wiring | Hook scripts that are missing, custom APIs without all three parts, job step modules that do not exist, duplicate cache IDs |
| Configuration | Preferences used in code and not defined in metadata (`compass.mjs metadata --find`), services without a definition in the repository, site-specific values in shared code |
| Platform age | OCAPI (sfcc-ocapi), `ServiceRegistry`, pipelines and SiteGenesis (sfcc-legacy), old compatibility mode, Plugin SLAS on hybrid sites |
| Headless | Overridden base files that differ little from the template, an old PWA Kit major version, unused custom APIs |
| Duplication | The same helper in several brand cartridges |
| Tests | Checkout, price and payment code without tests |
| Dead code | Cartridges on no path, templates nobody includes. Proof rules are in sfcc-legacy |

## Is it really unused?

A cartridge on no known path can still be used by a job, a Business Manager path, another repository or an instance you do not see. A route can be called from content, an email or an external system. Say "no use found in" with the places searched. Remove only after traffic logs or the owner confirm it.

## Refactoring

- Behavior stays the same. A refactoring that also fixes a bug or adds a feature is two changes.
- First a test or a recorded result for the current behavior (sfcc-testing).
- One pattern and one cartridge per pull request, with the sites it reaches (sfcc-blast-radius).
- Typical order: remove proven dead code, turn copied files into extensions, move logic from controllers into helpers, replace named requires with `*/cartridge`, unify duplicates in the shared cartridge.
- Careful with `*/cartridge`: it can load another copy than the named require did. Compare on every site.
- Do not restyle files you do not otherwise change.

## Output

```text
Summary: <three sentences: condition, biggest risk, first step>
| # | Finding | Evidence | Costs us | Effort S/M/L | Do |
Keep as it is: <odd but fine, with the reason>
Plan: <steps in order, each one pull request, each with its check>
Unknown: 
```

At most ten findings. Group the rest by kind with a count.

## Validation

Counts come from command output of this session. Each finding names a file. Each step in the plan can be released by itself and undone.

## Safety

Assessing changes nothing. Do not delete or move code as part of the assessment. Instance configuration can only be judged from exported files. Say so.

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [SFRA features and components](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-sfra-features-and-comps.html), [customizing SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-customizing-sfra.html), [custom caches](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-custom-caches.html), [hooks](https://developer.salesforce.com/docs/commerce/commerce-api/guide/extensibility_via_hooks.html).
