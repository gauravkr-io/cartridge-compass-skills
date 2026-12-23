---
name: sfcc-headless-build
description: Build and change headless Salesforce B2C Commerce (SFCC) storefronts: PWA Kit on Managed Runtime, and the hand-off to Storefront Next. Covers page and component overrides, data fetching with commerce-sdk-react, state, server rendering, SEO, caching, basket, checkout and payment. Use when working in a PWA Kit or Composable Storefront project, on hydration, routing, proxy or Managed Runtime questions.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.0"
---

# Build a headless storefront

## You need first

- Which framework, from `package.json`: `@salesforce/pwa-kit-*` is PWA Kit, `@salesforce/storefront-next-*` is Storefront Next. Read the installed version. Behavior changes between major versions.
- For Storefront Next, use Salesforce's `sfnext-*` skills for components, data loading, routing, configuration and quality gates, and come back here for the shared rules on data, checkout and rendering. Do not apply PWA Kit file names or hooks there.
- Whether the site is hybrid, with SFRA or SiteGenesis pages under the same domain (sfcc-cross-repo).
- For SFRA pages use sfcc-cartridge-build instead. A plain React app without SFCC does not need this skill.

## Method

1. Find the page or component in use. With template extensibility a file under the project's overrides folder replaces the same path in the base template. Confirm that the file you edit is the one that is rendered.
2. Look for an existing hook, component or util in the overrides, then in the base template.
3. Choose where the data comes from: standard Shopper API first, then a hook that adds to the response, then a custom API (sfcc-scapi).
4. Decide for each piece of data whether it is rendered on the server or loaded in the browser. See the table below.
5. Handle loading, empty, error and slow states. A 429 or 503 from SCAPI is a normal event at peak.
6. Write tests (sfcc-testing), then run the project's `lint`, `test` and `build`.

PWA Kit details with file locations and examples: [references/pwa-kit.md](references/pwa-kit.md).

## Server or browser

| Data | Where | Why |
|---|---|---|
| Product, category, content, SEO tags | Server | Search engines and the first paint need it. It is the same for every shopper, so the page can be cached |
| Basket, customer, wishlist, personal prices | Browser | The server response may be cached and shown to someone else |
| Stock that changes often | Browser, or a short cache time | A cached page would show old stock |
| Secrets, private client calls, payment provider keys | Server route only | Everything in the bundle is public |

## Rules

- Never put a secret in client code, in `config/default.js` values sent to the browser, or in a build-time variable. Managed Runtime environment variables are read in server code.
- Do not render anything personal on the server. The CDN can serve that HTML to others.
- Code that uses `window`, `document`, `localStorage`, the time or a random value must not change the first render, or hydration fails.
- SCAPI returns stored text as it is. Encode it for the place where it is rendered, and treat rich content as trusted only when merchandisers are the only authors.
- Server state belongs in React Query through `commerce-sdk-react`. Do not copy API data into context or a store. After a mutation let the library update its cache.
- Do not add a second HTTP client next to the SDK. Tokens, retries and the site ID are already handled.
- Basket changes run one after the other. Two updates of one basket at the same time cause conflicts.
- Order creation is not repeatable. Block the button while it runs, and after an unknown result read the order state before trying again.
- Raw card data never passes through your server or custom APIs. Use the payment provider's hosted fields or Commerce Payments.
- Do not create a basket for a visitor who only browses.

## SEO checklist for a page

One title and description from the API or content, a canonical URL without tracking parameters, `hreflang` for each locale, a real 404 status for missing products, structured data that matches the visible price, and links that are `a` elements. Check with `?__server_only` in PWA Kit, which shows the server-rendered page only.

## Output

State the framework and version, the files changed and whether each is an override or new, the API calls added with their `expand` and `select` values, what is rendered on the server, the cache time, the failure behavior, tests run, and any back-end work in cartridges that has to be deployed first.

## Validation

- `lint`, `test` and `build` passed in this session, or are listed as not run.
- No secret in the changed client files (`compass.mjs gate commit` from the sfcc-sentinel skill checks this).
- The page works without personal data on the server, with JavaScript slow, and with the API failing.

## Safety

Pushing a bundle and changing Managed Runtime or eCDN settings affect a live environment. Follow sfcc-instance-safety and ask first.

If a skill named here is not installed, do that step yourself from its description and say so.
