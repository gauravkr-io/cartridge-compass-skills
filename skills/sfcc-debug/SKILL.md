---
name: sfcc-debug
description: Find the root cause of a defect in Salesforce B2C Commerce (SFCC) before changing code: cartridge, SFRA, SiteGenesis, PWA Kit, SCAPI, custom API, hook, job, cache or configuration problems. Works from symptoms, logs and request IDs to a proven cause. Use when something is broken, an error appears in the logs, a page fails on one site only, a change has no effect, or the user asks why something happens or for a root cause analysis.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.1"
---

# Debug SFCC problems

The aim is a proven cause, not a likely one. Do not edit code until step 4.

## You need first

Ask only for what is missing: the exact symptom and message, site and locale, instance type, page or endpoint, customer type, when it began, how often it happens, and what changed before it began. For an incident on a live site, stabilize first. Salesforce's `b2c-production-triage` skill has the order of steps.

## Method

1. **Reproduce or locate.** Get a URL, a request ID, an order number or a correlation ID. Without one, say that everything after this is a hypothesis.
2. **Find the running code.** Resolve the route, template or hook for that site (sfcc-what-runs). Many "my change does nothing" reports end here.
3. **Compare.** Works on one site and not on the other, on staging and not on production, for guests and not for customers. The difference is the shortest way to the cause: cartridge path, preference, metadata, data, code version, cache.
4. **Form two or three hypotheses.** For each write what you would see if it were true, and check the cheapest first. Drop a hypothesis when evidence contradicts it.
5. **Prove the cause.** Explain every part of the symptom, including why it did not happen before. A cause that explains only half is not the cause.
6. **Fix at the root.** Search for the same pattern in other places. Fix a shared function once and not in each caller. Follow sfcc-safe-change, and leave a test that fails without the fix (sfcc-testing).

## Where to look

| Symptom | First checks |
|---|---|
| Change has no effect | Wrong copy, code version not activated, page cache, client files not rebuilt, browser cache |
| Works on one site only | Cartridge path of both sites, site preferences, price book, locale fallback |
| Old or another shopper's data on a page | Cached response with personal data, `setVaryBy`, a remote include cached too long, SSR HTML with personal data |
| "Cannot read property of null" in one environment | Missing metadata, preference, content asset or catalog data on that instance |
| CSRF error or lost session | Cached form page, cookies across domains, a second tab, hybrid session handling |
| Basket total is wrong or a promotion is missing | `dw.order.calculate` registrations on that site and whether one returns early |
| Order fails or exists twice | Payment processor hook result, inventory reservation, timeout with an unknown result, retry in the client |
| Service fails | Service log, credential on this instance, timeout, circuit breaker, certificate |
| Job stops or runs too long | Job log, open iterators, one large transaction, quota, missing resource lock |
| 404 on a custom API | Code version activated, cartridge on the site path, `api.json` name, `siteId` |
| 401 or 403 from SCAPI | Token site and client, scope, exact scope name |
| 503 from SCAPI or a hook | Circuit breaker after repeated failures. Find the first failure |
| Hydration warning in PWA Kit | A value that differs between server and browser |
| 500 only under load | Quota, slow service without a timeout, cache that expires for everyone at once |

## Evidence tools

- Logs: `error`, `customerror`, `service-<prefix>`, `jobs` and `quota` files. `b2c logs` reads them with the user's credentials. Read-only, but it contacts an instance, so ask when the project has not allowed it.
- Search Log Center by request ID or by the SCAPI `correlation-id`.
- The Script Debugger (`b2c-debug`) and the storefront toolkit request log work on sandboxes only.
- `git log -S"text"` finds when a line appeared.
- Temporary log lines have a clear marker, contain no personal data, and are removed before the change is finished.

## Output

```text
Symptom: 
Cause: <file:line or setting>, confirmed by <evidence>
Why now: 
Why not found earlier: 
Fix: <smallest change at the root>
Also affected: <same pattern elsewhere, other sites>
Test: <what fails without the fix>
Not confirmed: 
```

When the cause is not proven, write "Most likely" with the missing evidence and the one check that would decide it.

## Safety

Reading is fine within the user's access. Changing a preference, clearing a cache, restarting a job or rolling back changes an instance and needs a yes (sfcc-instance-safety). Do not copy customer data from logs into the chat or a ticket.

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [log files](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-log-files-overview.html), [request timeouts](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/timeout-troubleshoot.html), [performance troubleshooting](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-troubleshooting-platform-performance.html), [SCAPI logs and request tracking](https://developer.salesforce.com/docs/commerce/commerce-api/guide/scapi-logs-request-tracking.html).
