---
name: sfcc-cartridge-build
description: Build server-side Salesforce B2C Commerce (SFCC) features in cartridges: SFRA controllers, middleware, ISML, models and decorators, forms, web services, hooks, jobs, custom objects and caching, also as the back end of a headless storefront. Use when the user asks to add a route, page, form, model, integration, job step, custom object or new cartridge, or to connect an external service in SFRA.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Build in cartridges

sfcc-safe-change decides where the code goes. This skill covers what a good implementation looks like once that is known.

## You need first

- The architecture of the area. For SiteGenesis or pipelines use sfcc-legacy. For React storefront code use sfcc-headless-build. Cartridges behind a headless storefront belong here: hooks, services, jobs and custom APIs.
- The target cartridge and the sites it reaches (sfcc-safe-change, sfcc-blast-radius).
- An existing example of the same kind of code in this project. Find one and follow it. Project style beats the examples here.

## Method

1. Write down the request flow in one line, for example "PDP button, POST Wishlist-Add, helper, ProductListMgr, JSON response".
2. For each step, look for what exists: helper, model, decorator, service, form, template. Extend before you create.
3. Read the reference for the kinds of code you touch:
   - Routes, middleware, ISML, models, forms, page caching: [references/pages-and-data.md](references/pages-and-data.md)
   - Services, hooks, jobs, custom objects, new cartridges: [references/integrations-and-jobs.md](references/integrations-and-jobs.md)
4. Verify every `dw.*` name that is new to the project (sfcc-verify-api).
5. Write the code, its failure path and its test together (sfcc-testing).
6. Confirm the new copy runs on the intended sites (sfcc-what-runs).

## Rules for all server code

| Rule | Why |
|---|---|
| CommonJS with `require` and `module.exports` | Server scripts have no `import` or `export` |
| Prefer `var` when the project has no rule of its own | Salesforce recommends it over `let` and `const` for server scripts |
| Controllers stay thin. Logic goes in helpers and models | Controllers can only be tested against an instance. Models and helpers run in unit tests |
| Use `*/cartridge/...` to get the winning copy, `~/cartridge/...` for this cartridge, `module.superModule` for the next lower copy | A cartridge name written into a `require` ties the code to one cartridge |
| Change persistent data only inside `Transaction.wrap` or begin and commit, and keep it short | A remote call inside a transaction can block other shoppers |
| Never catch and ignore a quota exception | The quota protects the instance. Reduce the usage |
| No site ID, locale, currency or host in shared code | Use a site preference, a site cartridge or a service credential |
| Log an identifier, never personal or payment data | Logs are widely readable |

## Output

Before writing: the flow, the files to add or change with their cartridge, what is reused, and what has to be configured on the instance. After writing: the same list as done, the tests and how to run them, the sites reached, and what was not verified. Name every item that code alone does not create, such as metadata, a service, a job definition or a cartridge path entry.

## Validation

- Each new route has the right verb, HTTPS where personal data is involved, CSRF on state changes, a login check where needed, and `next()` on every path.
- Each external call has a timeout, a behavior for "service down", and a mock.
- Each `hooks.json`, `steptypes.json`, `caches.json` and form definition is valid and points at files that exist.
- `node <skill-dir>/scripts/compass.mjs gate commit --root .` from the sfcc-sentinel skill reports nothing new.

## Safety

Do not edit `app_storefront_base`, the `modules` folder or vendor cartridges. Do not deploy, import metadata, create services or run a job to try the code without a yes (sfcc-instance-safety).

If a skill named here is not installed, do that step yourself from its description and say so.
