---
name: sfcc-ocapi
description: Maintain existing Open Commerce API (OCAPI) integrations in Salesforce B2C Commerce (SFCC) and plan their move to SCAPI. OCAPI is deprecated since April 2026. Covers Shop and Data API usage inventory, versions, hooks shared with SCAPI, locking and a step-by-step migration. Use when code calls /dw/shop or /dw/data, on OCAPI settings or faults, or when the user asks to replace or migrate OCAPI.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Maintain and migrate OCAPI

OCAPI is deprecated. It still runs, and Salesforce has not given an end date. It has said that an end of life comes at least two years after the decision is announced. So existing integrations are kept working, and new work goes to SCAPI.

## You need first

- Every place that uses OCAPI. Run `compass.mjs audit quality` from the sfcc-health skill for the `ocapi-usage` rule, and search all repositories for `/dw/shop/`, `/dw/data/` and `client_id`. External systems such as an ERP, a mobile app or a deployment script also call it. Ask, because their code is usually not here.
- For each use: Shop or Data API, version in the URL, client, resource, method, and whether hooks change the result.
- The OCAPI settings of the instance, when the user can share them. Do not read credentials.

## Decide

| Situation | Do |
|---|---|
| New feature | SCAPI (sfcc-scapi). Use OCAPI only when the mapping guide shows no equivalent, and record that reason |
| Bug in an existing OCAPI integration | Fix it in place. Do not turn a bug fix into a migration |
| Version in the URL is retired or close to it | Move to a supported version, and plan the migration |
| Deployment or job scripts on the Data API | The `b2c` CLI covers most of these |
| Function that exists only in OCAPI | Keep it, isolate it behind one module, and note it as a dependency |

Check the equivalent in Salesforce's mapping table every time. The table changes, and similar names do not mean equal behavior.

## Rules while OCAPI stays

- Settings give a client the fewest resources, methods and attributes it needs. A wildcard is a finding.
- Shop API clients in a browser never carry a secret. Data API clients stay on servers.
- Use `select` and `expand` to limit the answer, and send the resource state for conditional updates when several clients change the same resource.
- A 409 from concurrent changes can be repeated after reading again. Work out why it happens when it is frequent.
- Hooks on `dw.ocapi.shop.*` also run for matching SCAPI Shopper endpoints. A change made for one affects the other. Test both.
- OCAPI hooks have a circuit breaker too: more than 50 failures in 100 calls returns 503 for 60 seconds.

## Migration, one consumer at a time

1. List calls per consumer and map each to a SCAPI endpoint, a hook or a custom API. Mark the ones without an equivalent.
2. Plan authentication. JWT and Basic based customer login becomes SLAS. Decide how signed-in shoppers keep their session.
3. Compare real responses side by side on a sandbox: field names, snake case and camel case, prices, custom attributes, paging, error format.
4. Check which hooks run for the new endpoint and whether they rely on OCAPI documents.
5. Put the call behind one function with a switch, so that you can go back.
6. Move reads first, then basket, then checkout. Do not let two APIs change one basket at the same moment.
7. Remove the client, the settings and the old code only after logs show no traffic.

## Output

A table with consumer, call, purpose, SCAPI equivalent with source link, gap, risk and order. Then the next step only, small enough for one pull request. Mark usage you could not see, such as external systems, as unknown.

## Validation

Each mapping has a source link. Old and new responses were compared, or the plan says that they were not. Nothing is called unused without traffic data.

## Safety

OCAPI settings and API clients are instance configuration. Show the change and ask before it is applied (sfcc-instance-safety).

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [versioning and deprecation](https://developer.salesforce.com/docs/commerce/b2c-commerce/references/b2c-commerce-ocapi/versioninganddeprecationpolicy.html), [why use SCAPI, with the mapping table](https://developer.salesforce.com/docs/commerce/commerce-api/guide/why-use-scapi.html), [best practices](https://developer.salesforce.com/docs/commerce/b2c-commerce/references/b2c-commerce-ocapi/bestpractices.html), [hook circuit breaker](https://developer.salesforce.com/docs/commerce/b2c-commerce/references/b2c-commerce-ocapi/hookcircuitbreaker.html), [optimistic locking](https://developer.salesforce.com/docs/commerce/b2c-commerce/references/b2c-commerce-ocapi/optimisticlocking.html).
