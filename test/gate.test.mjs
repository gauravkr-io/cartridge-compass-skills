import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, lines, project, put, repository } from './fixtures.mjs';

const COMPASS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/compass.mjs');
const skip = spawnSync('git', ['--version']).status !== 0 && 'git is not installed';

function run(root, ...args) {
  const r = spawnSync(process.execPath, [COMPASS, ...args, '--root', root], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, out: r.stdout, err: r.stderr };
}
const json = (root, ...args) => JSON.parse(run(root, ...args, '--json').out);
const rules = (findings) => [...new Set(findings.map((f) => f.rule))].sort();
const gate = (root, stage, ...args) => json(root, 'gate', stage, ...args).repositories[0];
const SHOP = 'cartridges/app_custom_shop/cartridge';

test('audit finds every planted problem in the risky project', () => {
  const found = json(project('risky'), 'audit').findings;
  assert.deepEqual(rules(found), [
    'catalog-scan', 'csrf-appended', 'iterator-not-closed', 'no-timeout', 'open-redirect', 'pii-in-logs', 'query-concat',
    'remote-call-in-transaction', 'remote-include-in-loop', 'replace-drops-middleware', 'service-on-hot-page', 'transactional-step', 'unescaped-output',
  ]);
  const replaced = found.find((f) => f.rule === 'replace-drops-middleware');
  assert.equal(replaced.line, 3);
  assert.match(replaced.detail, /CSRF check, HTTPS check, POST restriction/);
  assert.equal(found.find((f) => f.rule === 'query-concat').line, 3, 'a query over several lines is found');
  assert.equal(found.find((f) => f.rule === 'remote-call-in-transaction').line, 8);
});

test('audit finds the remaining rules in the messy project', () => {
  const root = project('messy');
  const found = json(root, 'audit').findings;
  assert.deepEqual(rules(found), [
    'block-scoped', 'conflict-marker', 'custom-api-incomplete', 'duplicate-cache-id', 'dynamic-code', 'es-module', 'extend-missing', 'focused-test',
    'hardcoded-host', 'hides-routes', 'invalid-json', 'iscache-tag', 'post-without-csrf', 'product-lookup-in-template', 'raw-html', 'secret-value', 'site-id-check',
  ]);
  assert.equal(found.find((f) => f.rule === 'hides-routes').detail, 'Lower copies: app_storefront_base.');
  assert.doesNotMatch(run(root, 'audit').out, /BEGIN PRIVATE/);
});

test('very long lines do not hang the scan and are reported as not checked', { skip, timeout: 20000 }, () => {
  const root = repository('sfra');
  put(root, {
    [`${SHOP}/scripts/min.js`]: `${"server.post('a',".repeat(40000)}\ndebugger;\n`,
    [`${SHOP}/controllers/Many.js`]: `var server = require('server');\n${"server.post('a',\n".repeat(20000)}`,
    [`${SHOP}/templates/default/many.isml`]: '<isinclude\n'.repeat(50000),
  });
  const r = gate(root, 'commit');
  assert.ok(r.findings.some((f) => f.rule === 'debugger' && f.line === 2), 'the other lines are still checked');
  assert.match(r.attention.join(' '), /not checked, also not for secrets: .*min\.js:1/);
  assert.match(run(root, 'audit').out, /were not checked in 1 file/);
});

test('compiled output that changes without its source is reported', { skip }, () => {
  const root = repository('messy');
  put(root, { [`${SHOP}/static/default/js/main.js`]: 'var a=1;' });
  assert.deepEqual(rules(gate(root, 'commit').findings), ['generated-edited']);
  put(root, { [`${SHOP}/client/default/js/main.js`]: 'module.exports = 2;\n' });
  assert.deepEqual(gate(root, 'commit').findings, []);
});

test('audit is quiet on healthy projects', () => {
  for (const name of ['sfra', 'pwaKit', 'hybrid']) assert.deepEqual(json(project(name), 'audit').findings, [], name);
});

test('query-concat follows a variable and accepts placeholders', () => {
  const root = project('sfra');
  const scan = (...code) => {
    put(root, { [`${SHOP}/scripts/q.js`]: lines(...code) });
    return json(root, 'audit', 'security').findings.map((f) => [f.rule, f.line]);
  };
  assert.deepEqual(scan("const q = `custom.id LIKE '${id}*'`;", "var r = M.queryCustomObjects(", "  'Note',", '  q,', '  null,', ');', 'r.close();'), [['query-concat', 2]]);
  assert.deepEqual(scan("var q = 'custom.id = ' + id;", 'M.queryOrders(q, null).close();'), [['query-concat', 2]]);
  assert.deepEqual(scan("var q = 'custom.id = {0} ' +", "  'AND custom.x = {1}';", 'M.queryOrders(q, null, id, x).close();', "M.queryOrders('a = {0} ' + 'AND b = 1', null, id).close();"), []);
});

test('deleting a security check or next() from a route is reported', { skip }, () => {
  const root = repository('sfra');
  const file = `${SHOP}/controllers/Gift.js`;
  const route = (action, ...body) => [`server.post('${action}',`, ...body, '});', ''];
  const handler = ['  function (req, res, next) {', '    res.json({});', '    next();', '  }'];
  const full = (action) => route(action, '  server.middleware.https,', '  csrfProtection.validateAjaxRequest,', '  userLoggedIn.validateLoggedIn,', ...handler).map((l) => (l === '});' ? ');' : l));
  const write = (...rows) => put(root, { [file]: lines("var server = require('server');", '', ...rows, 'module.exports = server.exports();') });
  write(...full('Save'), ...full('Send'));
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'gift');
  const found = () => gate(root, 'commit').findings?.map((f) => [f.rule, f.line, f.detail]) || [];

  write(...full('Send'), ...full('Save'));
  assert.deepEqual(found(), [], 'moving a route is fine');
  write(...full('Save'));
  assert.deepEqual(found(), [], 'deleting a whole route is not a removed check');
  write(...full('Save').filter((l) => !/validate/.test(l)), ...full('Send'));
  assert.deepEqual(found(), [['protection-removed', 3, 'Route Save had: CSRF check, login check.']]);
  write(...full('Save'), ...full('Send').filter((l) => !/next\(\)/.test(l)));
  assert.deepEqual(found(), [['next-missing', 13, 'Route Send.']]);
});

test('next-missing judges inline handlers only', () => {
  const root = project('sfra');
  put(root, { [`${SHOP}/controllers/Gift.js`]: lines(
    "var server = require('server');",
    "server.get('A', function (req, res) { res.render('a'); });",
    "server.get('B', function (req, res, next) { res.render('b'); });",
    "server.get('C', (req, res, next) => { res.render('c'); return next(); });",
    "server.get('D', function (req, res, next) { load(req, next); });",
    "server.get('E', server.middleware.https, handler);",
    "server.get('F', function (req, res) { response.writer.print(html); });",
    'module.exports = server.exports();',
  ) });
  assert.deepEqual(json(root, 'audit').findings.map((f) => [f.rule, f.line]), [['next-missing', 2], ['next-missing', 3]]);
});

test('unescaped-output accepts what SFRA encodes or renders itself', () => {
  const root = project('sfra');
  put(root, { [`${SHOP}/templates/default/form.isml`]: lines(
    '<input <isprint value=${pdict.form.email.attributes} encoding="off"/>/>',
    '<isprint value="${pdict.profileForm.customer.phone.attributes}" encoding="off" />',
    '<isprint value="${pdict.regions.main.setClassName(\'a\').render()}" encoding="off" />',
    '<isprint value="${pdict.content.body}" encoding="off" />',
    '<isprint value="${pdict.attributes.q}" encoding="off" />',
  ) });
  assert.deepEqual(json(root, 'audit').findings.map((f) => [f.rule, f.line]), [['unescaped-output', 4], ['unescaped-output', 5]]);
});

test('generateToken alone does not protect a POST route', () => {
  const root = project('sfra');
  const next = 'function (req, res, next) { next(); });';
  put(root, { [`${SHOP}/controllers/Gift.js`]: lines(
    "var server = require('server');",
    `server.post('A', csrfProtection.generateToken, ${next}`,
    `server.post('B', csrfProtection.validateRequest, csrfProtection.generateToken, ${next}`,
    'module.exports = server.exports();',
  ) });
  assert.deepEqual(json(root, 'audit').findings.map((f) => [f.rule, f.line]), [['post-without-csrf', 2]]);
});

test('audit limits itself to one area and reports OCAPI use and broken wiring', () => {
  const found = json(project('risky'), 'audit', 'performance').findings;
  assert.ok(found.length && found.every((f) => f.area === 'performance'));
  assert.deepEqual(rules(json(project('scapiAndOcapi'), 'audit').findings), ['ocapi-usage']);
  assert.deepEqual(rules(json(project('legacy'), 'audit').findings), ['deprecated-service-registry', 'hook-script-missing']);
  assert.equal(run(project('sfra'), 'audit', 'speed').status, 2);
});

test('deps reports missing targets, cycles and superModule without a base', () => {
  const d = json(project('legacy'), 'deps');
  assert.equal(d.dependencies.find((e) => e.to === 'int_gone').inCode, false);
  assert.equal(d.cycles.length, 1);
  assert.deepEqual(d.superModuleWithoutBase.map((n) => n.sites), [['Shop_US']]);
  assert.deepEqual(json(project('sfra'), 'deps').superModuleWithoutBase, []);
});

test('commit gate reports only what the change adds, from the staged version', { skip }, () => {
  const root = repository('risky');
  const file = path.join(root, SHOP, 'scripts/orders.js');
  fs.appendFileSync(file, 'debugger;\n');
  git(root, 'add', '-A');
  fs.appendFileSync(file, 'var q = OrderMgr.queryOrders("a = " + b, null);\n');
  const r = gate(root, 'commit');
  assert.deepEqual(rules(r.findings), ['debugger'], 'older problems and the unstaged line are left out');
  assert.equal(r.compared, 'staged changes');
  assert.equal(run(root, 'gate', 'commit').status, 1);
});

test('commit gate falls back to uncommitted and untracked files', { skip }, () => {
  const root = repository('sfra');
  put(root, { [`${SHOP}/scripts/new.js`]: 'debugger;\n' });
  const r = gate(root, 'commit');
  assert.match(r.compared, /nothing is staged/);
  assert.deepEqual(rules(r.findings), ['debugger']);
  assert.deepEqual(r.reach, [{ cartridge: 'app_custom_shop', sites: ['Shop_US'] }]);
  assert.match(r.attention.join(' '), /no test file changed/);
});

test('credential files are blocked by name and secrets are never printed', { skip }, () => {
  const root = repository('sfra');
  const value = ['hunter', '2', 'hunter', '2'].join('');
  put(root, { 'dw.json': `{ "password": "${value}" }`, '.env.example': 'KEY=\n', [`${SHOP}/scripts/pay.js`]: `var apiKey = '${value}';\n` });
  git(root, 'add', '-A', '-f');
  const r = run(root, 'gate', 'commit');
  assert.equal(r.status, 1);
  assert.match(r.out, /\[credential-file\]/);
  assert.match(r.out, /\[secret-literal\]/);
  assert.doesNotMatch(r.out, /\.env\.example/);
  assert.ok(!r.out.includes(value));
  assert.ok(!run(root, 'gate', 'commit', '--json').out.includes(value));
});

test('project commands are listed as not run, never executed', { skip }, () => {
  const root = repository('sfra');
  put(root, { 'package.json': { scripts: { lint: 'node -e "require(\'fs\').writeFileSync(\'ran\',\'\')"', test: 'x' } } });
  const commit = gate(root, 'commit');
  assert.deepEqual(commit.notRun.map((c) => c.command), ['npm run lint']);
  assert.match(run(root, 'gate', 'commit').out, /NOT RUN by this tool/);
  assert.equal(fs.existsSync(path.join(root, 'ran')), false);
});

test('push and pr gates cover the branch, its commits and removed interfaces', { skip }, () => {
  const root = repository('sfra');
  git(root, 'checkout', '-q', '-b', 'feature');
  put(root, {
    'cartridges/app_storefront_base/cartridge/controllers/Account.js': lines("var server = require('server');", 'module.exports = server.exports();'),
  });
  fs.rmSync(path.join(root, SHOP, 'models/account.js'));
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Remove routes');
  for (const stage of ['push', 'pr']) {
    const r = gate(root, stage);
    assert.equal(r.compared, 'commits since main');
    assert.deepEqual(rules(r.findings), ['base-edited']);
    assert.deepEqual(r.breaking.map((b) => b.what).sort(), ['file deleted', 'route "Save" removed', 'route "Show" removed']);
    assert.equal(r.commits.length, 1);
  }
  assert.ok(gate(root, 'pr').notRun.some((c) => c.command === 'npm run test:integration' && /ask first/.test(c.note)));
});

test('a gate that cannot compare exits with 2 and never passes', { skip }, () => {
  const root = repository('sfra');
  assert.equal(run(root, 'gate', 'push', '--base', 'no-such-branch').status, 2);
  assert.equal(run(root, 'gate', 'push', '--base=--output=x').status, 2);
  git(root, 'branch', '-m', 'only');
  assert.equal(run(root, 'gate', 'pr').status, 2);
  assert.equal(run(root, 'gate', 'deploy').status, 2);
  assert.equal(run(project('sfra'), 'gate', 'commit').status, 2, 'no repository');
});

test('gate settings: stages, failOn, ignored rules and comments', { skip }, () => {
  const root = repository('sfra');
  put(root, { [`${SHOP}/scripts/new.js`]: lines('debugger;', '// compass-ignore open-redirect: target is checked above', 'res.redirect(req.querystring.rurl);') });
  const r = gate(root, 'commit');
  assert.deepEqual(rules(r.findings), ['debugger']);
  assert.deepEqual(r.ignored.map((i) => [i.rule, i.by]), [['open-redirect', 'comment']]);
  const configure = (settings) => put(root, { 'compass.skills.json': { gate: settings } });
  configure({ ignoreRules: ['debugger'] });
  assert.equal(run(root, 'gate', 'commit').status, 0);
  assert.match(run(root, 'gate', 'commit').out, /Suppressed findings/);
  configure({ failOn: 'critical' });
  assert.equal(run(root, 'gate', 'commit').status, 0);
  configure({ commit: false });
  assert.match(run(root, 'gate', 'commit').out, /NOTHING WAS CHECKED/);
  for (const bad of [{ failOn: 'never' }, { ignoreRules: ['nope'] }, { commit: 'no' }, { other: 1 }]) {
    configure(bad);
    assert.equal(run(root, 'gate', 'commit').status, 2, JSON.stringify(bad));
  }
  put(root, { 'compass.skills.json': '{ broken' });
  assert.equal(run(root, 'gate', 'commit').status, 2);
});

test('headless rules know server code from browser code', { skip }, () => {
  const root = repository('pwaKit');
  put(root, { 'app/components/pay.jsx': lines('const s = process.env.PWA_KIT_SLAS_CLIENT_SECRET', 'console.log(s)', "import {x} from 'y'", 'const y = 1'), 'app/ssr.js': 'const s = process.env.PWA_KIT_SLAS_CLIENT_SECRET\n' });
  const r = gate(root, 'commit');
  assert.deepEqual(r.findings.map((f) => [f.rule, f.file]), [['browser-secret', 'app/components/pay.jsx'], ['console-log', 'app/components/pay.jsx']]);
  assert.deepEqual(r.notRun.map((c) => c.command), ['npm run lint']);
});

test('awkward file names and content that looks like a diff header are read correctly', { skip }, () => {
  const root = repository('sfra');
  put(root, { [`${SHOP}/scripts/größe a.js`]: lines('++ b/other.js', '-- a/other.js', 'debugger;') });
  git(root, 'add', '-A');
  assert.deepEqual(gate(root, 'commit').findings.map((f) => [f.rule, f.line]), [['debugger', 3]]);
});
