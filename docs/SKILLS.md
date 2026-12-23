# Skill catalog

Twenty-two skills in five groups. The full instructions of each one are in its `SKILL.md`. Turn skills on or off with [CONFIGURATION.md](CONFIGURATION.md).

## What each skill does

| Skill | Say something like | You get |
|---|---|---|
| **Understand** | | |
| [sfcc-orient](../skills/sfcc-orient/SKILL.md) | "What is this project?" | Repositories, architecture, sites, gaps |
| [sfcc-what-runs](../skills/sfcc-what-runs/SKILL.md) | "Which Cart-Show runs on Shop_UK?" | The running chain per site |
| [sfcc-explain](../skills/sfcc-explain/SKILL.md) | "Walk me through checkout" | The flow, business rules with sources, documentation |
| [sfcc-cross-repo](../skills/sfcc-cross-repo/SKILL.md) | "Which repository owns this?" | Ownership and contracts between repositories |
| [sfcc-team-context](../skills/sfcc-team-context/SKILL.md) | "Set up shared team context" | Optional memory of decisions in Git |
| **Build** | | |
| [sfcc-safe-change](../skills/sfcc-safe-change/SKILL.md) | "Plan this feature", "where does this go?" | A plan, the right cartridge and pattern |
| [sfcc-cartridge-build](../skills/sfcc-cartridge-build/SKILL.md) | "Add a form", "call the ERP", "write a job" | Server-side code with failure path and test |
| [sfcc-headless-build](../skills/sfcc-headless-build/SKILL.md) | "Override the product tile in PWA Kit" | Storefront code with server, cache and error behavior |
| [sfcc-scapi](../skills/sfcc-scapi/SKILL.md) | "Which API do I use?", "write a custom API" | The smallest API option, contract, scopes, limits |
| [sfcc-ocapi](../skills/sfcc-ocapi/SKILL.md) | "Move this from OCAPI" | Inventory, mapping, migration steps |
| [sfcc-legacy](../skills/sfcc-legacy/SKILL.md) | "Change this pipeline", "is this dead?" | Changes without SFRA assumptions, proof of use |
| [sfcc-debug](../skills/sfcc-debug/SKILL.md) | "Why does this fail on one site?" | A proven root cause, or the evidence still missing |
| **Verify** | | |
| [sfcc-testing](../skills/sfcc-testing/SKILL.md) | "Write tests", "what should QA run?" | Tests at the right level, gaps, scenarios |
| [sfcc-review](../skills/sfcc-review/SKILL.md) | "Review this pull request" | SFCC-specific mistakes with evidence |
| [sfcc-sentinel](../skills/sfcc-sentinel/SKILL.md) | "Ready to commit", "prepare the PR" | A verdict based on checks that ran |
| [sfcc-blast-radius](../skills/sfcc-blast-radius/SKILL.md) | "What breaks if I change this?" | Sites and dependents |
| [sfcc-verify-api](../skills/sfcc-verify-api/SKILL.md) | "Does this method exist?" | A sourced answer |
| **Audit** | | |
| [sfcc-security-audit](../skills/sfcc-security-audit/SKILL.md) | "Audit our account cartridge" | Findings with an attack path |
| [sfcc-performance-audit](../skills/sfcc-performance-audit/SKILL.md) | "Category pages are slow" | Ranked changes with a way to measure |
| [sfcc-health](../skills/sfcc-health/SKILL.md) | "What should we refactor first?" | Dependencies, debt, a plan in small steps |
| **Protect** | | |
| [sfcc-instance-safety](../skills/sfcc-instance-safety/SKILL.md) | "Deploy this" | Approval before an instance changes |
| [sfcc-toolkit](../skills/sfcc-toolkit/SKILL.md) | "Turn off the OCAPI skill" | Skills and gate rules configured |

## Which skill covers which SFCC feature

"S" is SFRA, "H" is headless, "L" is SiteGenesis and pipelines.

| SFCC feature | Applies to | Skill | Official skill for the feature itself |
|---|---|---|---|
| Cartridge path, overlays, `superModule` | S L | sfcc-what-runs, sfcc-safe-change | `b2c-controllers`, `b2c-project` |
| Cartridge dependencies and cycles | S L | sfcc-health | |
| Controllers, middleware, CSRF | S | sfcc-cartridge-build, sfcc-review | `b2c-controllers` |
| ISML, encoding, remote includes | S L | sfcc-cartridge-build | `b2c-isml` |
| Models and decorators | S | sfcc-cartridge-build | |
| Forms | S L | sfcc-cartridge-build | `b2c-forms` |
| Hooks | S H L | sfcc-cartridge-build, sfcc-what-runs, sfcc-scapi | `b2c-hooks` |
| Web services | S H L | sfcc-cartridge-build | `b2c-webservices` |
| Jobs | S H L | sfcc-cartridge-build | `b2c-custom-job-steps` |
| Custom objects, metadata | S H L | sfcc-cartridge-build, sfcc-verify-api | `b2c-custom-objects`, `b2c-metadata` |
| Page cache, custom caches | S L | sfcc-cartridge-build, sfcc-performance-audit | `b2c-custom-caches` |
| SiteGenesis, pipelines | L | sfcc-legacy | |
| PWA Kit pages, state, SEO, rendering | H | sfcc-headless-build | |
| Managed Runtime | H | sfcc-headless-build, sfcc-instance-safety | `b2c-mrt` |
| Storefront Next | H | sfcc-cross-repo, sfcc-headless-build (shared rules) | `sfnext-*` |
| SCAPI Shopper and Admin APIs | H S | sfcc-scapi | `b2c-scapi-shopper`, `b2c-scapi-admin` |
| Custom APIs | H S | sfcc-scapi | `b2c-custom-api-development` |
| SLAS, Shopper Context | H | sfcc-scapi, sfcc-security-audit | `b2c-slas-auth-patterns` |
| OCAPI | S H L | sfcc-ocapi | |
| Checkout, basket, orders, payment | S H | sfcc-headless-build, sfcc-cartridge-build, sfcc-security-audit | `b2c-ordering` |
| Hybrid sessions and baskets | S H L | sfcc-cross-repo, sfcc-scapi | |
| Quotas, timeouts, profilers | S H L | sfcc-performance-audit | `b2c-performance-triage` |
| Logs and debugging | S H L | sfcc-debug | `b2c-logs`, `b2c-debug` |
| Unit, integration and API tests | S H | sfcc-testing | `sfnext-quality-gates` |
| Page Designer, Business Manager extensions, localization | S H | No own skill, hand-off only | `b2c-page-designer`, `b2c-business-manager-extensions`, `b2c-localization` |

## How the skills connect

```text
sfcc-orient  ->  sfcc-what-runs  ->  sfcc-safe-change  ->  build skill  ->  sfcc-testing  ->  sfcc-sentinel
                                           |                                                      |
                                    sfcc-blast-radius                                       sfcc-review
```

Each skill works alone. When a skill it names is turned off, the agent does that step itself and says so.

## Why there is no skill for every feature

A skill description costs context in every session, also when the skill is not used. So a topic gets its own skill only when it needs its own method. Services, forms, hooks and jobs share one method and live in references of `sfcc-cartridge-build`. Planning is part of `sfcc-safe-change`.
