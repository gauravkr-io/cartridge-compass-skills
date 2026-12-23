# SCAPI limits, errors and caching

Values from the official guides, read in December 2026. Open the linked page before you design against a number.

## Limits

| What | Value |
|---|---|
| Shopper API request | 10 seconds, then 504 |
| Custom API request | 60 seconds. Salesforce recommends staying under 10 |
| Hook in an API request | 10 seconds, then 500 |
| Request body, response body | 5 MB, 10 MB |
| URL and headers together | 24 kB |
| Remote includes in one custom API response | 50 before a warning |

## Circuit breakers

- Hooks: when more than 50 of the last 100 calls of an extension point fail, calls return 503 for 60 seconds.
- Custom APIs: the same threshold per endpoint, counting errors in the script execution. Handle expected problems and answer with `createError` instead of letting an exception escape.

## Which error means what

| Status | Usual cause | Client behavior |
|---|---|---|
| 400 | Missing or undefined parameter, or a hook returned an error status | Fix the request. Do not retry |
| 401 | Token missing or expired | Refresh once, then sign in again |
| 403 | Scope missing, or not allowed for this shopper | Do not retry. Check the client's scopes |
| 404 | Wrong ID or site, or a custom API that is not registered | Do not retry |
| 409, 412 | Another request changed the resource | Read it again, apply the change, then try once |
| 429 | Rate limit | Wait. SLAS sends the seconds in `Retry-After` |
| 500 | Platform or hook failure | Look up the correlation ID in the logs |
| 503 | Load shedding or an open circuit breaker | Wait with growing, random delays. The `sfdc_load` header shows the load |
| 504 | Time limit reached | Reduce expansions or work in the hook. Retry reads only |

Retry GET requests a few times at most. Never retry order creation or payment without checking whether the first attempt worked.

## Caching

- Shopper Products, Search, Promotions, SEO, Stores and some others are cached on the web tier. Baskets, customers and orders are not.
- The time to live depends on the expansions in the request. Availability is cached for 60 seconds, so ask for it separately.
- Without `expand` all expansions are returned, and the shortest time to live wins.
- `select` reduces the response size.
- A `modifyResponse` hook is part of the cached response. Do not add shopper-specific data to a cached endpoint.
- Custom APIs are cached only when the script calls `response.setExpires`. Use `setVaryBy('price_promotion')` for personalized prices, and leave the response uncached when it is personal in another way.

## Tracing a call

Send a `correlation-id` header with letters, digits and hyphens. The response header `sfdc_correlation_id` has the platform's own ID. Search for either in Log Center. Entries can take 5 minutes to appear.

## Sources

[Timeouts and limits](https://developer.salesforce.com/docs/commerce/commerce-api/guide/timeouts-limits.html), [throttle rates](https://developer.salesforce.com/docs/commerce/commerce-api/guide/throttle-rates.html), [error codes](https://developer.salesforce.com/docs/commerce/commerce-api/guide/error-response-codes.html), [web tier caching](https://developer.salesforce.com/docs/commerce/commerce-api/guide/server-side-web-tier-caching.html), [custom API caching](https://developer.salesforce.com/docs/commerce/commerce-api/guide/custom-api-caching.html), [custom API circuit breaker](https://developer.salesforce.com/docs/commerce/commerce-api/guide/custom-api-circuit-breaker.html), [logs and request tracking](https://developer.salesforce.com/docs/commerce/commerce-api/guide/scapi-logs-request-tracking.html)
