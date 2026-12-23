---
name: sfcc-security-audit
description: Audit a Salesforce B2C Commerce (SFCC) code base for security problems with evidence: missing CSRF and login checks, access to other shoppers data, injection, unsafe output, open redirects, secrets, payment and personal data, SLAS and API scopes, custom APIs, webhooks, browser code. Use when the user asks for a security review or audit, before a launch or penetration test, or whether an endpoint, integration or storefront is secure.
license: Proprietary. LICENSE.txt has complete terms
metadata:
  author: cartridge-compass
  version: "3.0.1"
---

# Security audit

For a single diff, use sfcc-sentinel or sfcc-review. This skill looks at a whole code base or one area of it, such as checkout or one integration. It is defensive work on the user's own code. Do not attack a running site.

## You need first

- Scope: repositories, sites, and whether there is a headless storefront.
- What is exposed: storefront routes, custom APIs, OCAPI and SCAPI clients, webhooks, Business Manager extensions, jobs that read files.

## Method

1. Run the local scanners. Both only read files.

```bash
node <skill-dir>/scripts/compass.mjs audit security --root .
b2c security scan --json
```

   The B2C CLI scan follows data through code and finds more kinds of injection. Check `filesScanned` in its result. It finds cartridges by their `.project` file, and zero files is not a clean result. When the CLI or the command is missing, say so.
2. Open every critical and high result. Trace the value from where the attacker controls it to where it does harm. Without such a path it is not a vulnerability. List it as hardening, or drop it.
3. Go through the manual checks below. Scanners do not see missing authorization.
4. Rate by what an attacker gains and what is needed to do it.

## Manual checks

| Area | Question |
|---|---|
| Object access | Does each route or API that takes an order, address, basket, list or payment ID check that it belongs to the current customer? Most serious findings are here |
| Login | Is the check on the server and before the work? In SFRA, does the handler stop when the ajax login check fails? |
| State changes | Is every change a POST with CSRF validation? Is a GET free of side effects? |
| Replaced routes | Does `server.replace` keep HTTPS, CSRF, login and verb restrictions? |
| Output | Is each value encoded for its place: HTML, attribute, script, URL? Is `encoding="off"` or `dangerouslySetInnerHTML` used with shopper or third-party data? |
| Queries | Are values passed as `{0}` arguments to `OrderMgr`, `CustomObjectMgr` and similar? |
| Redirects | Is the target from a list, and not a full URL from the request? |
| Webhooks | Is the signature checked before use? Can a message be repeated? Is an order never marked paid because of a browser parameter? |
| Price and quantity | Is anything the browser sends trusted for price, discount or payment status? |
| Files and jobs | Can a file name from outside reach another folder? Is XML from outside parsed safely? |
| Business Manager extension | Does each action check a permission, and is CSRF validated there too? |
| Abuse | Do login, password reset, gift card balance, coupon and email forms have rate limits or a CAPTCHA? |

## API and headless checks

- Private SLAS client for storefronts with a server. Strict Client Auth where the framework version supports it. Few scopes.
- Shopper Context scope and any Admin or Data API credential never reach a browser.
- Custom API: the right security scheme, its own scope, an ownership check in the script.
- OCAPI settings without wildcards for clients that are still used.
- Bundle and `config` contain no secret. Source maps are not public when that matters to the user.
- Security headers and a content security policy, without broad wildcards.
- Personal data is not in server-rendered HTML, cache keys, logs or analytics.

## Secrets and personal data

Report the location and kind of a secret, never its value. A secret that was committed counts as leaked: rotate it, then remove it. Do not rewrite Git history without an explicit request. Do not open `dw.json`, `.env` files or keys to check them. Their presence in Git (`git ls-files`) is the finding.

## Output

```text
Scope, tools with version, files scanned

<n>. <Severity> <title>
Where: <file:line>
Attack: <who sends what, and what they get>
Evidence: verified in code | needs a test on a sandbox
Fix: <smallest fix, with the project's own middleware>
Source: 

Hardening (no attack path found)
Checked and fine
Not checked
```

Critical: a stranger can take data, money or accounts. High: the same with a condition, such as a victim's click. Medium: limited damage. Low: defense in depth.

## Validation

Each finding has an attack a colleague could repeat on a sandbox. Each "missing" check was also searched for in shared middleware and lower copies of the route (sfcc-what-runs). The report says that a static review is not a penetration test or a PCI assessment.

## Safety

Change nothing during an audit. Do not send requests to a live site. Give details of serious findings to the user only, and advise against public tickets.

If a skill named here is not installed, do that step yourself from its description and say so.

Sources: [headless security](https://developer.salesforce.com/docs/commerce/commerce-api/guide/security.html), [SLAS best practices](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-best-practices.html), [CSRF](https://help.salesforce.com/s/articleView?id=cc.b2c_cross_site_request_forgery.htm&type=5), [isprint encoding](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-isprint.html), [content security policy](https://help.salesforce.com/s/articleView?id=cc.b2c_content_security_policy.htm&type=5), [CLI security rules](https://github.com/SalesforceCommerceCloud/b2c-developer-tooling/blob/main/docs/guide/security-rules.md).
