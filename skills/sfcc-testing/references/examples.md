# Test examples

Adapt names and paths. Copy the style of the project's own tests first.

## Contents

- Helper or model in a cartridge
- Script with a service
- Hook function
- Custom API script
- PWA Kit component
- Route over HTTP

## Helper or model in a cartridge

Node cannot resolve `dw/...` or `*/cartridge/...`, so replace every such `require`.

```js
var assert = require('chai').assert;
var proxyquire = require('proxyquire').noCallThru().noPreserveCache();

describe('shippingHelpers.isExpressAllowed', function () {
    var allowed = { US: true };
    var helpers = proxyquire('../../../cartridges/app_custom_shop/cartridge/scripts/helpers/shippingHelpers', {
        'dw/system/Site': { current: { getCustomPreferenceValue: function () { return JSON.stringify(allowed); } } }
    });

    it('allows a configured country', function () {
        assert.isTrue(helpers.isExpressAllowed('US'));
    });

    it('rejects a missing country', function () {
        assert.isFalse(helpers.isExpressAllowed(null));
    });
});
```

A file that uses `module.superModule` needs it set before the file loads. Projects usually have a helper such as `mockModuleSuperModule`. Look for it in the test folder.

## Script with a service

Give the script a fake registry and check what the callbacks do, not only the result.

```js
var callbacks;
var points = proxyquire('../../../cartridges/int_loyalty/cartridge/scripts/points', {
    'dw/svc/LocalServiceRegistry': {
        createService: function (id, config) {
            callbacks = config;
            return { call: function () { return { ok: false, status: 'SERVICE_UNAVAILABLE', unavailableReason: 'TIMEOUT' }; } };
        }
    }
});

it('returns null when the service times out', function () {
    assert.isNull(points.getPoints('00001'));
});

it('hides the email in logs', function () {
    assert.notInclude(callbacks.filterLogMessage('{"email":"a@example.com"}'), 'a@example.com');
});
```

## Hook function

Call the exported function with small fake objects. Test that it returns nothing in the normal case, because a returned value stops later hooks.

```js
it('does not stop other registrations', function () {
    assert.isUndefined(hook.afterPOST({ custom: {} }));
});
```

## Custom API script

```js
var sent;
var api = proxyquire('../../../cartridges/int_loyalty/cartridge/rest-apis/loyalty/script', {
    'dw/system/RESTResponseMgr': {
        createSuccess: function (body) { return { render: function () { sent = { status: 200, body: body }; } }; },
        createError: function (status, type) { return { render: function () { sent = { status: status, type: type }; } }; }
    }
});

it('is public and answers 404 for an unknown customer', function () {
    global.request = { getHttpParameterMap: function () { return { get: function () { return { getStringValue: function () { return 'nobody'; } }; } }; } };
    api.getPoints();
    assert.isTrue(api.getPoints.public);
    assert.equal(sent.status, 404);
});
```

The scope, the schema check and the registration can only be tested on an instance.

## PWA Kit component

The Retail React App has `renderWithProviders` and a mock server that is started in `jest-setup.js`.

```jsx
import React from 'react'
import {screen} from '@testing-library/react'
import {rest} from 'msw'
import {renderWithProviders} from '@salesforce/retail-react-app/app/utils/test-utils'
import StockLabel from '.'

test('shows a message when the product call fails', async () => {
    global.server.use(rest.get('*/products/:productId', (req, res, ctx) => res(ctx.status(503))))
    renderWithProviders(<StockLabel productId="P1" />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
})
```

The template pins msw version 1, which uses `rest`. Version 2 uses `http`. Check `package.json`.

## Route over HTTP

Only against a sandbox and with approval. Fetch the CSRF token first and keep the cookies.

- With a valid token: expected status and JSON.
- Without a token: rejected.
- As a guest on a route that needs sign-in: redirect or error.
- With GET on a POST route: not found.
