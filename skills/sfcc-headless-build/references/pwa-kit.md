# PWA Kit reference

Checked against the Retail React App template of PWA Kit 3.22. Look at the installed version before relying on a name.

## Where things are

| File or folder | Purpose |
|---|---|
| `overrides/app/...` or `app/...` | Project code. With extensibility, the path under the overrides folder mirrors the base template named in `ccExtensibility` in `package.json` |
| `app/routes.jsx` | Routes. Code-split pages with `loadable` |
| `app/ssr.js` | The server: proxies, security headers, private SLAS client, custom endpoints |
| `app/request-processor.js` | Runs at the CDN edge. Removes query parameters from the cache key |
| `app/components/_app-config` | Providers, including `CommerceApiProvider` and React Query |
| `config/default.js`, `config/sites.js` | API settings, sites, locales, URL format |
| `app/ssr.js` content security policy | Allow new script, image and frame hosts here |

Override as few base files as possible. Every overridden file has to be compared again at each upgrade.

## Reading data

```jsx
import {useProduct} from '@salesforce/commerce-sdk-react'
import {useServerContext} from '@salesforce/pwa-kit-react-sdk/ssr/universal/hooks'

const ProductPage = ({productId}) => {
    const {res} = useServerContext()
    const {data: product, isLoading, error} = useProduct({
        parameters: {id: productId, expand: ['images', 'prices', 'variations']}
    })

    if (res) res.set('Cache-Control', 's-maxage=900, stale-while-revalidate=86400')
    if (error?.response?.status === 404) return <PageNotFound />
    if (error) return <ErrorMessage />
    if (isLoading) return <ProductSkeleton />
    return <ProductDetails product={product} />
}
```

- `ProductDetails`, `ProductSkeleton`, `ErrorMessage` and `PageNotFound` stand for the project's own components.
- Name the expansions you need. Without `expand` the API returns all of them, and the shortest cache time among them applies.
- Independent queries run in parallel by themselves. Avoid a chain in which each query waits for the one before.
- With `getProps`, use `Promise.all` for several calls.

## Writing data

- Use the mutation hooks, for example `useShopperBasketsMutation('addItemToBasket')`. The library refreshes related queries.
- Newer templates use the V2 basket hooks. A project cannot mix V1 and V2 basket files. Check what it uses before you add a call.
- Sign-in, registration and sign-out go through `useAuthHelper`. Do not store tokens yourself.

## Performance

| Do | Because |
|---|---|
| Set `Cache-Control` per page type. The default is 600 seconds | A cached page never reaches the server or SCAPI |
| Remove marketing parameters in `request-processor.js` | Each different URL is a separate cache entry |
| Load below-the-fold parts with `loadable` or the `Island` component (3.11 and later) | Less JavaScript before the page reacts |
| Use `DynamicImage` with `widths` | Phones do not download desktop images |
| Send SCAPI traffic through the standard proxy, not the caching proxy | Salesforce says caching proxies are not suitable for SCAPI, which has its own cache |
| Keep third-party tags out of the first load | They compete with rendering |

A proxied request may take up to 30 seconds. Set a shorter limit for anything a shopper waits for.

## Authentication

- Use a private SLAS client in production: `useSLASPrivateClient` in `app/ssr.js`, and the secret in the `PWA_KIT_SLAS_CLIENT_SECRET` environment variable of the target.
- Hybrid sites use Hybrid Auth instead of Plugin SLAS since B2C Commerce 25.3. Do not build a new session bridge.

## Finding a problem

- `?__server_only` shows the server output without the browser code.
- Compare server and client output for a hydration warning. The first difference is the cause.
- Pass a `correlation-id` header on SCAPI calls and search for it in Log Center.

## Sources

- [Template extensibility](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/template-extensibility.html), [rendering](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/rendering.html), [proxying requests](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/proxying-requests.html)
- [Performance guide](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/perf-guide.html), [performance tips](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/perf-tips.html), [cache hit ratio](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/maximizing-your-cache-hit-ratio.html)
- [Launch checklist](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/launching-your-storefront.html), [Hybrid Auth](https://developer.salesforce.com/docs/commerce/commerce-api/guide/hybrid-authentication.html)
- [PWA Kit source](https://github.com/SalesforceCommerceCloud/pwa-kit)
