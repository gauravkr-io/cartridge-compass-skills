# Services, hooks, jobs, custom objects and new cartridges

Feature guides from Salesforce: skills `b2c-webservices`, `b2c-hooks`, `b2c-custom-job-steps`, `b2c-custom-objects`, `b2c-custom-caches` and `b2c-metadata`.

## Contents

- Web services
- Hooks
- Jobs
- Custom objects and custom caches
- A new cartridge

## Web services

```js
'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');

var pointsService = LocalServiceRegistry.createService('loyalty.points', {
    createRequest: function (svc, customerNo) {
        svc.setRequestMethod('GET');
        svc.addParam('customer', customerNo);
    },
    parseResponse: function (svc, client) {
        return JSON.parse(client.text);
    },
    filterLogMessage: function (msg) {
        return msg.replace(/"email":"[^"]*"/g, '"email":"***"');
    },
    mockCall: function () {
        return { statusCode: 200, statusMessage: 'OK', text: '{"points":10}' };
    }
});

function getPoints(customerNo) {
    var result = pointsService.call(customerNo);
    return result.ok ? result.object.points : null;
}

module.exports = { getPoints: getPoints };
```

- Host, credentials, timeout and circuit breaker live in Business Manager or in services XML, never in code. State the service ID, profile and credential the user has to create.
- Set a timeout. It must be under 30 seconds, and a page a shopper waits for needs far less. The timeout applies to each connection and read, so a call can take longer in total.
- `call` does not throw for a failed request. Check `result.ok`. `result.status` and `result.unavailableReason` tell a timeout from an open circuit breaker or a disabled service.
- Decide what the shopper sees when the service is down. Write that path first.
- Do not call a service in Home-Show, Product-Show, Search-Show or tiles. Import the data with a job, or load it after the page.
- Retry only requests that are safe to repeat. For payments and orders send an idempotency key when the provider supports one.
- Verify webhooks with a signature or shared secret before you use the body, and expect the same message twice.

## Hooks

- The cartridge `package.json` names `hooks.json`, and `hooks.json` names the scripts. The exported function has the name of the last part of the extension point.
- Every registration runs in cartridge path order. For system extension points, a returned value skips later registrations and the system implementation. For custom extension points all registrations run.
- Return `new Status(Status.ERROR, ...)` from an API hook to stop and roll back. Return nothing when the request should continue normally.
- Do not call an external service in `calculate`. It runs many times per checkout.
- Code that serves both SFRA and API requests has no page context. Do not use `pdict`, `res` or session forms in hooks.

## Jobs

- Task-oriented steps do one thing. Chunk-oriented steps need `read`, `process` and `write`, and suit large sets because progress is reported and memory stays flat.
- Leave `transactional` at `false` for large work and open small transactions in the script. `true` makes one transaction of the whole step.
- There is no default timeout. Set `timeout-in-seconds` in the step type.
- Close every `SeekableIterator` in `finally`, and close file readers and writers.
- Make a step safe to run twice. A job can stop half way.
- Chunk steps end only with `OK` or `ERROR`. Custom exit statuses need a task step.

## Custom objects and custom caches

- Use a custom object for data that must survive and that several servers read. Set a retention time. It is not a log and not a queue without a cleanup job.
- Prefer a custom attribute on a system object when the data belongs to exactly one product, order or customer.
- The metadata XML is part of the change. Validate it with `b2c validate`.
- A custom cache is per application server, about 20 MB in total, 128 KB per entry, and can be empty at any time. Always pass a loader, and never store anything that exists nowhere else.

## A new cartridge

Create one only for a real boundary: a brand or site, an integration, or a Business Manager extension. Otherwise extend an existing cartridge.

1. Follow the prefixes the project uses, such as `app_`, `int_`, `bm_` or `plugin_`.
2. Add `cartridge/<name>.properties` and the folders you need, plus the `.project` file when other cartridges have one.
3. State the cartridge path entry for each site. A Business Manager extension goes on the Business Manager path.
4. Add it to the build, lint, test and deployment configuration of the repository.

## Sources

- [Web services](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-webservices.html), [service practices](https://help.salesforce.com/s/articleView?id=000391847&type=1), [timeouts](https://help.salesforce.com/s/articleView?id=000396029&type=1)
- [Hooks for the Commerce APIs](https://developer.salesforce.com/docs/commerce/commerce-api/guide/extensibility_via_hooks.html)
- [Custom job steps](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-custom-job-steps.html)
- [Custom objects](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-business-objects.html), [custom caches](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-custom-caches.html), [quotas](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/b2c-governance-and-quotas.html)
