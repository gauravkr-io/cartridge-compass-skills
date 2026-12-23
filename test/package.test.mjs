import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { project } from './fixtures.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const node = (args, cwd = ROOT) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8', stdio: 'pipe' });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'compass-install-'));
const SKILLS = fs.readdirSync(path.join(ROOT, 'skills')).sort();

test('every skill passes the specification checks', () => {
  assert.match(node(['scripts/validate.mjs']), /22 skills, 0 errors/);
});

test('each agent gets its own folder and the bundled script runs from there', () => {
  const folders = { claude: '.claude/skills', cursor: '.cursor/skills', copilot: '.github/skills', agents: '.agents/skills', codex: '.agents/skills' };
  for (const [agent, folder] of Object.entries(folders)) {
    const dir = tmp();
    node([path.join(ROOT, 'install.cjs'), '--agent', agent, '--dir', dir]);
    assert.deepEqual(fs.readdirSync(path.join(dir, folder)).sort(), SKILLS, agent);
    const out = node([path.join(dir, folder, 'sfcc-what-runs/scripts/compass.mjs'), 'overview', '--root', dir]);
    assert.match(out, /Workspace overview/);
  }
});

test('install is repeatable, selective and never touches foreign skills', () => {
  const dir = tmp();
  const foreign = path.join(dir, '.claude/skills/sfcc-review');
  fs.mkdirSync(foreign, { recursive: true });
  fs.writeFileSync(path.join(foreign, 'SKILL.md'), '---\nname: sfcc-review\ndescription: someone else\n---\n');
  const first = node([path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', dir, '--skills', 'sfcc-orient,sfcc-review']);
  assert.match(first, /skipped\s+sfcc-review/);
  assert.match(fs.readFileSync(path.join(foreign, 'SKILL.md'), 'utf8'), /someone else/);
  assert.match(node([path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', dir, '--skills', 'sfcc-orient']), /updated\s+sfcc-orient/);
  node([path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', dir, '--uninstall']);
  assert.deepEqual(fs.readdirSync(path.join(dir, '.claude/skills')), ['sfcc-review'], 'uninstall removes only our skills');
});

test('dry run writes nothing and the AGENTS.md block is managed between markers', () => {
  const dir = tmp();
  node([path.join(ROOT, 'install.cjs'), '--agent', 'cursor', '--dir', dir, '--dry-run', '--agents-md']);
  assert.deepEqual(fs.readdirSync(dir), []);
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), '# Team rules\n\nRun the tests.\n');
  for (let i = 0; i < 2; i++) node([path.join(ROOT, 'install.cjs'), '--agent', 'cursor', '--dir', dir, '--agents-md']);
  const text = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  assert.ok(text.startsWith('# Team rules\n\nRun the tests.\n'));
  assert.equal(text.split('compass-skills:begin').length, 2, 'the block is not duplicated');
  node([path.join(ROOT, 'install.cjs'), '--agent', 'cursor', '--dir', dir, '--agents-md', '--uninstall']);
  assert.equal(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8').trim(), '# Team rules\n\nRun the tests.');
});

test('bad installer input is rejected', () => {
  for (const args of [['--agent', 'nope'], ['--agent', '__proto__'], ['--agent', 'claude', '--skills', 'missing'], ['--agent', 'claude', '--scope', 'world'], ['--wat']]) {
    assert.throws(() => node([path.join(ROOT, 'install.cjs'), ...args]), (err) => err.status === 2);
  }
});

test('skills name only skills that exist', () => {
  for (const name of SKILLS) {
    const text = fs.readFileSync(path.join(ROOT, 'skills', name, 'SKILL.md'), 'utf8');
    for (const m of text.matchAll(/\bsfcc-[a-z]+(?:-[a-z]+)*\b/g)) assert.ok(SKILLS.includes(m[0]), `${name} mentions unknown skill ${m[0]}`);
  }
});

test('old Node.js gets a clear message instead of a module error', () => {
  const dir = tmp();
  const fake = path.join(dir, 'old-node.cjs');
  fs.writeFileSync(fake, "Object.defineProperty(process.versions, 'node', { value: '12.16.0' });");
  assert.throws(
    () => node(['--require', fake, path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', dir]),
    (err) => err.status === 1 && /Node\.js 18\.17 or newer is required\. You have 12\.16\.0/.test(err.stderr),
  );
  assert.equal(fs.existsSync(path.join(dir, '.claude')), false);
});

test('a second copy in another agent folder is reported', () => {
  const dir = tmp();
  node([path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', dir]);
  const out = node([path.join(ROOT, 'install.cjs'), '--agent', 'agents', '--dir', dir]);
  assert.match(out, /also installed in/);
  assert.match(out, /\.claude/);
  node([path.join(ROOT, 'install.cjs'), '--agent', 'agents', '--dir', dir, '--uninstall']);
  const clean = node([path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', dir]);
  assert.doesNotMatch(clean, /also installed in/);
});

test('the package exposes the installer as an npx command', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.bin['cartridge-compass-skills'], 'install.cjs');
});

test('old Node.js gets a non-blocking warning about the B2C Developer Tooling', () => {
  const dir = tmp();
  const fake = path.join(dir, 'node-20.cjs');
  fs.writeFileSync(fake, "Object.defineProperty(process.versions, 'node', { value: '20.11.0' });");
  const out = node(['--require', fake, path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', dir]);
  assert.match(out, /Node\.js 22\.19 or later/);
  assert.match(out, /b2c-dx-mcp/);
  assert.equal(fs.readdirSync(path.join(dir, '.claude/skills')).length, SKILLS.length);
  const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'compass-install-'));
  fs.writeFileSync(fake, "Object.defineProperty(process.versions, 'node', { value: '22.19.0' });");
  assert.doesNotMatch(node(['--require', fake, path.join(ROOT, 'install.cjs'), '--agent', 'claude', '--dir', fresh]), /b2c-dx-mcp/);
});

const install = (dir, home, ...args) => spawnSync(process.execPath, [path.join(ROOT, 'install.cjs'), '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
const installed = (dir) => fs.readdirSync(path.join(dir, '.claude/skills')).sort();
const configOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'compass.skills.json'), 'utf8'));

test('a profile installs its skills, saves the choice, and a later run repeats it', () => {
  const [dir, home] = [tmp(), tmp()];
  assert.equal(install(dir, home, '--agent', 'claude').status, 0);
  assert.deepEqual(installed(dir), SKILLS, 'everything is on without a config');
  assert.equal(fs.existsSync(path.join(dir, 'compass.skills.json')), false);
  const r = install(dir, home, '--agent', 'claude', '--profile', 'sfra', '--enable', 'sfcc-scapi');
  assert.match(r.stdout, /turned off sfcc-headless-build: profile sfra \(project\)/);
  const now = installed(dir);
  assert.ok(now.includes('sfcc-scapi') && now.includes('sfcc-cartridge-build') && now.includes('sfcc-instance-safety'));
  assert.ok(!now.includes('sfcc-ocapi') && !now.includes('sfcc-headless-build'));
  assert.deepEqual(configOf(dir), { profile: 'sfra', enable: ['sfcc-scapi'], disable: [] });
  install(dir, home, '--agent', 'claude');
  assert.deepEqual(installed(dir), now);
});

test('SCAPI and OCAPI switch independently and other settings in the file survive', () => {
  const [dir, home] = [tmp(), tmp()];
  fs.writeFileSync(path.join(dir, 'compass.skills.json'), JSON.stringify({ gate: { failOn: 'medium' } }));
  install(dir, home, '--agent', 'claude', '--disable', 'sfcc-ocapi');
  assert.deepEqual(SKILLS.filter((s) => !installed(dir).includes(s)), ['sfcc-ocapi']);
  install(dir, home, '--agent', 'claude', '--enable', 'sfcc-ocapi', '--disable', 'sfcc-scapi');
  assert.deepEqual(SKILLS.filter((s) => !installed(dir).includes(s)), ['sfcc-scapi']);
  assert.deepEqual(configOf(dir), { gate: { failOn: 'medium' }, enable: ['sfcc-ocapi'], disable: ['sfcc-scapi'] });
});

test('home settings apply to every project and the project wins', () => {
  const [dir, home] = [tmp(), tmp()];
  fs.writeFileSync(path.join(home, 'compass.skills.json'), JSON.stringify({ profile: 'headless', disable: ['sfcc-debug'] }));
  install(dir, home, '--agent', 'claude');
  assert.ok(installed(dir).includes('sfcc-headless-build') && !installed(dir).includes('sfcc-debug'));
  install(dir, home, '--agent', 'claude', '--profile', 'legacy', '--enable', 'sfcc-debug');
  assert.ok(installed(dir).includes('sfcc-legacy') && installed(dir).includes('sfcc-debug') && !installed(dir).includes('sfcc-headless-build'));
  assert.match(install(dir, home, '--agent', 'claude', '--status').stdout, /on\s+sfcc-debug\s+enabled \(project\)/);
});

test('--all brings back every skill, also ones turned off in the project or at home', () => {
  const [dir, home] = [tmp(), tmp()];
  fs.writeFileSync(path.join(home, 'compass.skills.json'), JSON.stringify({ profile: 'core', disable: ['sfcc-debug'] }));
  install(dir, home, '--agent', 'claude', '--profile', 'sfra', '--disable', 'sfcc-scapi,sfcc-review');
  assert.ok(installed(dir).length < SKILLS.length);
  assert.equal(install(dir, home, '--agent', 'claude', '--all').status, 0);
  assert.deepEqual(installed(dir), SKILLS);
  install(dir, home, '--agent', 'claude');
  assert.deepEqual(installed(dir), SKILLS, 'a later run keeps them');
  for (const extra of [['--profile', 'sfra'], ['--skills', 'sfcc-orient'], ['--uninstall']]) assert.equal(install(dir, home, '--agent', 'claude', '--all', ...extra).status, 2);
});

test('status, recommend and dry run change nothing', () => {
  const [dir, home] = [project('hybrid'), tmp()];
  const before = fs.readdirSync(dir).sort();
  const r = install(dir, home, '--recommend');
  assert.match(r.stdout, /Recommended: --profile hybrid/);
  assert.match(install(dir, home, '--agent', 'claude', '--status').stdout, /NOT INSTALLED YET/);
  assert.equal(install(dir, home, '--agent', 'claude', '--profile', 'hybrid', '--dry-run').status, 0);
  assert.deepEqual(fs.readdirSync(dir).sort(), before);
});

test('each sample project gets the matching recommendation', () => {
  const expected = { sfra: '--profile sfra', pwaKit: '--profile headless', scapiAndOcapi: '--profile sfra --enable sfcc-scapi', risky: '--profile sfra', legacy: '--profile legacy' };
  for (const [name, text] of Object.entries(expected)) assert.ok(install(project(name), tmp(), '--recommend').stdout.includes(`Recommended: ${text}`), name);
  assert.match(install(tmp(), tmp(), '--recommend').stdout, /No recommendation/);
});

test('switching a skill off never removes a foreign skill, and a bad config changes nothing', () => {
  const [dir, home] = [tmp(), tmp()];
  const foreign = path.join(dir, '.claude/skills/sfcc-ocapi');
  fs.mkdirSync(foreign, { recursive: true });
  fs.writeFileSync(path.join(foreign, 'SKILL.md'), '---\nname: sfcc-ocapi\ndescription: someone else\n---\n');
  install(dir, home, '--agent', 'claude', '--disable', 'sfcc-ocapi,sfcc-instance-safety');
  assert.match(fs.readFileSync(path.join(foreign, 'SKILL.md'), 'utf8'), /someone else/);
  const now = installed(dir);
  for (const bad of ['{ broken', '[]', '{"profile":"nope"}', '{"enable":["nope"]}', '{"disable":"sfcc-scapi"}']) {
    fs.writeFileSync(path.join(dir, 'compass.skills.json'), bad);
    assert.equal(install(dir, home, '--agent', 'claude').status, 2, bad);
    assert.equal(install(dir, home, '--agent', 'claude', '--enable', 'sfcc-scapi').status, 2, bad);
    assert.equal(fs.readFileSync(path.join(dir, 'compass.skills.json'), 'utf8'), bad);
  }
  assert.deepEqual(installed(dir), now);
  for (const args of [['--profile', 'nope'], ['--enable', 'nope'], ['--enable', 'sfcc-scapi', '--disable', 'sfcc-scapi'], ['--skills', 'sfcc-orient', '--profile', 'sfra'], ['--uninstall', '--profile', 'sfra']]) {
    assert.equal(install(tmp(), home, '--agent', 'claude', ...args).status, 2, args.join(' '));
  }
});

test('a skill that is on works without the skills that are off', () => {
  const [dir, home] = [tmp(), tmp()];
  install(dir, home, '--agent', 'claude', '--profile', 'core');
  for (const name of installed(dir)) {
    const text = fs.readFileSync(path.join(dir, '.claude/skills', name, 'SKILL.md'), 'utf8');
    const missing = [...text.matchAll(/\bsfcc-[a-z]+(?:-[a-z]+)*\b/g)].map((m) => m[0]).filter((s) => !installed(dir).includes(s));
    if (missing.length) assert.match(text, /If a skill named here is not installed/, `${name} names ${missing.join(', ')}`);
  }
});

test('a file in the way gives a clear message instead of a stack trace', () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, '.claude'));
  fs.writeFileSync(path.join(dir, '.claude/skills'), 'not a folder');
  const r = install(dir, tmp(), '--agent', 'claude');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /The installation is not complete/);
  assert.doesNotMatch(r.stderr, /\n\s+at /);
});
