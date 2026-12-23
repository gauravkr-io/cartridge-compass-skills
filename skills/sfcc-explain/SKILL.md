---
name: sfcc-explain
description: Explain how existing Salesforce B2C Commerce (SFCC) code works and write documentation from it. Traces a flow end to end across routes, templates, client scripts, models, hooks, services, jobs, SCAPI calls and React components, extracts the business rules, and separates facts from assumptions. Use when the user asks "how does this work", "walk me through checkout", "what are the rules for X", "explain this file", or wants technical documentation.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Explain and document SFCC code

## You need first

- The question behind the question: to change it, to fix it, to estimate it or to hand it over. This sets the depth.
- The site, when behavior can differ between sites. If the user does not name one, explain the most common path and list the differences.
- For "what is this whole project" use sfcc-orient. This skill explains one flow, feature or file.

## Method

1. **Find the entry point**: a route, a page in React, a job, a hook, an endpoint. Resolve which copy runs (sfcc-what-runs).
2. **Follow the execution order**, not the file order:
   - SFRA: middleware, base handler, appended handlers, `route:BeforeComplete`, template, client script, ajax route.
   - SiteGenesis: the guard, the exported function, the view, the template. Pipelines: start node, pipelets, transitions.
   - PWA Kit: route, page, data hooks, proxy, SCAPI endpoint, hooks in the cartridge.
   - Storefront Next: route module, loader or action, API call, component.
   - Jobs: job definition, step type, script function, files and objects it touches.
3. **Read the called code.** Do not describe a function by its name.
4. **Collect side effects**: data written, emails, service calls, session values, caches.
5. **Extract business rules**: conditions with numbers, countries, customer groups, dates and statuses. Give file and line, and say where the value comes from: code, preference, metadata or content.
6. **Mark the gaps**: Business Manager configuration, instance data, other repositories, computed names.

## Rules

- Each statement about behavior has a `file:line`, or is marked as an assumption.
- Describe what the code does, also where a comment or a document says something else. Point out the difference.
- "Why" often cannot be read from code. Look in commit messages, tickets and team context (sfcc-team-context, when it is on), or say that the reason is unknown.
- Report defects you notice in a separate short list. Do not fix them now.
- No customer data or credentials in examples.

## Output for an explanation

1. The answer in two or three sentences.
2. The flow as a numbered list. Each step: what happens, where, and what it passes on.
3. The business rules as a table: rule, value, source.
4. Side effects and what happens on failure.
5. Where to extend it, and what would break. Name the pattern, not the whole implementation.
6. Unknowns.

Use a diagram only when several systems or branches are involved. Keep an explanation of one file to a few paragraphs.

## Output for documentation

- Look at where the project keeps its documents and at their format first. Update an existing page before you add one.
- Write for a developer who joins next month: purpose, flow, configuration (preferences, services, jobs, metadata), extension points, failure behavior, how to test.
- Leave out what the code already shows and what changes every week, such as line numbers in long-lived pages. Name files and functions instead.
- Show the text and ask before writing into the repository, unless the user asked for the file.

## Validation

Pick three statements, one of them a business rule, and check them again in the code. Confirm that every named file exists.

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [SFRA features and components](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-sfra-features-and-comps.html), [hooks](https://developer.salesforce.com/docs/commerce/commerce-api/guide/extensibility_via_hooks.html), [PWA Kit rendering](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/rendering.html).
