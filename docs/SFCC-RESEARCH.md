# SFCC research and knowledge map

The platform facts behind the skills, with official sources. Read in December 2026 through `b2c docs read` and the public repositories. The mapping from features to skills is in [SKILLS.md](SKILLS.md).

"Salesforce says" and "our advice" are separate here. A line without a source is not in this file.

## Architecture

| Fact | Source |
|---|---|
| The cartridge path is searched from left to right. SFRA and SiteGenesis controllers have the same priority. A pipeline is used only when no controller has the name | [SFRA features](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-sfra-features-and-comps.html) |
| `app_storefront_base` stays unmodified. Custom code goes in other cartridges | [Customizing SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-customizing-sfra.html) |
| `module.superModule` loads the next file with the same path to the right | [Customizing SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-customizing-sfra.html) |
| SFRA tests: mocha and chai, with sinon and proxyquire for models, request-promise for controllers, webdriver.io for pages | [Testing SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-testing-sfra.html) |
| PWA Kit projects extend a base template through `ccExtensibility` and an overrides folder | [Template extensibility](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/template-extensibility.html) |
| Hybrid Auth replaces Plugin SLAS since B2C Commerce 25.3 | [Hybrid authentication](https://developer.salesforce.com/docs/commerce/commerce-api/guide/hybrid-authentication.html) |

## Server-side code

| Fact | Source |
|---|---|
| Use `var` instead of `let` and `const`. No variant loops in tiles. No unique parameters in remote includes. No external calls in on-request and on-session code | [Code efficiency checklist](https://help.salesforce.com/s/articleView?id=000391851&type=1) |
| `dw.svc.ServiceRegistry` is deprecated in favor of `LocalServiceRegistry`. Avoid service calls on Home-Show, Product-Show, Search-Show and tiles | [Service practices](https://help.salesforce.com/s/articleView?id=000391847&type=1) |
| Set a timeout below 30 seconds. A remote call inside a transaction can block others | [Service timeouts](https://help.salesforce.com/s/articleView?id=000396029&type=1) |
| Job steps: `transactional` is false by default, there is no default timeout, chunk steps end with OK or ERROR | [Custom job steps](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-custom-job-steps.html) |
| Do not catch quota exceptions | [Governance and quotas](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-governance-and-quotas.html) |
| Script timeout 30 seconds, ISML output 10 MB | [Development best practices](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-dev-best-practices.html) |
| `isprint` encodes by default and has contexts for attributes, scripts and URLs. Expressions in ISML tag attributes are not encoded | [isprint](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-isprint.html) |

## Caching

| Fact | Source |
|---|---|
| The page cache key is the full URL with its query. Prefer `response.setExpires` or the SFRA cache middleware to `iscache` | [Caching strategies](https://developer.salesforce.com/docs/commerce/commerce-solutions/guide/caching-strategies-sk.html) |
| Custom caches: about 20 MB per application server, 128 KB per entry, not synchronized. A duplicate ID disables the cache | [Custom caches](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-custom-caches.html) |
| Managed Runtime caches pages for 600 seconds by default. The request processor removes parameters from the key | [Cache hit ratio](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/maximizing-your-cache-hit-ratio.html) |
| Caching proxies of Managed Runtime are not suitable for SCAPI | [Proxying requests](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/proxying-requests.html) |

## APIs

| Fact | Source |
|---|---|
| Order of preference: standard endpoint, then hook, then custom API | [SCAPI performance](https://developer.salesforce.com/docs/commerce/commerce-api/guide/performance.html) |
| Shopper APIs stop after 10 seconds, custom APIs after 60, hooks after 10 | [Timeouts and limits](https://developer.salesforce.com/docs/commerce/commerce-api/guide/timeouts-limits.html) |
| Hooks: `before`, `after` and `modifyResponse`. GET has no `after`. A returned value skips later registrations and the system implementation for system extension points | [Hooks](https://developer.salesforce.com/docs/commerce/commerce-api/guide/extensibility_via_hooks.html) |
| A custom API needs `schema.yaml`, `api.json` and a script, one custom scope, and code version activation | [Custom APIs](https://developer.salesforce.com/docs/commerce/commerce-api/guide/custom-apis.html), [authentication](https://developer.salesforce.com/docs/commerce/commerce-api/guide/custom-api-authentication.html) |
| Load shedding answers 503 and does not apply to baskets and orders. Rate limits answer 429 | [Throttle rates](https://developer.salesforce.com/docs/commerce/commerce-api/guide/throttle-rates.html) |
| Without `expand`, all expansions are returned with the lowest cache time | [Web tier caching](https://developer.salesforce.com/docs/commerce/commerce-api/guide/server-side-web-tier-caching.html) |
| Private SLAS client in production. Strict Client Auth is recommended | [SLAS best practices](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-best-practices.html) |
| Shopper Context access must not reach browsers | [Shopper Context](https://developer.salesforce.com/docs/commerce/commerce-api/guide/shopper-context-api.html) |
| SCAPI returns stored text without encoding | [Headless security](https://developer.salesforce.com/docs/commerce/commerce-api/guide/security.html) |
| OCAPI is deprecated since April 2026. No end date is given, and at least two years pass after such a decision | [Deprecation policy](https://developer.salesforce.com/docs/commerce/b2c-commerce/references/b2c-commerce-ocapi/versioninganddeprecationpolicy.html), [why use SCAPI](https://developer.salesforce.com/docs/commerce/commerce-api/guide/why-use-scapi.html) |
| Hybrid baskets: no SCAPI calls from Script API controllers, no parallel changes to one basket | [Hybrid baskets](https://developer.salesforce.com/docs/commerce/commerce-api/guide/hybrid-storefront-baskets.html) |

## Official repositories

| Repository | Used for |
|---|---|
| [b2c-developer-tooling](https://github.com/SalesforceCommerceCloud/b2c-developer-tooling), commit `109f2f4` | CLI commands, security rules, official skills |
| [pwa-kit](https://github.com/SalesforceCommerceCloud/pwa-kit), 3.22.0-dev | Template structure, scripts, test helpers |

## Our advice, not Salesforce rules

- Severity levels in Sentinel and the audits.
- The profiles, and which skills belong to them.
- Reads before basket before checkout when moving from OCAPI to SCAPI.
- One refactoring pattern per pull request.
- Keeping logic out of controllers so that it can be unit tested.

## Not confirmed from an official source

- The source of SFRA itself. The repository needs access, so base file names and middleware behavior were taken from the documentation and from public integration cartridges. The skills tell the agent to read the project's own copy.
