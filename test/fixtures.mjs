/** Small sample projects, one per architecture the toolkit has to handle. Written to a temporary folder by each test. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function put(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
}

export const lines = (...rows) => `${rows.join('\n')}\n`;

const SERVER = "var server = require('server');";
const EXPORTS = 'module.exports = server.exports();';
const cartridge = (name, files) => Object.fromEntries([
  [`cartridges/${name}/cartridge/${name}.properties`, `demandware.cartridges.${name}.id=${name}\n`],
  ...Object.entries(files).map(([rel, content]) => [`cartridges/${name}/${rel}`, content]),
]);
const sites = (cartridgePath) => ({ sites: [{ id: 'Shop_US', cartridgePath }] });

const BASE = cartridge('app_storefront_base', {
  'cartridge/controllers/Account.js': lines(
    SERVER,
    "var csrfProtection = require('*/cartridge/scripts/middleware/csrf');",
    "server.get('Show', server.middleware.https, function (req, res, next) { next(); });",
    "server.post('Save', server.middleware.https, csrfProtection.validateAjaxRequest, function (req, res, next) { next(); });",
    EXPORTS,
  ),
  'cartridge/models/account.js': 'module.exports = function Account() {};\n',
  'cartridge/scripts/middleware/csrf.js': 'exports.validateAjaxRequest = function () {};\n',
});

const PWA = {
  'package.json': { name: 'web', scripts: { lint: 'pwa-kit-dev lint', test: 'pwa-kit-dev test', build: 'pwa-kit-dev build', start: 'pwa-kit-dev start' }, dependencies: { '@salesforce/pwa-kit-react-sdk': '3.21.0', '@salesforce/commerce-sdk-react': '5.1.0' } },
  'package-lock.json': '{}\n',
  'app/ssr.js': lines("import {getRuntime} from '@salesforce/pwa-kit-runtime/ssr/server/express'", 'const secret = process.env.PWA_KIT_SLAS_CLIENT_SECRET', 'export const get = getRuntime().createHandler({secret})'),
  'app/pages/home/index.jsx': lines("import React from 'react'", 'export default () => <main>Home</main>'),
};

export const FIXTURES = {
  sfra: {
    ...BASE,
    ...cartridge('app_custom_shop', {
      'cartridge/controllers/Account.js': lines(SERVER, 'server.extend(module.superModule);', "server.append('Show', function (req, res, next) { next(); });", EXPORTS),
      'cartridge/models/account.js': 'module.exports = module.superModule;\n',
    }),
    'package.json': { scripts: { lint: 'sgmf-scripts --lint js', test: 'sgmf-scripts --test test/unit', 'test:integration': 'sgmf-scripts --integration' } },
    'compass.sites.json': sites('app_custom_shop:app_storefront_base'),
  },
  pwaKit: PWA,
  scapiAndOcapi: {
    ...cartridge('int_loyalty', {
      'cartridge/rest-apis/loyalty/schema.yaml': lines('openapi: 3.0.0', 'paths:', '  /points:', '    get:', '      operationId: getPoints'),
      'cartridge/rest-apis/loyalty/api.json': { endpoints: [{ endpoint: 'getPoints', schema: 'schema.yaml', implementation: 'script' }] },
      'cartridge/rest-apis/loyalty/script.js': 'exports.getPoints = function () {};\nexports.getPoints.public = true;\n',
      'cartridge/scripts/oldClient.js': "var url = '/s/-/dw/data/v23_2/sites';\n",
      'cartridge/scripts/hooks/basket.js': 'exports.afterPOST = function () {};\n',
      'cartridge/scripts/hooks.json': { hooks: [{ name: 'dw.ocapi.shop.basket.afterPOST', script: './hooks/basket' }] },
      'package.json': { hooks: './cartridge/scripts/hooks.json' },
    }),
  },
  hybrid: {
    ...BASE,
    ...Object.fromEntries(Object.entries(PWA).map(([rel, content]) => [`web/${rel}`, content])),
  },
  risky: {
    ...BASE,
    ...cartridge('app_custom_shop', {
      'cartridge/controllers/Account.js': lines(
        SERVER,
        'server.extend(module.superModule);',
        "server.replace('Save', function (req, res, next) { next(); });",
        "server.append('Show', csrfProtection.validateRequest, function (req, res, next) { next(); });",
        "server.get('Go', function (req, res, next) { res.redirect(req.querystring.rurl); next(); });",
        EXPORTS,
      ),
      'cartridge/controllers/Product.js': lines(
        SERVER,
        "var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');",
        "server.get('Extra', function (req, res, next) {",
        '  var all = ProductMgr.queryAllSiteProducts();',
        '  next();',
        '});',
        EXPORTS,
      ),
      'cartridge/scripts/orders.js': lines(
        "var OrderMgr = require('dw/order/OrderMgr');",
        'function find(email) {',
        "  return OrderMgr.queryOrders(",
        "    \"customerEmail = '\" + email + \"'\", null);",
        '}',
        'function pay() {',
        '  Transaction.wrap(function () {',
        '    payService.call({ a: 1 });',
        '  });',
        '}',
        'Logger.info("Customer {0}", customer.profile.email);',
      ),
      'cartridge/scripts/http.js': lines("var HTTPClient = require('dw/net/HTTPClient');", 'var c = new HTTPClient();', "c.open('GET', url);"),
      'cartridge/templates/default/list.isml': lines(
        '<isloop items="${pdict.items}" var="item">',
        "  <isinclude url=\"${URLUtils.url('Tile-Show', 'pid', item.id)}\"/>",
        '</isloop>',
        '<isprint value="${pdict.note}" encoding="off"/>',
      ),
      'steptypes.json': '{ "step-types": { "script-module-step": [ {\n"transactional": "true"\n} ] } }\n',
    }),
    'compass.sites.json': sites('app_custom_shop:app_storefront_base'),
  },
  legacy: {
    ...cartridge('app_storefront_controllers', {
      'cartridge/controllers/Cart.js': lines("var guard = require('~/cartridge/scripts/guard');", "var app = require('~/cartridge/scripts/app');", "exports.Show = guard.ensure(['get'], function () { app.getView().render('cart'); });"),
      'cartridge/scripts/a.js': "var b = require('app_storefront_core/cartridge/scripts/b');\n",
    }),
    ...cartridge('app_storefront_core', {
      'cartridge/pipelines/Old.xml': '<pipeline/>\n',
      'cartridge/scripts/b.js': lines("var a = require('app_storefront_controllers/cartridge/scripts/a');", "var gone = require('int_gone/cartridge/scripts/x');", "var ServiceRegistry = require('dw/svc/ServiceRegistry');"),
      'cartridge/scripts/hooks.json': { hooks: [{ name: 'app.old', script: './missing' }] },
      'cartridge/scripts/c.js': 'module.exports = module.superModule;\n',
      'package.json': { hooks: './cartridge/scripts/hooks.json' },
    }),
    'compass.sites.json': sites('app_storefront_controllers:app_storefront_core'),
  },
};

/** One more planted project: every rule that the others do not reach. Kept apart so that "risky" stays readable. */
const FAKE_KEY = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
FIXTURES.messy = {
  ...BASE,
  ...cartridge('app_custom_shop', {
    'cartridge/controllers/Account.js': lines(SERVER, "server.get('Other', function (req, res, next) { next(); });", EXPORTS),
    'cartridge/controllers/Wish.js': lines(SERVER, "server.append('Show', function (req, res, next) { next(); });", "server.post('Add', function (req, res, next) { next(); });", EXPORTS),
    'cartridge/scripts/mix.js': lines(
      "import a from './a'",
      'const b = 1;',
      'eval(b);',
      "var host = 'https://dev01.example.demandware.net/x';",
      "if (Site.current.ID === 'Shop_US') { b(); }",
      '<<<<<<< HEAD',
      `var key = '${FAKE_KEY}';`,
    ),
    'cartridge/templates/default/tile.isml': lines('<iscache type="relative" hour="1"/>', '<isset name="p" value="${ProductMgr.getProduct(pid)}" scope="page"/>'),
    'cartridge/rest-apis/stores/schema.yaml': 'openapi: 3.0.0\n',
    'steptypes.json': '{ "step-types": ',
    'caches.json': { caches: [{ id: 'Prices' }] },
    'package.json': { caches: './caches.json' },
    'cartridge/client/default/js/main.js': "module.exports = 1;\n",
  }),
  ...cartridge('int_pay', { 'caches.json': { caches: [{ id: 'Prices' }] }, 'package.json': { caches: './caches.json' } }),
  'web/package.json': PWA['package.json'],
  'web/app/components/html/index.jsx': 'export default ({html}) => <div dangerouslySetInnerHTML={{__html: html}} />\n',
  'web/app/components/html/index.test.js': "describe.only('x', () => {})\n",
  'compass.sites.json': sites('app_custom_shop:int_pay:app_storefront_base'),
};

export function project(name) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `compass-${name}-`)));
  put(root, FIXTURES[name]);
  return root;
}

export function git(repo, ...args) {
  return execFileSync('git', ['-c', 'user.email=a@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '-c', 'core.hooksPath=.no-hooks', ...args], { cwd: repo, encoding: 'utf8', stdio: 'pipe' });
}

/** The same sample project as a repository with one commit on main. */
export function repository(name) {
  const root = project(name);
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Start');
  return root;
}
