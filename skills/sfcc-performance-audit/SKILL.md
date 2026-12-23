---
name: sfcc-performance-audit
description: Audit Salesforce B2C Commerce (SFCC) performance from code and from measurements the user provides: page and SCAPI caching, remote includes, service calls and timeouts, catalog loops, transactions, jobs, quotas, PWA Kit rendering, bundle size and CDN hit ratio. Use when pages, checkout, APIs or jobs are slow, before a sale or peak event, on quota or timeout errors, or when the user asks what to optimize first.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Performance audit

Code shows what can be slow. Only measurements show what is slow. Keep the two apart in everything you report.

## You need first

- What is slow, for whom, and since when.
- Measurements, if there are any: Pipeline Profiler or Code Profiler export, Reports and Dashboards, Managed Runtime metrics, browser traces, job durations. Ask once. Without them, report candidates and not causes.
- Traffic: which pages get most requests. A small cost in a product tile beats a large cost on a rarely used page.

## Method

1. Run `node <skill-dir>/scripts/compass.mjs audit performance --root .`. It only reads files.
2. Order the entry points by traffic multiplied by time. Without numbers, assume home, category and search, product, cart, then checkout.
3. For each one follow the running code (sfcc-what-runs) and note: cache time, remote includes, service calls, loops over products or variants, queries, transactions.
4. For each candidate answer: how often does it run per request, and can the cache answer instead?
5. Suggest the smallest change with the largest effect, and how to measure it before and after.

## Cartridge storefronts

| Look for | Better |
|---|---|
| Popular page or include without caching | Cache it, and move the personal part to an uncached include or ajax call |
| URL parameters that split the cache, such as position or tracking | Remove them from remote include URLs, keep a fixed order |
| Many remote includes for each tile | Fewer, larger, cacheable includes |
| Variant loops or price calculation in tiles | Search index data, such as the representative product and price ranges |
| `queryAllSiteProducts` or category product loops in a request | Product search, or a job that prepares the data |
| Service call while a popular page renders | Import, custom cache, or load it after the page |
| Service without a short timeout and circuit breaker | Both set in the service profile |
| Remote call inside a transaction | Call first, then a short transaction |
| Large objects in `session.custom` or `session.privacy` | Store an ID |
| Iterator that is not closed | `close()` in `finally` |
| Job that loads everything into memory or one transaction | Chunk step, streaming files, small transactions, run outside peak hours |

Published orientation values for the median server time across the platform: Search-Show 400 ms, Product-Show 300 ms, Cart-Show 400 ms, Home-Show 90 ms. They are not targets for the browser.

Platform limits that end requests: script timeout 30 seconds for storefront requests, ISML output 10 MB, and API quotas. A quota warning in the log is an early sign. Do not ask for a higher limit before the usage is understood.

## SCAPI and custom APIs

- Requests without `expand` load everything and get the shortest cache time.
- Several calls that could be one, and calls that wait for each other without need.
- Hooks that call external systems on read endpoints.
- Custom APIs that repeat a standard endpoint or have no cache time.
- Details and limits are in the sfcc-scapi skill.

## PWA Kit and Storefront Next

- CDN hit ratio first. Cache time per page type, and parameters filtered in the request processor.
- Data that is fetched on the server one after the other.
- Page JavaScript: large dependencies, no code splitting, third-party tags at the start.
- Images: size, format and priority of the largest one.
- Layout shift from content that is loaded late.
- Use the project's own checks where they exist, such as `test:max-file-size`, `test:lighthouse` or `bundlesize`.

## Output

```text
Measured or not: <sources and dates>
<n>. <title>   Impact: high | medium | low   Confidence: measured | read in code | assumed
Where: <file:line>    Runs: <times per request, or per day>
Why it is slow: 
Change: 
Risk: <for example, prices up to 15 minutes old>
How to measure: <tool and number to compare>
```

Put quick wins first, then larger work. Say what is already good, so nobody changes it.

## Validation

- No percentage or millisecond claim without a measurement.
- Every caching proposal says who could see old or wrong data, and for how long.
- Each candidate is on a path that runs on the site in question.

## Safety

Do not run load tests. They need a suitable realm, and Salesforce requires a support case beforehand. Profilers and cache settings on an instance need a yes (sfcc-instance-safety).

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [caching strategies](https://developer.salesforce.com/docs/commerce/commerce-solutions/guide/caching-strategies-sk.html), [performance troubleshooting](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-troubleshooting-platform-performance.html), [quotas](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-governance-and-quotas.html), [development best practices](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-dev-best-practices.html), [code efficiency](https://help.salesforce.com/s/articleView?id=000391851&type=1), [SCAPI performance](https://developer.salesforce.com/docs/commerce/commerce-api/guide/performance.html), [PWA Kit performance](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/perf-guide.html).
