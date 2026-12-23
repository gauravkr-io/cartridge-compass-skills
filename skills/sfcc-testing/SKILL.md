---
name: sfcc-testing
description: Decide and write tests for Salesforce B2C Commerce (SFCC) code: SFRA unit and integration tests with mocha, proxyquire and dw mocks, PWA Kit component tests with jest and msw, SCAPI custom API and hook tests, regression scenarios, coverage gaps and test data. Use when the user asks to add or fix tests, mock dw classes, judge test coverage, list edge cases, or plan regression testing for an SFCC change.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.1"
---

# Test SFCC code

## You need first

- The test commands and folders that exist. Read `package.json` and one existing test. Follow its tools and style.
- What the code is supposed to do, from the ticket or the user. A test that repeats the current code proves nothing.
- For SiteGenesis code there is usually no test setup. Test extracted helper modules in the same way as SFRA helpers, and describe the rest as manual steps.

## Choose the level

| Code | Level | Tools in the reference projects | Needs an instance |
|---|---|---|---|
| Model, helper, decorator, hook function, custom API script | Unit | mocha, chai, sinon, proxyquire | No |
| Controller chain, middleware, session, CSRF | Integration over HTTP | mocha, chai, request-promise | Yes |
| Page behavior in cartridge storefronts | Functional | webdriver.io, or the tool the project uses | Yes |
| React component, page, hook in PWA Kit | Unit and component | jest, Testing Library, msw | No |
| Storefront Next | Its own gates | See the official `sfnext-quality-gates` skill | No |
| SCAPI or OCAPI endpoint behavior | API test against a sandbox | The project's API client | Yes |

Put the logic where it can be tested without an instance. When a controller is hard to test, move its logic into a helper as part of the change, if the user agrees to that size of change.

## Method

1. List the behaviors that change. For each: normal case, edge cases, failure.
2. Mark which have a test. Search by function name and by route name.
3. Write the missing tests at the lowest level that can fail for the right reason. Examples for each kind: [references/examples.md](references/examples.md).
4. For a bug, write the failing test first and show that it fails.
5. Run them. Then break the code on purpose once, in one line, to see that the test notices. Restore it.
6. Run the whole suite and report the numbers.

## Edge cases that matter in SFCC

- Data: no price in the price book, product offline between the list and the page, master without a selected variant, bundle and set, zero stock, quantity over the limit, empty basket, several shipments, gift certificate, coupon that expired.
- Customer: guest, registered, logged out in another tab, expired session, first visit without a basket.
- Site: other locale and currency, currency without decimals, right-to-left text, missing translation, a second site that shares the cartridge.
- Integration: timeout, circuit breaker open, HTTP 200 with an error in the body, slow answer, same webhook twice, result unknown after sending a payment.
- Load and jobs: the job starts twice, stops half way, or reads an empty or broken file.

Pick the ones the change can reach. Do not list all of them.

## Rules

- Mock only what the platform provides: `dw/*` modules, `session`, `request`, `customer`. Do not mock the code under test.
- A mock must behave like the platform. A `dw.util.Collection` is not an array. It has `iterator()` and `length`, and no `map`. Check the Script API before you invent a mock method (sfcc-verify-api).
- A unit test with mocks does not prove behavior on the instance. Say which parts still need a sandbox test.
- No customer data, real card numbers or credentials in fixtures. Use the payment provider's published test cards by reference.
- Integration tests write to an instance and need credentials. Ask before running them, and never point them at production.
- Do not lower a coverage limit or skip a test to get a pass. Report it.

## Regression scenarios

From the sites and callers the change reaches (sfcc-blast-radius), write short scenarios a person can follow: site, page, customer type, steps, expected result. Put checkout, sign-in and price display first when they are reachable.

## Output

A table with behavior, level, test file or "none", and result: passed, failed or NOT RUN. Then the coverage gaps by risk, and the scenarios that need a person or a sandbox.

## Validation

Every "passed" was run in this session. New tests failed when the code was broken. The test data has no real values.

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [SFRA testing](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-testing-sfra.html), [web service mocks](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-webservices.html), [PWA Kit template tests](https://github.com/SalesforceCommerceCloud/pwa-kit/tree/develop/packages/template-retail-react-app).
