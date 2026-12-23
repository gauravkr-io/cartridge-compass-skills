# Examples

The command output below comes from the sample projects in `test/fixtures.mjs`, shortened. What an agent writes around it differs from run to run.

## SFRA: a replaced route loses its protection

A developer replaces `Account-Save` and asks: "I am ready to commit, check it first."

```js
server.replace('Save', server.middleware.https, function (req, res, next) {
    require('*/cartridge/scripts/helpers/profileHelpers').save(req.form);
    next();
});
```

`gate commit` prints:

```text
Architecture (detected): sfra

## high (1)
- [replace-drops-middleware] server.replace drops protection the replaced route had. Fix: Repeat the listed middleware in the new chain.
    cartridges/app_custom_shop/cartridge/controllers/Account.js:4  Route Save in app_storefront_base had: CSRF check, POST restriction.

## Needs an answer
- 1 code file(s) changed and no test file changed. Say which existing test covers the change, or add one.

## NOT RUN by this tool
- (.) npm run lint

Result: BLOCKED by 1 finding(s) of severity high or higher.
```

The agent confirms it in the base route, runs `npm run lint`, and answers with BLOCKED, the missing middleware and the smallest fix:

```js
server.replace('Save', server.middleware.post, server.middleware.https, csrfProtection.validateAjaxRequest, function (req, res, next) {
```

## SFRA: more prompts to try

| Prompt | Skill |
|---|---|
| "Plan a back in stock notification for Shop_US and Shop_UK. No code yet." | sfcc-safe-change |
| "Add a chunk job step that exports orders." | sfcc-cartridge-build |
| "Write unit tests for shippingHelpers." | sfcc-testing |
| "The coupon works on Shop_US and not on Shop_UK. Why?" | sfcc-debug |
| "Which cartridges depend on int_loyalty?" | sfcc-health, sfcc-blast-radius |

## PWA Kit in a hybrid project: a secret in the browser bundle

```jsx
const secret = process.env.PWA_KIT_SLAS_CLIENT_SECRET
export default () => <button data-key={secret}>Pay</button>
```

```text
Architecture (detected): sfra, pwa-kit, scapi-client

## high (1)
- [browser-secret] A secret is read in code that is also sent to the browser. Fix: Use the secret only on the server, for example in app/ssr.js.
    web/app/components/pay-button/index.jsx:2

## NOT RUN by this tool
- (web) npm run lint
```

The same variable in `app/ssr.js` is not reported, because that file runs on the server only.

## Headless: more prompts to try

| Prompt | Skill |
|---|---|
| "Show the delivery date on the product page. It comes from our warehouse service." | sfcc-headless-build, sfcc-scapi |
| "Our product call returns 503 at peak. What should the page do?" | sfcc-scapi |
| "Why does this component cause a hydration warning?" | sfcc-debug, sfcc-headless-build |
| "Is the category page cached well?" | sfcc-performance-audit |

## Legacy: dependencies before a cleanup

```text
- app_storefront_core -> int_gone (1 use(s), first cartridges/app_storefront_core/cartridge/scripts/b.js:2)  NOT in the scanned code  not on the path of: Shop_US

## Cycles
- app_storefront_core -> app_storefront_controllers -> app_storefront_core

## module.superModule without a lower copy
- app_storefront_core  cartridges/app_storefront_core/cartridge/scripts/c.js  on Shop_US. superModule has nothing to load there.
```

## Choosing skills for a project

```text
$ install.cjs --recommend
Detected in ./shop: sfra, pwa-kit, scapi-client
Recommended: --profile hybrid

$ install.cjs --agent claude --profile hybrid --disable sfcc-legacy
Saved ./shop/compass.skills.json
```
