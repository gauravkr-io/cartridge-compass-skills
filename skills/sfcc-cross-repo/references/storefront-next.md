# Storefront Next and the cartridge back end

Use this when a task touches a Storefront Next project and SFCC cartridges together. Storefront Next code has no cartridge path. This page covers only the seams with the cartridge side and names the official skill that owns each topic. It does not teach the framework.

## Where the seams are

| Storefront Next side | Cartridge side | What to check |
|---|---|---|
| Route loaders and actions call SCAPI through the project's API clients | Hooks on `dw.ocapi.shop.*` extension points change what Shopper APIs return | A hook that returns a value skips later registrations and the system implementation, so totals or availability can be wrong with no error |
| A custom API client added with `b2c sfnext scapi` | `cartridge/rest-apis/<name>/` with `schema.yaml`, `api.json` and a script | The three must agree, the script must be public, and the cartridge must be on the site's path |
| Typed `c_*` custom attributes | Custom attribute definitions in metadata XML | Confirm the attribute exists in the repository metadata before typing it. Use `compass.mjs metadata --find <id>` from the sfcc-orient skill |
| Page Designer components in the storefront | Page Designer metadata deployed with the base cartridge | The storefront deploy and the cartridge deploy are separate steps. State the order |
| The base cartridge (`app_storefrontnext_base`) and email templates | A normal cartridge on the site path | It is deployed like any cartridge, so sfcc-what-runs and sfcc-blast-radius apply to it |
| Hybrid mode with legacy routes | SFRA or SiteGenesis serves the routes not yet migrated | Decide which side serves a URL before changing either side. Use the sfcc-legacy skill for the legacy side |
| Commerce apps (CAPs) | Cartridges, IMPEX data and storefront extensions in one package | The cartridges inside a CAP are on no site path until the app is installed |

## Order of work

1. Back end first when the storefront needs new data or behavior. Keep it compatible with the storefront version that is live.
2. Verify the back end through SCAPI before building the front end on it. `b2c scapi custom status` shows whether a custom API is registered. It is read-only.
3. Ship the storefront change after the back end is live on every site that storefront serves.

## Which official skill owns what

Install the official `storefront-next` skills for framework work, or use them through the B2C MCP. Pick by task:

| Task | Official skill |
|---|---|
| Any Storefront Next task, as the entry point | `sfnext-overview` |
| New project, layout, scripts | `sfnext-project-setup` |
| Routes and pages | `sfnext-routing` |
| Loaders, actions, SCAPI calls | `sfnext-data-fetching` |
| SCAPI clients, `c_*` types, adding a custom API | `sfnext-scapi` |
| Login, sessions, SLAS tokens | `sfnext-authentication` |
| Page Designer components | `sfnext-page-designer` |
| Extensions and UI targets | `sfnext-extensions` |
| Config and environment variables | `sfnext-configuration` |
| Running next to SFRA or SiteGenesis | `sfnext-hybrid-storefronts` |
| Build, push to Managed Runtime, deploy the base cartridge | `sfnext-deployment` |
| Pre-launch audit of the deployed site | `sfnext-site-audit` |
| Lint, types, bundle budgets before a PR | `sfnext-quality-gates` |

The official skills have more topics, including theming, i18n, SEO, security headers, testing and performance. If this table does not list the topic, start from `sfnext-overview`, which routes to the right one.

## Rules

- A Storefront Next file is not a cartridge file. Do not apply route override, `superModule` or cartridge path rules to it.
- Do not copy a cartridge hook into the storefront, or the reverse, to avoid coordinating two repositories. Plan both changes.
- Read the project's own `AGENTS.md` and docs first. Its conventions beat general guidance.
