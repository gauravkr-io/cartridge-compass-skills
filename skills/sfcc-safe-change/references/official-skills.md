# Official Salesforce skills to hand off to

These skills teach the platform itself. The sfcc-* skills in this package cover the project-specific questions: which copy runs, which sites a change reaches, what is safe. Use both. When a task is mainly about how a platform feature works, load the official skill for it, then come back here for the checks.

They are separate plugins from the B2C Developer Tooling marketplace. If one is not installed, say so and continue with `b2c docs search` or the official documentation. Do not invent its content. To install them in Claude Code:

```bash
claude plugin marketplace add SalesforceCommerceCloud/b2c-developer-tooling
claude plugin install b2c@b2c-developer-tooling
claude plugin install b2c-cli@b2c-developer-tooling
```

Other agents: `b2c setup skills` (see the B2C Developer Tooling "Agent Skills" guide).

## Building features (plugin `b2c`)

| Task | Official skill |
|---|---|
| Controllers, routes, middleware | `b2c-controllers` |
| Hooks and `hooks.json`, `HookMgr` | `b2c-hooks` |
| SCAPI custom APIs | `b2c-custom-api-development` |
| Custom job steps | `b2c-custom-job-steps` |
| Custom objects and metadata XML | `b2c-custom-objects`, `b2c-metadata` |
| ISML templates, forms, localization | `b2c-isml`, `b2c-forms`, `b2c-localization` |
| Page Designer, Business Manager extensions | `b2c-page-designer`, `b2c-business-manager-extensions` |
| Web services, caches, logging | `b2c-webservices`, `b2c-custom-caches`, `b2c-logging` |
| Querying data, ordering | `b2c-querying-data`, `b2c-ordering` |
| SCAPI Shopper and Admin APIs, SLAS login flows | `b2c-scapi-shopper`, `b2c-scapi-admin`, `b2c-slas-auth-patterns` |
| New to the platform | `b2c-onboarding` |

## Running the CLI (plugin `b2c-cli`)

| Task | Official skill |
|---|---|
| Deploy and manage code versions | `b2c-code` |
| Jobs, site import and export, import sets | `b2c-job`, `b2c-site-import-export`, `b2c-import-set-migrations` |
| Logs and debugging | `b2c-logs`, `b2c-debug` |
| Docs and XML schemas | `b2c-docs` |
| Project index and security scan | `b2c-project`, `b2c-security` |
| Sites, cartridge paths, WebDAV, replication | `b2c-sites`, `b2c-webdav`, `b2c-replication` |
| SCAPI custom API status and schemas | `b2c-scapi-custom`, `b2c-scapi-schemas` |
| Sandboxes, Account Manager, BM users and roles, SLAS clients | `b2c-sandbox`, `b2c-am`, `b2c-bm-users-roles`, `b2c-slas` |
| eCDN, Managed Runtime | `b2c-ecdn`, `b2c-mrt` |
| Commerce apps | `b2c-cap` |
| Analytics and metrics | `b2c-cip`, `b2c-metrics` |
| Configuration | `b2c-config`, `b2c-setup` |

## Operating a live site (plugin `b2c-ops`)

For incidents, start with `b2c-production-triage`. It routes to `b2c-checkout-triage`, `b2c-order-failure-triage`, `b2c-integration-triage`, `b2c-job-health`, `b2c-performance-triage` and `b2c-edge-traffic-triage`.

Investigation does not authorize a fix. Follow the sfcc-instance-safety skill before any command that changes an instance.

## Agentic Commerce Search (plugin `b2c-agentic`)

| Task | Official skill |
|---|---|
| Discovery questionnaire and activity data before onboarding | `agentic-search-questionnaire`, `agentic-search-activity-readiness` |
| Compare search results before and after | `agentic-search-api-test`, `agentic-search-storefront-test` |

## Headless storefronts (plugin `storefront-next`)

See the Storefront Next reference in the sfcc-cross-repo skill. Start from `sfnext-overview`.

## How the two sets fit

| The official skill says | These skills add |
|---|---|
| How to write a hook | Which registrations already exist on each site, in what order, and whether yours would silence them |
| How to override a controller | Which copy runs on each site, and whether your override is reached |
| How to change a template or script | Which sites the file reaches, and what depends on it |
| What a CLI command does | Whether it may be run without asking |

When the project's conventions and an official skill disagree, follow the priority list in the sfcc-safe-change skill.
