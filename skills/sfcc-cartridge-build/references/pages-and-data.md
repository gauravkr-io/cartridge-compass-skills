# Routes, templates, models, forms and page caching

Feature guides from Salesforce: skills `b2c-controllers`, `b2c-isml`, `b2c-forms` and `b2c-querying-data`. This page lists decisions and mistakes, not the full API.

## Contents

- Routes and middleware
- Models and decorators
- ISML
- Forms
- Page caching

## Routes and middleware

```js
'use strict';

var server = require('server');
var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
var userLoggedIn = require('*/cartridge/scripts/middleware/userLoggedIn');

server.post('Add',
    server.middleware.https,
    csrfProtection.validateAjaxRequest,
    userLoggedIn.validateLoggedInAjax,
    function (req, res, next) {
        var giftNotes = require('*/cartridge/scripts/helpers/giftNoteHelpers');
        var result = giftNotes.add(req.currentCustomer.profile.customerNo, req.form);
        if (!result.ok) res.setStatusCode(400);
        res.json(result);
        next();
    });

module.exports = server.exports();
```

- Order matters. Middleware that rejects the request comes before the work. In base SFRA the ajax login check sets data on the response and continues, so the handler or a `route:BeforeComplete` listener must respect it. Read the project's copy.
- Code in `this.on('route:BeforeComplete', ...)` runs after every append. Use it for writes that need the final form result, as base SFRA does for account and address forms.
- `res.setViewData` merges into the view data. Read with `res.getViewData()`.
- Validate request input in the server code. Client validation is a convenience.

## Models and decorators

- A model turns `dw.*` objects into plain data for a template or JSON. Do not pass `dw.*` objects to templates in new code.
- Product data is built from small decorators. To add a field, create a decorator and add it to a product type in your cartridge with `module.superModule`. Do not copy the base file.
- Product tiles are built many times per page. A field that needs a price calculation or variant loop does not belong in a tile decorator.

## ISML

- `isprint` and a plain `${...}` encode for HTML by default. Values inside a script block, a quoted attribute or a URL need the matching context: `encoding="jsblock"`, `encoding="htmldoublequote"` or `encoding="uricomponent"`. The `isprint` page lists all of them.
- An expression in the attribute of an ISML tag, such as `isinclude` or `isset`, is not encoded. Encode where the value is printed.
- Keep `isscript` blocks for presentation. Lookups and calculations go in the model.
- `isinclude template` runs in the same request. `isinclude url` is a separate request with its own cache entry. Use it to cache parts for different times, and never for each item in a long list with a unique parameter.
- Text goes into resource bundles with `Resource.msg`, not into templates.

## Forms

- A form definition XML gives server validation, localization and a session object. Read it with `server.forms.getForm('name')`, and call `clear()` when the page opens empty.
- Check `form.valid` before using values. Return field errors with the project's form error helper.
- Changing a base form definition means copying the XML to your cartridge. Compare the copy again at each SFRA upgrade, because XML has no `superModule`.

## Page caching

- Set caching in the controller, with the project's cache middleware or `response.setExpires`. Avoid `iscache` in new templates.
- The cache key is the full URL with its query string, and parameter order counts. Extra or reordered parameters create new entries.
- Never cache a response that contains basket, customer or CSRF data. Load those parts with an uncached remote include or an ajax call.
- When the output depends on price books or promotions, vary the cache by `price_promotion`.

## Sources

- [Customizing SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-customizing-sfra.html), [SFRA features and components](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-sfra-features-and-comps.html), [Forms](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-forms.html)
- [isprint](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-isprint.html), [isinclude](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-isinclude.html), [remote includes](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-understanding-remote-includes.html)
- [Caching strategies](https://developer.salesforce.com/docs/commerce/commerce-solutions/guide/caching-strategies-sk.html)
- [Code efficiency checklist](https://help.salesforce.com/s/articleView?id=000391851&type=1)
