#!/usr/bin/env node
/**
 * Installs the skills into the folder a coding agent reads.
 *
 * It copies skill folders, removes the ones that are turned off, and saves that
 * choice in compass.skills.json when asked to. It never overwrites or removes a
 * skill folder that did not come from this package. Node.js 18 or newer.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MARK = 'author: cartridge-compass';
const TARGETS = {
  claude: { project: '.claude/skills', user: '.claude/skills', label: 'Claude Code (also read by Cursor and GitHub Copilot)' },
  cursor: { project: '.cursor/skills', user: '.cursor/skills', label: 'Cursor' },
  copilot: { project: '.github/skills', user: '.copilot/skills', label: 'GitHub Copilot' },
  agents: { project: '.agents/skills', user: '.agents/skills', label: 'Codex and other agents (also read by Cursor and GitHub Copilot)' },
};
TARGETS.codex = TARGETS.agents;
const CONFIG = 'compass.skills.json';
const CATALOG = JSON.parse(fs.readFileSync(path.join(HERE, 'skills.catalog.json'), 'utf8'));
const PROFILES = Object.keys(CATALOG.profiles);

const HELP = `Install Cartridge Compass Skills

Usage: node install.cjs --agent <name> [options]
   or: npx github:gauravkr-io/cartridge-compass-skills --agent <name> [options]

  --agent <name>    claude, cursor, copilot, codex or agents
  --scope <scope>   project (default): into the current folder. user: into your home folder
  --dir <folder>    Project folder to install into. Default: current folder
  --skills <list>   Copy only these skills this once, ignoring ${CONFIG}
  --agents-md       Also add the always-on guidance block to AGENTS.md in the project
  --uninstall       Remove the skills this package installed
  --dry-run         Show what would happen
  --list            List the skills in this package

Turn skills on and off (saved in ${CONFIG}, then applied)
  --all             Turn on every skill, also ones that were turned off before
  --profile <name>  ${PROFILES.join(', ')}
  --enable <list>   Turn on these skills in addition to the profile
  --disable <list>  Turn off these skills
  --status          Show which skills are on, and why. Changes nothing
  --recommend       Detect the architecture and suggest a profile. Changes nothing

Without ${CONFIG} every skill is installed. A skill that is off is removed from the agent's folder,
so the agent never sees it. ${CONFIG} in your home folder applies to all projects, and the one
in the project wins.

Agents and folders
${Object.entries(TARGETS).filter(([k]) => k !== 'codex').map(([k, t]) => `  ${k.padEnd(8)} ${t.project.padEnd(16)} ${t.label}`).join('\n')}

Install into ONE folder per project. Cursor and Copilot also read .claude/skills and .agents/skills,
so installing twice makes every skill appear twice.
`;

// PowerShell and cmd do not expand ~ for programs, so do it here.
function expandHome(value) {
  if (value === '~') return os.homedir();
  if (/^~[\\/]/.test(value)) return path.join(os.homedir(), value.slice(2));
  return value;
}

function fail(message) {
  console.error(`install: ${message}`);
  process.exit(2);
}

function parse(argv) {
  const opts = { scope: 'project' };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (['agents-md', 'uninstall', 'dry-run', 'list', 'help', 'status', 'recommend', 'all'].includes(key)) opts[key] = true;
    else if (['agent', 'scope', 'dir', 'skills', 'profile', 'enable', 'disable'].includes(key)) {
      opts[key] = argv[++i];
      if (!opts[key]) fail(`--${key} needs a value.`);
    } else fail(`unknown option ${argv[i]}. Run with --help.`);
  }
  return opts;
}

const isOurs = (dir) => {
  try {
    return fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8').includes(MARK);
  } catch {
    return false;
  }
};

// Cursor and Copilot also read .claude/skills and .agents/skills, so a second copy shows every skill twice.
function warnAboutOtherCopies(base, scope, dest) {
  const folders = new Set(Object.values(TARGETS).map((t) => path.join(base, t[scope])));
  const others = [...folders].filter((folder) => {
    if (folder === dest || !fs.existsSync(folder)) return false;
    return fs.readdirSync(folder).some((name) => isOurs(path.join(folder, name)));
  });
  if (!others.length) return;
  console.log('\nWarning: these skills are also installed in:');
  for (const folder of others) console.log(`  ${folder}`);
  console.log('An agent that reads more than one of these folders will show every skill twice.');
  console.log('Keep one copy. Remove another with: --agent <name> --uninstall');
}

// The skills run on Node 18.17+, but the Salesforce B2C Developer Tooling needs a newer Node.
const B2C_TOOLING_NODE = [22, 19];

function warnIfNodeTooOldForB2cTooling() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major > B2C_TOOLING_NODE[0] || (major === B2C_TOOLING_NODE[0] && minor >= B2C_TOOLING_NODE[1])) return;
  console.log(`\nWarning: you are running Node.js ${process.versions.node}.`);
  console.log(`To use the Salesforce B2C Developer Tooling (b2c CLI and the b2c-dx-mcp MCP server) with your agent, you need Node.js ${B2C_TOOLING_NODE.join('.')} or later.`);
  console.log('The skills themselves work fine on this version. Upgrade from https://nodejs.org if you plan to use the b2c tooling or MCP connection.');
}

const names = (value) => value.split(',').map((s) => s.trim()).filter(Boolean);

function readConfig(folder, available) {
  const file = path.join(folder, CONFIG);
  if (!fs.existsSync(file)) return null;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (err) {
    fail(`${file} is not valid JSON (${err.message}). Nothing was changed.`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(`${file} must contain a JSON object. Nothing was changed.`);
  if (data.profile !== undefined && !PROFILES.includes(data.profile)) fail(`${file}: unknown profile "${data.profile}". Use one of: ${PROFILES.join(', ')}.`);
  for (const key of ['enable', 'disable']) {
    if (data[key] === undefined) continue;
    if (!Array.isArray(data[key])) fail(`${file}: "${key}" must be a list of skill names.`);
    const unknown = data[key].filter((s) => !available.includes(s));
    if (unknown.length) fail(`${file}: unknown skills in "${key}": ${unknown.join(', ')}. Run with --list.`);
  }
  return data;
}

function profileSkills(profile, available) {
  if (profile === 'all') return [...available];
  return available.filter((s) => CATALOG.skills[s].profiles.some((p) => p === 'core' || p === profile));
}

/** Home settings first, then the project's, so the project wins. Returns the reason for each skill. */
function resolveSkills(layers, available) {
  const profileLayer = [...layers].reverse().find((l) => l.data.profile);
  const profile = profileLayer ? profileLayer.data.profile : 'all';
  const inProfile = profileSkills(profile, available);
  const state = new Map(available.map((s) => [s, { on: inProfile.includes(s), why: profileLayer ? `profile ${profile} (${profileLayer.from})` : 'default' }]));
  for (const { data, from } of layers) {
    for (const s of data.enable || []) state.set(s, { on: true, why: `enabled (${from})` });
    for (const s of data.disable || []) state.set(s, { on: false, why: `disabled (${from})` });
  }
  return { profile, state };
}

function detectProfile(base, available) {
  const script = path.join(HERE, 'src/compass.mjs');
  const data = JSON.parse(execFileSync(process.execPath, [script, 'overview', '--json', '--root', base], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  const types = new Set(data.repositories.flatMap((r) => r.architecture.map((a) => a.type)));
  const has = (...list) => list.some((t) => types.has(t));
  const headless = has('pwa-kit', 'storefront-next');
  const legacy = has('sgjc', 'pipelines');
  const cartridges = legacy || has('sfra', 'custom-controllers');
  const profile = headless && cartridges ? 'hybrid' : headless ? 'headless' : legacy ? 'legacy' : has('sfra', 'custom-controllers', 'integration', 'scapi-custom-api', 'api-hooks', 'bm-extension', 'commerce-app') ? 'sfra' : null;
  const extra = [];
  if (profile) {
    const base = profileSkills(profile, available);
    if (has('scapi-custom-api', 'api-hooks', 'scapi-client')) extra.push('sfcc-scapi');
    if (legacy) extra.push('sfcc-legacy', 'sfcc-ocapi');
    if (data.repositories.filter((r) => r.cartridges.length || r.architecture.length).length > 1) extra.push('sfcc-cross-repo');
    return { types: [...types], profile, extra: [...new Set(extra)].filter((s) => !base.includes(s)) };
  }
  return { types: [...types], profile, extra };
}

function printRecommendation(base, available) {
  const found = detectProfile(base, available);
  console.log(`Detected in ${base}: ${found.types.join(', ') || 'no SFCC architecture'}`);
  if (!found.profile) return console.log('No recommendation. Run this from the folder that contains your SFCC repositories, or choose a profile yourself.');
  console.log(`Recommended: --profile ${found.profile}${found.extra.length ? ` --enable ${found.extra.join(',')}` : ''}`);
  console.log('Detection reads local files only, and nothing was changed. If you still call OCAPI, also enable sfcc-ocapi.');
}

function saveConfig(base, opts, available, dry) {
  for (const key of ['enable', 'disable']) {
    const unknown = opts[key] ? names(opts[key]).filter((s) => !available.includes(s)) : [];
    if (unknown.length) fail(`unknown skills: ${unknown.join(', ')}. Run with --list.`);
  }
  if (opts.profile && !PROFILES.includes(opts.profile)) fail(`unknown profile "${opts.profile}". Use one of: ${PROFILES.join(', ')}.`);
  const on = opts.enable ? names(opts.enable) : [];
  const off = opts.disable ? names(opts.disable) : [];
  const both = on.filter((s) => off.includes(s));
  if (both.length) fail(`${both.join(', ')} cannot be enabled and disabled at once.`);
  const data = readConfig(base, available) || {};
  if (opts.all) {
    // A skill that is disabled in the home folder needs an explicit "enable" here to come back.
    const home = path.resolve(base) === path.resolve(os.homedir()) ? null : readConfig(os.homedir(), available);
    Object.assign(data, { profile: 'all', enable: (home && home.disable) || [], disable: [] });
  }
  if (opts.profile) data.profile = opts.profile;
  data.enable = [...new Set([...(data.enable || []).filter((s) => !off.includes(s)), ...on])];
  data.disable = [...new Set([...(data.disable || []).filter((s) => !on.includes(s)), ...off])];
  if (!dry) fs.writeFileSync(path.join(base, CONFIG), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`${dry ? '[dry run] ' : ''}Saved ${path.join(base, CONFIG)}`);
  return data;
}

function printStatus(resolved, dest, available) {
  console.log(`Profile: ${resolved.profile}`);
  for (const s of available) {
    const { on, why } = resolved.state.get(s);
    const installed = dest && isOurs(path.join(dest, s));
    const note = dest && on !== Boolean(installed) ? (on ? '  NOT INSTALLED YET, run the installer' : '  STILL INSTALLED, run the installer') : '';
    console.log(`  ${on ? 'on ' : 'off'} ${s.padEnd(24)} ${why}${note}`);
  }
}

function main() {
  const opts = parse(process.argv.slice(2));
  const available = fs.readdirSync(path.join(HERE, 'skills')).filter((n) => fs.existsSync(path.join(HERE, 'skills', n, 'SKILL.md'))).sort();
  if (opts.help || (!opts.agent && !opts.list && !opts.status && !opts.recommend)) return console.log(HELP);
  if (opts.list) return console.log(available.join('\n'));
  const target = Object.hasOwn(TARGETS, opts.agent || '') ? TARGETS[opts.agent] : undefined;
  if (!target && opts.agent) fail(`unknown agent "${opts.agent}". Use one of: ${Object.keys(TARGETS).join(', ')}.`);
  if (!['project', 'user'].includes(opts.scope)) fail('--scope must be project or user.');
  if (opts.all && (opts.profile || opts.enable || opts.disable)) fail('--all turns on every skill. Do not combine it with --profile, --enable or --disable.');
  const changesConfig = opts.all || opts.profile || opts.enable || opts.disable;
  if (opts.skills && changesConfig) fail('--skills is a one-time choice. Do not combine it with --all, --profile, --enable or --disable.');
  if (opts.uninstall && changesConfig) fail('--uninstall removes skills. Do not combine it with --all, --profile, --enable or --disable.');
  const unknown = opts.skills ? names(opts.skills).filter((s) => !available.includes(s)) : [];
  if (unknown.length) fail(`unknown skills: ${unknown.join(', ')}. Run with --list.`);

  const base = opts.scope === 'user' ? os.homedir() : path.resolve(expandHome(opts.dir || '.'));
  if (!fs.existsSync(base)) fail(`folder does not exist: ${base}`);
  if (opts.recommend) return printRecommendation(base, available);
  const dest = target && path.join(base, target[opts.scope]);
  const layersFor = (own) => [
    ...(path.resolve(base) !== path.resolve(os.homedir()) ? [{ from: 'home', data: readConfig(os.homedir(), available) }] : []),
    { from: opts.scope === 'user' ? 'home' : 'project', data: own },
  ].filter((l) => l.data);
  if (opts.status) return printStatus(resolveSkills(layersFor(readConfig(base, available)), available), dest, available);
  const own = opts.uninstall || opts.skills ? null : changesConfig ? saveConfig(base, opts, available, opts['dry-run']) : readConfig(base, available);
  const layers = opts.uninstall || opts.skills ? [] : layersFor(own);
  const { state } = resolveSkills(layers, available);
  const wanted = opts.skills ? names(opts.skills) : available.filter((s) => state.get(s).on);
  const dry = opts['dry-run'] ? '[dry run] ' : '';
  console.log(`${dry}${opts.uninstall ? 'Removing from' : 'Installing into'} ${dest}`);

  for (const name of wanted) {
    const to = path.join(dest, name);
    const exists = fs.existsSync(to);
    if (exists && !isOurs(to)) {
      console.log(`  skipped   ${name}: a different skill with this name is already there. It was not touched.`);
      continue;
    }
    if (opts.uninstall) {
      if (!exists) continue;
      if (!opts['dry-run']) fs.rmSync(to, { recursive: true });
      console.log(`  removed   ${name}`);
      continue;
    }
    if (!opts['dry-run']) {
      if (exists) fs.rmSync(to, { recursive: true });
      fs.cpSync(path.join(HERE, 'skills', name), to, { recursive: true });
    }
    console.log(`  ${exists ? 'updated  ' : 'installed'} ${name}`);
  }

  for (const name of layers.length ? available.filter((s) => !wanted.includes(s)) : []) {
    const to = path.join(dest, name);
    if (!isOurs(to)) continue;
    if (!opts['dry-run']) fs.rmSync(to, { recursive: true });
    console.log(`  turned off ${name}: ${state.get(name).why}`);
  }
  if (layers.length && !wanted.includes('sfcc-instance-safety')) console.log('\nWarning: sfcc-instance-safety is off. It tells the agent to ask before it changes an instance.');

  if (opts['agents-md'] && opts.scope === 'project') {
    const file = path.join(base, 'AGENTS.md');
    const block = fs.readFileSync(path.join(HERE, 'templates/AGENTS.snippet.md'), 'utf8').trim();
    const begin = '<!-- compass-skills:begin -->';
    const end = '<!-- compass-skills:end -->';
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const a = current.indexOf(begin);
    const b = current.indexOf(end);
    let next;
    if (opts.uninstall) next = a >= 0 && b > a ? (current.slice(0, a) + current.slice(b + end.length)).replace(/\n{3,}/g, '\n\n') : current;
    else if (a >= 0 && b > a) next = current.slice(0, a) + `${begin}\n${block}\n${end}` + current.slice(b + end.length);
    else next = `${current.trimEnd()}${current.trim() ? '\n\n' : ''}${begin}\n${block}\n${end}\n`;
    if (next !== current) {
      if (!opts['dry-run']) fs.writeFileSync(file, next);
      console.log(`  ${opts.uninstall ? 'removed block from' : 'updated  '} AGENTS.md`);
    }
  }
  if (!opts.uninstall) warnAboutOtherCopies(base, opts.scope, dest);
  if (!opts.uninstall && !opts['dry-run']) warnIfNodeTooOldForB2cTooling();
  if (!opts.uninstall && !opts.skills && !layers.length) console.log(`\nEvery skill is on. To load only what this project needs, run again with --recommend.`);
  if (!opts.uninstall) console.log('\nStart a new agent session, then ask: "Orient yourself in this SFCC project."');
}

try {
  main();
} catch (err) {
  // A full disk, a read-only folder or a file in the way. Anything else is a bug and keeps its stack trace.
  if (!err.syscall) throw err;
  console.error(`Error: ${err.message}\nThe installation is not complete. Fix the cause and run the same command again.`);
  process.exit(1);
}
