---
name: sfcc-scapi
description: Choose, call, extend and secure the Salesforce Commerce API (SCAPI) in SFCC projects: Shopper and Admin APIs, SLAS login, scopes, hooks on API endpoints, custom APIs, limits, caching and error handling. Use when code calls or extends SCAPI, when writing schema.yaml or api.json, on 401, 403, 429, 503 or 504 responses, or when the user asks which API to use or how to add a field to a response.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Work with SCAPI

## You need first

- Who calls: a browser, a storefront server, a back-office system or a job. This decides the API family and the client type.
- What the project already uses. Search for the SDK, existing `rest-apis` folders and `dw.ocapi.*` hook registrations.
- For existing OCAPI code use sfcc-ocapi. SFRA controllers do not call SCAPI at all. They use the Script API directly.

## Choose the smallest option that works

1. A standard endpoint, with the right `expand` and `select`.
2. A custom attribute. Custom attributes appear in responses as `c_` fields where the endpoint supports them.
3. A hook on the endpoint: `before` to check or enrich the request, `after` to act on a write, `modifyResponse` to shape the answer. GET has no `after` hook.
4. A custom API, for a resource that does not exist in SCAPI.

This is also the performance order Salesforce gives. Do not build a custom API that repeats a standard one.

## Verify before writing

- Endpoint, version, parameters and scopes come from the API reference or `b2c scapi schemas`, never from memory. Hand the check to sfcc-verify-api.
- Not every endpoint supports hooks. Look at the table in the hooks guide. Hooks also need the feature switch in Business Manager.

## Custom API checklist

| Part | Rule |
|---|---|
| Folder | `cartridge/rest-apis/<api-name>/`, with lowercase letters, digits and hyphens |
| `schema.yaml` | OpenAPI 3.0. Every custom parameter starts with `c_`. A shopper endpoint must define `siteId`. Give each parameter a type and limits |
| Security | Exactly one custom scope, starting with `c_`, at most 25 characters. `ShopperToken` for shoppers, `AmOAuth2` for Admin |
| `api.json` | Maps endpoint, schema and implementation. The implementation has no file extension |
| Script | A function with the name of the `operationId`, with `.public = true`. Answer through `RESTResponseMgr` |
| Errors | `createError(status, type, title, detail)`. Handle expected problems with a 4xx answer. Uncaught errors feed the circuit breaker |
| Data access | Check that the record belongs to the calling shopper. A valid token is not permission to read any ID |
| Release | Endpoints are registered when a code version is activated. Breaking changes get a new major version |

Never call `getCurrentOrNewBasket()` in a custom API, and never call SCAPI from Script API code on the same instance.

## Limits, errors and caching

Read [references/limits-and-errors.md](references/limits-and-errors.md) before you add a call in a page, a retry, or a hook that calls another system.

## SLAS

- A private client for any storefront that has a server. A public client with PKCE only where no secret can be kept, such as a mobile app or a browser-only app.
- Ask only for the scopes the storefront uses. Shopper Context access must never reach a browser.
- Store refresh tokens where scripts cannot read them, reuse the access token until it expires, and do not ask for a new token on every request.
- Login endpoints have their own limits. Protect them from automated traffic.

## Output

Name the option chosen and why the smaller ones do not work, the endpoint with version and source link, client type and scopes, parameters, expected errors with the behavior for each, cache time, and the steps on the instance: scope, client, feature switch, activation.

## Validation

- `schema.yaml`, `api.json` and the script agree. `compass.mjs audit quality` from the sfcc-health skill finds missing parts, and `b2c project apis list --issues` checks deeper.
- A test calls the endpoint without a token, with a missing scope and with another shopper's ID.
- Nothing was claimed about a live instance that was not observed.

## Safety

Creating SLAS clients, changing scopes and activating code change an instance. Ask first (sfcc-instance-safety). Never print tokens or secrets.

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [custom APIs](https://developer.salesforce.com/docs/commerce/commerce-api/guide/custom-apis.html), [custom API authentication](https://developer.salesforce.com/docs/commerce/commerce-api/guide/custom-api-authentication.html), [hooks](https://developer.salesforce.com/docs/commerce/commerce-api/guide/extensibility_via_hooks.html), [SLAS best practices](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-best-practices.html), [Shopper Context](https://developer.salesforce.com/docs/commerce/commerce-api/guide/shopper-context-api.html), [hybrid baskets](https://developer.salesforce.com/docs/commerce/commerce-api/guide/hybrid-storefront-baskets.html). Feature guides: Salesforce skills `b2c-scapi-shopper`, `b2c-scapi-admin`, `b2c-custom-api-development` and `b2c-slas-auth-patterns`.
