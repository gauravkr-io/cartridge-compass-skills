#!/usr/bin/env node
/**
 * compass: read-only facts about a Salesforce B2C Commerce workspace.
 *
 * Answers questions that depend on the cartridge path of each site, for every
 * site at once and across several repositories. It never writes files, never
 * reads dw.json or other credential files, and never contacts an instance.
 * The only commands that run another program are "gate", "context authors" and
 * "context check --entry", which run read-only git commands. "gate" never runs
 * the project's own scripts. It lists them as not run.
 *
 * Node.js 18 or newer. No dependencies. Run with --help for usage.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const VERSION = '3.0.0';
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.cache', '.idea', '.vscode', '.turbo', 'out', '.react-router', '.claude', '.cursor', '.agents', '.github', '.sfcc-kit']);
const NEVER_READ = /(^|\/)(dw\.json|\.env(\..*)?|.*\.(pem|key|p12|pfx|jks))$/;
const MAX_FILES = 60000;
const MAX_BYTES = 768 * 1024;
const CARTRIDGE_FOLDERS = ['controllers', 'scripts', 'templates', 'pipelines', 'models', 'rest-apis', 'static', 'forms', 'experience', 'client'];

const HELP = `compass ${VERSION}: read-only facts about an SFCC workspace

Usage: node compass.mjs <command> [options]

Commands
  overview                     Repositories, architectures, cartridges, sites and what is not configured
  sites                        Site matrix: shared cartridges, differences, cartridges missing locally
  resolve --route Cart-Show    Which controller files serve a route, per site
  resolve --template a/b       Which template file wins, per site
  resolve --file scripts/x.js  Which copy of a file (relative to cartridge/) wins, per site
  hooks [--point name]         Hook registrations in cartridge path order, per site
  impact <file>                Which sites a change to this file reaches, and what depends on it
  gate <commit|push|pr>        Review a change before commit, push or pull request. Exits with 1 when blocked
  audit [area]                 Rules over the whole code base. Areas: security, performance, quality
  deps                         Cartridges that require each other by name, cycles, superModule without a base
  metadata --find <id>         Where an attribute, object type or preference ID is defined in metadata XML
  context <subcommand>         Optional shared team context: status, discover, list, find, authors, check (read-only)

Options
  --root <dir>      Folder to scan. Repeatable. Default: current directory
  --sites <file>    JSON with sites and cartridge paths. Default: auto-discovery (see below)
  --path <a:b:c>    Use this single cartridge path instead of site configuration
  --site <ids>      Limit to these site IDs, comma separated
  --export <id>     With "sites": print one site's path as a:b:c, for SFCC_CARTRIDGES
  --base <ref>      With "gate push" and "gate pr": compare with this branch or commit
  --context <dir>   With "context": use this folder instead of compass.context.local.json
  --entry <file|->  With "context check": validate one proposed entry (- reads standard input)
  --ticket <id>     With "context authors": commits that mention this ticket
  --repo <dir>      With "context authors": read this repository only (default: the roots and their repositories)
  --paths <a,b>     With "context authors": limit to these paths in the repository
  --since <when>    With "context authors" and "check": how far back to read history (default 18.months.ago)
  --json            Machine-readable output
  --max <n>         Maximum list items in text output (default 25)

Cartridge paths are discovered in this order and never guessed:
  --path, --sites, docs/ai/site-map.json or compass.sites.json under a root,
  then <custom-cartridges> in sites/<id>/site.xml files found in the scan.
Without any of these, answers list every candidate and say that precedence is unknown.
`;

// ---------- small helpers ----------

const toPosix = (p) => p.split(path.sep).join('/');
const uniq = (list) => [...new Set(list)];

function readText(file) {
  if (NEVER_READ.test(toPosix(file))) return '';
  try {
    if (fs.statSync(file).size > MAX_BYTES) return '';
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function readJson(file) {
  const text = readText(file);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

function parseArgs(argv) {
  const opts = { roots: [], positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      opts.positional.push(a);
      continue;
    }
    const key = a.slice(2);
    if (key === 'json' || key === 'help') {
      opts[key] = true;
      continue;
    }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) fail(`--${key} needs a value.`);
    if (key === 'root') opts.roots.push(value);
    else opts[key] = value;
  }
  opts.command = opts.positional.shift();
  if (!opts.roots.length) opts.roots.push('.');
  opts.max = Number(opts.max) > 0 ? Number(opts.max) : 25;
  return opts;
}

function fail(message) {
  console.error(`compass: ${message}`);
  process.exit(2);
}

// ---------- scanning ----------

function isCartridgeDir(dir, name) {
  const inner = path.join(dir, 'cartridge');
  try {
    if (!fs.statSync(inner).isDirectory()) return false;
  } catch {
    return false;
  }
  if (fs.existsSync(path.join(dir, '.project')) || fs.existsSync(path.join(inner, `${name}.properties`))) return true;
  return CARTRIDGE_FOLDERS.some((f) => fs.existsSync(path.join(inner, f)));
}

function listCartridgeFiles(inner) {
  const files = new Map();
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(full);
      } else if (e.isFile()) {
        files.set(toPosix(path.relative(inner, full)), full);
      }
    }
  };
  walk(inner);
  return files;
}

function scan(rootArgs) {
  const roots = rootArgs.map((r) => path.resolve(r));
  const state = { roots, cartridges: [], packages: [], siteXml: [], commerceApps: [], truncated: false, seen: 0 };
  for (const root of roots) {
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`root is not a folder: ${root}`);
    walkRoot(root, root, state);
  }
  state.cartridges.sort((a, b) => a.name.localeCompare(b.name) || a.rel.localeCompare(b.rel));
  return state;
}

function repoOf(root, dir) {
  let cur = dir;
  while (cur.startsWith(root)) {
    if (fs.existsSync(path.join(cur, '.git'))) return cur;
    if (cur === root) break;
    cur = path.dirname(cur);
  }
  const first = toPosix(path.relative(root, dir)).split('/')[0];
  return first && first !== '..' ? path.join(root, first) : root;
}

function walkRoot(root, dir, state) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (state.truncated) return;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      if (isCartridgeDir(full, e.name)) {
        const files = listCartridgeFiles(path.join(full, 'cartridge'));
        state.seen += files.size;
        const repo = repoOf(root, full);
        state.cartridges.push({ name: e.name, dir: full, rel: toPosix(path.relative(root, full)), root, repo, repoName: path.basename(repo), files });
        continue;
      }
      walkRoot(root, full, state);
    } else if (e.isFile()) {
      if (++state.seen > MAX_FILES) {
        state.truncated = true;
        return;
      }
      if (e.name === 'package.json') state.packages.push({ file: full, repo: repoOf(root, dir) });
      else if (e.name === 'site.xml' && path.basename(path.dirname(dir)) === 'sites') state.siteXml.push(full);
      else if (e.name === 'commerce-app.json') state.commerceApps.push({ file: full, repo: repoOf(root, dir) });
    }
  }
}

// ---------- sites ----------

function normalizePath(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(':');
  return list.map((c) => String(c).trim().replace(/^-+/, '')).filter(Boolean);
}

function loadSites(opts, state) {
  const result = { source: 'not configured', sites: [], bmPath: null, notes: [] };
  if (opts.path) {
    result.source = '--path';
    result.sites = [{ id: '(given path)', cartridgePath: normalizePath(opts.path) }];
    return result;
  }
  const candidates = opts.sites ? [path.resolve(opts.sites)] : state.roots.flatMap((r) => [path.join(r, 'docs/ai/site-map.json'), path.join(r, 'compass.sites.json')]);
  for (const file of candidates) {
    if (!fs.existsSync(file)) {
      if (opts.sites) fail(`sites file not found: ${file}`);
      continue;
    }
    const data = readJson(file);
    const list = Array.isArray(data) ? data : data && data.sites;
    if (!Array.isArray(list)) {
      result.notes.push(`${toPosix(file)} is not valid site configuration. It was ignored.`);
      continue;
    }
    for (const s of list) {
      const id = s && typeof s.id === 'string' && s.id.trim();
      const cartridgePath = s ? normalizePath(s.cartridgePath) : [];
      if (id && cartridgePath.length) result.sites.push({ id, cartridgePath });
      else result.notes.push(`${toPosix(file)}: a site entry without id or cartridgePath was ignored.`);
    }
    const bm = data && data.businessManager && data.businessManager.cartridgePath;
    if (bm) result.bmPath = normalizePath(bm);
    if (result.sites.length) {
      result.source = toPosix(file);
      break;
    }
  }
  if (!result.sites.length && state.siteXml.length) {
    const byId = new Map();
    for (const file of [...state.siteXml].sort()) {
      const m = readText(file).match(/<custom-cartridges>([^<]*)<\/custom-cartridges>/);
      if (m && m[1].trim()) byId.set(path.basename(path.dirname(file)), { cartridgePath: normalizePath(m[1]), file });
    }
    result.sites = [...byId.entries()].map(([id, v]) => ({ id, cartridgePath: v.cartridgePath }));
    if (result.sites.length) {
      result.source = 'site.xml files in the scanned code';
      result.notes.push('Paths come from site.xml in import data. They may differ from the instance. When several files exist for a site, the last one by path order was used.');
    }
  }
  if (opts.site) {
    const wanted = opts.site.split(',').map((s) => s.trim());
    const unknown = wanted.filter((w) => !result.sites.some((s) => s.id === w));
    if (unknown.length) result.notes.push(`Unknown site IDs ignored: ${unknown.join(', ')}.`);
    result.sites = result.sites.filter((s) => wanted.includes(s.id));
  }
  return result;
}

function cartridgeIndex(state) {
  const byName = new Map();
  const duplicates = [];
  for (const c of state.cartridges) {
    if (byName.has(c.name)) duplicates.push(c.name);
    else byName.set(c.name, c);
  }
  return { byName, duplicates: uniq(duplicates) };
}

/** Groups sites that produce the same answer, so 19 sites read as a few lines. */
function groupBySignature(entries) {
  const groups = new Map();
  for (const e of entries) {
    if (!groups.has(e.signature)) groups.set(e.signature, { sites: [], answer: e.answer });
    groups.get(e.signature).sites.push(e.site);
  }
  return [...groups.values()].sort((a, b) => b.sites.length - a.sites.length);
}

// ---------- controllers ----------

function parseController(file, action) {
  const src = readText(file);
  const sfra = /require\(\s*['"]server['"]\s*\)/.test(src);
  const guard = /guard\.\w+\(|require\([^)]*scripts\/guard['"]\)/.test(src);
  const info = { style: sfra ? 'sfra' : guard ? 'sgjc' : /\.public\s*=\s*true/.test(src) ? 'classic' : 'unknown', extendsBase: false, defs: [], dynamic: false };
  info.extendsBase = sfra && /server\.extend\(/.test(src) && /module\.superModule/.test(src);
  const escaped = action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const m of src.matchAll(new RegExp(`server\\.(get|post|use|append|prepend|replace)\\(\\s*['"]${escaped}['"]`, 'g'))) {
    info.defs.push({ verb: m[1], line: lineOf(src, m.index) });
  }
  for (const m of src.matchAll(new RegExp(`(?:module\\.)?exports\\.${escaped}\\s*=`, 'g'))) {
    info.defs.push({ verb: 'export', line: lineOf(src, m.index) });
  }
  info.dynamic = /server\.(get|post|use|append|prepend|replace)\(\s*[A-Za-z_$][\w$.]*\s*,/.test(src);
  return info;
}

function resolveRoute(cartridgePath, byName, controller, action) {
  const rel = `controllers/${controller}.js`;
  const chain = [];
  const missingLeft = [];
  let winnerIndex = -1;
  let expecting = true;
  cartridgePath.forEach((name, i) => {
    const c = byName.get(name);
    if (!c) {
      if (winnerIndex < 0) missingLeft.push(name);
      return;
    }
    const file = c.files.get(rel);
    if (!file || !expecting) return;
    if (winnerIndex < 0) winnerIndex = i;
    const info = parseController(file, action);
    chain.push({ cartridge: name, file: toPosix(path.relative(c.root, file)), ...info });
    expecting = info.extendsBase;
  });
  const answer = { controller, action, chain, missingLeft, verdict: '', notes: [] };
  if (!chain.length) {
    const pipeline = cartridgePath.map((n) => byName.get(n)).find((c) => c && c.files.has(`pipelines/${controller}.xml`));
    if (pipeline) {
      answer.verdict = 'pipeline';
      answer.pipeline = { cartridge: pipeline.name, file: toPosix(path.relative(pipeline.root, pipeline.files.get(`pipelines/${controller}.xml`))) };
      answer.notes.push('No controller with this name is on the path, so the pipeline is used. Start node names are not verified by this tool.');
    } else {
      answer.verdict = 'not found';
      answer.notes.push(`No controllers/${controller}.js and no pipelines/${controller}.xml in the scanned cartridges on this path.`);
    }
  } else {
    const defined = chain.some((l) => l.defs.length);
    const base = chain.find((l) => l.defs.some((d) => ['get', 'post', 'use', 'replace', 'export'].includes(d.verb)));
    if (!defined && chain.some((l) => l.dynamic)) {
      answer.verdict = 'not determined';
      answer.notes.push('The selected file registers routes with computed names. Read the file to confirm.');
    } else if (!defined || !base) {
      answer.verdict = 'error at runtime';
      answer.notes.push(`${chain[0].cartridge} provides controllers/${controller}.js and the platform selects that file, but no file in its chain defines "${action}". The platform does not fall through to another cartridge.`);
    } else {
      answer.verdict = chain.length > 1 ? 'chain' : 'single file';
    }
    if (chain.length && !chain[chain.length - 1].extendsBase) {
      const shadowed = cartridgePath.slice(winnerIndex + 1).filter((n) => byName.get(n)?.files.has(rel) && !chain.some((l) => l.cartridge === n));
      if (shadowed.length) answer.shadowed = shadowed;
    }
  }
  if (missingLeft.length && answer.verdict !== 'not found') {
    answer.notes.push(`Cartridges on the path but not in the scanned code, left of the result: ${missingLeft.join(', ')}. If one of them has controllers/${controller}.js, it wins instead.`);
  }
  const signature = JSON.stringify([answer.verdict, chain.map((l) => [l.cartridge, l.defs.map((d) => d.verb)]), answer.pipeline?.cartridge, missingLeft]);
  return { answer, signature };
}

// ---------- files and templates ----------

function resolveFile(cartridgePath, byName, rel) {
  const holders = [];
  const missingLeft = [];
  for (const name of cartridgePath) {
    const c = byName.get(name);
    if (!c) {
      if (!holders.length) missingLeft.push(name);
      continue;
    }
    if (c.files.has(rel)) holders.push({ cartridge: name, file: toPosix(path.relative(c.root, c.files.get(rel))), abs: c.files.get(rel) });
  }
  const answer = { file: rel, winner: holders[0] || null, lower: holders.slice(1).map((h) => h.cartridge), missingLeft, notes: [] };
  if (holders.length > 1 && /\.(js|ds)$/.test(rel)) {
    answer.winnerUsesSuperModule = /module\.superModule/.test(readText(holders[0].abs));
    answer.notes.push(answer.winnerUsesSuperModule
      ? 'The winning copy uses module.superModule, so the next copy to the right also runs as its base.'
      : 'The winning copy does not use module.superModule, so lower copies are fully shadowed.');
  }
  if (missingLeft.length && holders.length) answer.notes.push(`Not in the scanned code, left of the winner: ${missingLeft.join(', ')}. A copy there would win instead.`);
  if (answer.winner) delete answer.winner.abs;
  return { answer, signature: JSON.stringify([holders.map((h) => h.cartridge), missingLeft]) };
}

function templateRels(state, name) {
  const clean = name.replace(/\.isml$/, '');
  const rels = new Set();
  for (const c of state.cartridges) {
    for (const rel of c.files.keys()) {
      const m = rel.match(/^templates\/([^/]+)\/(.+)\.isml$/);
      if (m && m[2] === clean) rels.add(rel);
    }
  }
  return [...rels].sort((a, b) => (a.startsWith('templates/default/') ? -1 : 0) - (b.startsWith('templates/default/') ? -1 : 0) || a.localeCompare(b));
}

// ---------- hooks ----------

function collectHooks(state) {
  const registrations = [];
  for (const c of state.cartridges) {
    const pkg = readJson(path.join(c.dir, 'package.json'));
    if (!pkg || typeof pkg.hooks !== 'string') continue;
    const hooksFile = path.resolve(c.dir, pkg.hooks);
    const data = readJson(hooksFile);
    if (!data || !Array.isArray(data.hooks)) continue;
    for (const h of data.hooks) {
      if (!h || typeof h.name !== 'string') continue;
      const script = typeof h.script === 'string' ? h.script : '';
      const base = path.resolve(path.dirname(hooksFile), script);
      const found = [base, `${base}.js`, `${base}.ds`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      registrations.push({
        point: h.name,
        cartridge: c.name,
        registeredIn: toPosix(path.relative(c.root, hooksFile)),
        script,
        scriptFile: found ? toPosix(path.relative(c.root, found)) : null,
        kind: h.name.startsWith('dw.') ? 'system' : 'custom',
      });
    }
  }
  return registrations;
}

// ---------- impact ----------

function locate(state, fileArg) {
  const abs = path.resolve(fileArg);
  const owner = state.cartridges.find((c) => abs === c.dir || abs.startsWith(c.dir + path.sep));
  if (!owner) return null;
  const inner = path.join(owner.dir, 'cartridge');
  const rel = abs.startsWith(inner + path.sep) ? toPosix(path.relative(inner, abs)) : null;
  return { owner, rel, abs, exists: fs.existsSync(abs) };
}

// Accepts a cartridge-relative path (scripts/x.js or cartridge/scripts/x.js), a repo-relative path
// (cartridges/app_x/cartridge/scripts/x.js) or an absolute path, and returns the path inside cartridge/.
function fileRel(state, arg) {
  const hit = locate(state, arg);
  if (hit && hit.rel) return hit.rel;
  const posix = toPosix(arg);
  const m = posix.match(/(?:^|\/)cartridge\/(.+)$/);
  return m ? m[1] : posix;
}

function findDependents(state, target) {
  const { owner, rel } = target;
  const found = [];
  const add = (c, file, kind, line) => found.push({ cartridge: c.name, file: toPosix(path.relative(c.root, file)), kind, line });
  const noExt = rel.replace(/\.(js|ds|json)$/, '');
  const template = rel.match(/^templates\/[^/]+\/(.+)\.isml$/);
  const controller = rel.match(/^controllers\/([^/]+)\.js$/);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const requireRx = new RegExp(`['"](?:\\*|~|${esc(owner.name)})/cartridge/${esc(noExt)}(?:\\.js|\\.ds)?['"]`, 'g');
  const templateRx = template ? new RegExp(`['"]${esc(template[1])}(?:\\.isml)?['"]`, 'g') : null;
  const routeRx = controller ? new RegExp(`['"]${esc(controller[1])}-[A-Za-z0-9_]+['"]`, 'g') : null;
  for (const c of state.cartridges) {
    for (const [r, file] of c.files) {
      if (file === target.abs || !/\.(js|ds|isml|json|xml)$/.test(r)) continue;
      if (r.startsWith('static/') || r.startsWith('client/')) {
        if (!routeRx) continue;
      }
      const src = readText(file);
      if (!src) continue;
      if (/\.(js|ds)$/.test(r)) {
        for (const m of src.matchAll(requireRx)) {
          if (m[0].includes('~/') && c !== owner) continue;
          add(c, file, 'requires it', lineOf(src, m.index));
        }
        if (c === owner) {
          for (const m of src.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
            const resolved = toPosix(path.normalize(path.join(path.dirname(r), m[1]))).replace(/\.(js|ds)$/, '');
            if (resolved === noExt) add(c, file, 'requires it (relative)', lineOf(src, m.index));
          }
        }
      }
      if (templateRx && /\.(js|ds|isml)$/.test(r)) {
        for (const m of src.matchAll(templateRx)) add(c, file, 'renders or includes it', lineOf(src, m.index));
      }
      if (routeRx && /\.(js|ds|isml)$/.test(r)) {
        const hits = [...src.matchAll(routeRx)];
        if (hits.length) add(c, file, `references its routes (${uniq(hits.map((h) => h[0].slice(1, -1))).slice(0, 4).join(', ')})`, lineOf(src, hits[0].index));
      }
    }
    const steps = readText(path.join(c.dir, 'steptypes.json'));
    if (steps && steps.includes(`${owner.name}/cartridge/${noExt}`)) add(c, path.join(c.dir, 'steptypes.json'), 'job step module', 0);
  }
  for (const h of collectHooks(state)) {
    const hookCartridge = state.cartridges.find((c) => c.name === h.cartridge);
    if (h.scriptFile && hookCartridge && path.resolve(hookCartridge.root, h.scriptFile) === target.abs) {
      found.push({ cartridge: h.cartridge, file: h.registeredIn, kind: `hook implementation for ${h.point}`, line: 0 });
    }
  }
  return found;
}

function buildImpact(state, sites, byName, target) {
  const { owner, rel } = target;
  const including = sites.sites.filter((s) => s.cartridgePath.includes(owner.name));
  const perSite = including.map((s) => {
    if (!rel) return { site: s.id, signature: 'cartridge-level', answer: { status: 'cartridge on path' } };
    const { answer } = resolveFile(s.cartridgePath, byName, rel);
    const winner = answer.winner ? answer.winner.cartridge : null;
    let status = 'active';
    let detail = '';
    if (winner !== owner.name) {
      const left = s.cartridgePath.slice(0, s.cartridgePath.indexOf(owner.name)).filter((n) => byName.get(n)?.files.has(rel));
      const top = byName.get(left[0]);
      const viaSuper = top && /module\.superModule/.test(readText(top.files.get(rel)));
      status = viaSuper ? 'runs as base' : 'shadowed';
      detail = viaSuper ? `${left.join(', ')} extends it through module.superModule` : `${left[0]} provides the same file and does not use module.superModule`;
    }
    return { site: s.id, signature: `${status}|${detail}`, answer: { status, detail } };
  });
  return {
    cartridge: owner.name,
    repository: owner.repoName,
    file: rel ? `cartridge/${rel}` : toPosix(path.relative(owner.dir, target.abs)),
    sitesConfigured: sites.sites.length,
    sitesIncluding: including.map((s) => s.id),
    groups: groupBySignature(perSite),
    dependents: rel ? findDependents(state, target) : [],
  };
}

// ---------- metadata ----------

function attributesOf(tag) {
  const attrs = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attrs[m[1]] = m[2];
  return attrs;
}

function listXmlFiles(roots) {
  const files = [];
  const walk = (dir) => {
    if (files.length >= MAX_FILES) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(full);
      } else if (e.isFile() && e.name.endsWith('.xml')) files.push(full);
    }
  };
  roots.forEach(walk);
  return files;
}

/**
 * Finds definitions of an attribute, system object extension or custom object type in
 * metadata XML. "Product.c_gift" limits the search to that object type.
 */
function findMetadata(roots, query) {
  const [typeFilter, idPart] = query.includes('.') ? [query.slice(0, query.indexOf('.')), query.slice(query.indexOf('.') + 1)] : [null, query];
  const result = { query, definitions: [], closeMatches: [], filesRead: 0 };
  const tagRx = /<(type-extension|custom-type|attribute-definition)\b([^>]*)>/g;
  for (const file of listXmlFiles(roots)) {
    const text = readText(file);
    if (!text.includes('impex/metadata')) continue;
    result.filesRead++;
    let currentType = null;
    let currentKind = null;
    for (const m of text.matchAll(tagRx)) {
      const attrs = attributesOf(m[2]);
      const line = lineOf(text, m.index);
      const where = toPosix(path.relative(roots.find((r) => file.startsWith(r + path.sep)) || process.cwd(), file));
      if (m[1] === 'attribute-definition') {
        const id = attrs['attribute-id'];
        if (!id || (typeFilter && currentType !== typeFilter)) continue;
        const hit = { kind: 'attribute', id, objectType: currentType, objectKind: currentKind, file: where, line };
        if (id === idPart) result.definitions.push(hit);
        else if (id.toLowerCase() === idPart.toLowerCase()) result.closeMatches.push(hit);
      } else {
        currentType = attrs['type-id'] || null;
        currentKind = m[1] === 'type-extension' ? 'system object extension' : 'custom object type';
        if (typeFilter || !currentType) continue;
        const hit = { kind: 'object type', id: currentType, objectType: currentType, objectKind: currentKind, file: where, line };
        if (currentType === idPart) result.definitions.push(hit);
        else if (currentType.toLowerCase() === idPart.toLowerCase()) result.closeMatches.push(hit);
      }
    }
  }
  return result;
}

// ---------- overview ----------

function architectureOf(state, repo) {
  const tags = new Map();
  const add = (type, kind, strong) => {
    if (!tags.has(type)) tags.set(type, { kinds: new Set(), strong: 0 });
    const t = tags.get(type);
    if (!t.kinds.has(kind)) {
      t.kinds.add(kind);
      if (strong) t.strong++;
    }
  };
  const cartridges = state.cartridges.filter((c) => c.repo === repo);
  for (const c of cartridges) {
    if (c.name === 'app_storefront_base') add('sfra', 'cartridge app_storefront_base', true);
    if (/^app_storefront_(controllers|core)$/.test(c.name)) add('sgjc', `cartridge ${c.name}`, true);
    let controllers = 0;
    let other = 0;
    for (const [rel, file] of c.files) {
      if (/^controllers\/[^/]+\.js$/.test(rel)) {
        controllers++;
        if (controllers > 40) continue;
        const src = readText(file);
        if (/require\(\s*['"]server['"]\s*\)/.test(src)) add('sfra', 'controllers use the server module', true);
        else if (/guard\.\w+\(/.test(src)) add('sgjc', 'controllers use guard', true);
        else if (/\.public\s*=\s*true/.test(src)) add('custom-controllers', 'controllers export .public = true', true);
        if (/server\.extend\(/.test(src)) add('sfra', 'controllers extend a lower cartridge', false);
        if (/app\.get(Model|View|Form|Controller)\(/.test(src)) add('sgjc', 'controllers use the app facade', false);
      } else if (/^pipelines\/[^/]+\.xml$/.test(rel)) add('pipelines', 'pipeline XML', true);
      else if (/^rest-apis\/[^/]+\/schema\.ya?ml$/.test(rel)) add('scapi-custom-api', 'rest-apis schema', true);
      else if (/^scripts\//.test(rel)) other++;
    }
    if (fs.existsSync(path.join(c.dir, 'bm_extensions.xml')) || c.files.has('bm_extensions.xml')) add('bm-extension', 'bm_extensions.xml', true);
    if (!controllers && !c.files.size) continue;
    if (!controllers && other && ![...c.files.keys()].some((r) => r.startsWith('pipelines/'))) add('integration', 'cartridge without controllers or pipelines', false);
  }
  if (state.commerceApps.some((a) => repo === a.repo || repo.startsWith(a.repo + path.sep))) add('commerce-app', 'commerce-app.json', true);
  if (collectHooksFor(state, cartridges).some((h) => h.point.startsWith('dw.ocapi.'))) add('api-hooks', 'hooks.json registers dw.ocapi.* extension points', true);
  for (const p of state.packages.filter((x) => x.repo === repo)) {
    const pkg = readJson(p.file);
    if (!pkg) continue;
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });
    if (names.some((n) => n.startsWith('@salesforce/storefront-next-'))) add('storefront-next', 'package @salesforce/storefront-next-*', true);
    if (names.some((n) => n.startsWith('@salesforce/pwa-kit-'))) add('pwa-kit', 'package @salesforce/pwa-kit-*', true);
    if (names.some((n) => n.includes('commerce-sdk'))) add('scapi-client', 'package commerce-sdk*', false);
    if (names.includes('sgmf-scripts')) add('sfra', 'package sgmf-scripts', false);
  }
  return [...tags.entries()].map(([type, t]) => ({
    type,
    confidence: t.strong >= 2 || (t.strong === 1 && t.kinds.size >= 2) ? 'high' : t.strong === 1 ? 'medium' : 'low',
    evidence: [...t.kinds],
  })).sort((a, b) => 'hml'.indexOf(a.confidence[0]) - 'hml'.indexOf(b.confidence[0]) || a.type.localeCompare(b.type));
}

function collectHooksFor(state, cartridges) {
  const names = new Set(cartridges.map((c) => c.name));
  return collectHooks(state).filter((h) => names.has(h.cartridge));
}

function buildOverview(state, sites, index) {
  const repos = uniq([...state.cartridges.map((c) => c.repo), ...state.packages.map((p) => p.repo)]).sort();
  const repositories = repos.map((repo) => ({
    name: path.basename(repo),
    path: toPosix(path.relative(process.cwd(), repo)) || '.',
    git: fs.existsSync(path.join(repo, '.git')),
    cartridges: state.cartridges.filter((c) => c.repo === repo).map((c) => c.name),
    architecture: architectureOf(state, repo),
  })).filter((r) => r.cartridges.length || r.architecture.length);
  const onPaths = new Set(sites.sites.flatMap((s) => s.cartridgePath));
  const local = new Set(index.byName.keys());
  const gaps = [];
  if (!sites.sites.length) gaps.push('Site cartridge paths are not configured. Precedence between cartridges is unknown. Do not assume an order.');
  if (!sites.bmPath) gaps.push('The Business Manager cartridge path is not configured.');
  if (repositories.some((r) => !r.architecture.length)) gaps.push('At least one repository has no recognizable architecture. Inspect it before choosing an implementation style.');
  if (state.truncated) gaps.push(`The scan stopped after ${MAX_FILES} files. Narrow --root for complete results.`);
  return {
    repositories,
    cartridgeCount: state.cartridges.length,
    duplicateCartridgeNames: index.duplicates,
    sites: { source: sites.source, count: sites.sites.length, ids: sites.sites.map((s) => s.id), businessManagerPath: sites.bmPath ? 'configured' : 'not configured' },
    onPathNotLocal: sites.sites.length ? [...onPaths].filter((n) => !local.has(n)).sort() : [],
    localOnNoPath: sites.sites.length ? [...local].filter((n) => !onPaths.has(n) && !(sites.bmPath || []).includes(n)).sort() : [],
    gaps,
    notes: sites.notes,
  };
}

// ---------- team context ----------

const CONTEXT_FORMAT = 'cartridge-compass-context';
const CONTEXT_VERSION = 1;
const CONTEXT_SETTINGS = 'compass.context.local.json';
const CONTEXT_DEFAULTS = { projectFile: 'PROJECT-CONTEXT.md', logFile: 'ENGINEERING-LOG.md', limits: { projectLines: 150, logEntries: 60, entryLines: 14 } };
const CONTEXT_DIR_NAMES = new Set(['ai-context', 'ai_context', 'aicontext', 'ai-docs', 'team-context', 'project-context', 'engineering-context', 'eng-context', '.ai']);
const CONTEXT_GENERIC_NAMES = new Set(['context']);
const DECISION_DIR_NAMES = new Set(['adr', 'adrs', 'decisions', 'architecture-decisions']);
const CONTEXT_TOPICS = {
  'sprint notes': /sprint/i,
  'tickets': /\b(jira|ticket|[A-Z]{2,8}-\d{2,})\b/,
  'decision records': /\b(adr|decision)/i,
  'architecture': /architecture/i,
  'features': /feature/i,
  'upgrades': /upgrade|migration/i,
  'releases': /release/i,
};
const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/, 'a JSON web token'],
  [/\bBearer\s+[\w.~+/-]{20,}=*/, 'a bearer token'],
  [/[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i, 'a URL with credentials'],
  [/\b(?:password|passwd|pwd|secret|client[_-]?secret|api[_-]?key|access[_-]?token|auth[_-]?token|token)\b\s*[:=]\s*["']?(?=[^\s"',;]*\d)[^\s"',;]{8,}/i, 'a credential assignment'],
  [/\b[A-Fa-f0-9]{64,}\b/, 'a long hex string such as a key or hash secret'],
];
const PERSONAL_PATTERNS = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/, 'an email address'],
  [/\b\d{13,19}\b/, 'a long number, such as a card or account number'],
];
const FIELD_KEYS = ['developer', 'status', 'scope', 'why', 'what', 'impact', 'keep', 'related', 'supersedes', 'follow-up'];
const STOPWORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'not', 'but', 'when', 'into', 'its', 'all', 'any']);

function gitRootOf(dir) {
  let cur = path.resolve(dir);
  for (let i = 0; i < 40; i++) {
    if (fs.existsSync(path.join(cur, '.git'))) return cur;
    const up = path.dirname(cur);
    if (up === cur) break;
    cur = up;
  }
  return null;
}

function isDirectory(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function loadContextSettings(roots) {
  for (const root of roots) {
    const file = path.join(root, CONTEXT_SETTINGS);
    if (!fs.existsSync(file)) continue;
    const data = readJson(file);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { file, valid: false, enabled: false, path: null, developer: null, notes: [`${CONTEXT_SETTINGS} is not valid JSON. Team context stays off until it is fixed.`] };
    }
    const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    return { file, valid: true, enabled: data.enabled === true, path: text(data.path), developer: text(data.developer), notes: [] };
  }
  return null;
}

function loadContextConfig(dir) {
  const result = { present: false, valid: false, version: null, support: 'none', problems: [], projectFile: CONTEXT_DEFAULTS.projectFile, logFile: CONTEXT_DEFAULTS.logFile, limits: { ...CONTEXT_DEFAULTS.limits } };
  const file = path.join(dir, '.context-config.json');
  if (!fs.existsSync(file)) return result;
  result.present = true;
  const data = readJson(file);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    result.problems.push('.context-config.json is not valid JSON.');
    return result;
  }
  if (data.format !== CONTEXT_FORMAT) {
    result.problems.push(`.context-config.json is not a ${CONTEXT_FORMAT} file.`);
    return result;
  }
  result.valid = true;
  result.version = data.version;
  if (!Number.isInteger(data.version)) result.support = 'unknown';
  else if (data.version > CONTEXT_VERSION) result.support = 'newer';
  else if (data.version < CONTEXT_VERSION) result.support = 'older';
  else result.support = 'ok';
  const fileName = (value, fallback) => (typeof value === 'string' && /^[A-Za-z0-9][\w.-]*$/.test(value) ? value : fallback);
  result.projectFile = fileName(data.projectFile, result.projectFile);
  result.logFile = fileName(data.logFile, result.logFile);
  for (const key of Object.keys(result.limits)) {
    const n = data.limits && data.limits[key];
    if (Number.isInteger(n) && n > 0) result.limits[key] = n;
  }
  return result;
}

function listFilesLimited(dir, cap) {
  const out = [];
  const walk = (d) => {
    if (out.length >= cap) return;
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= cap) return;
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(full);
      } else if (e.isFile()) out.push(full);
    }
  };
  walk(dir);
  return out;
}

function findContextCandidates(roots) {
  const found = [];
  let visited = 0;
  const walk = (dir, depth) => {
    if (depth > 6 || visited++ > 20000) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (!e.isDirectory() || SKIP_DIRS.has(e.name)) continue;
      const full = path.join(dir, e.name);
      const lower = e.name.toLowerCase();
      const named = CONTEXT_DIR_NAMES.has(lower) || DECISION_DIR_NAMES.has(lower);
      const generic = CONTEXT_GENERIC_NAMES.has(lower) && listFilesLimited(full, 200).some((f) => f.endsWith('.md'));
      if (named || generic || loadContextConfig(full).valid) found.push(full);
      else walk(full, depth + 1);
    }
  };
  roots.forEach((r) => walk(r, 0));
  const result = uniq(found);
  result.truncated = visited > 20000;
  return result;
}

function describeCandidate(dir, roots) {
  const root = roots.find((r) => dir.startsWith(r + path.sep)) || roots[0];
  const files = listFilesLimited(dir, 400);
  const markdown = files.filter((f) => f.endsWith('.md'));
  const topics = {};
  for (const f of markdown.slice(0, 40)) {
    const text = readText(f);
    for (const [topic, rx] of Object.entries(CONTEXT_TOPICS)) if (rx.test(text)) topics[topic] = (topics[topic] || 0) + 1;
  }
  const titles = markdown.slice(0, 5).map((f) => {
    const m = readText(f).match(/^#\s+(.+)$/m);
    return `${toPosix(path.relative(dir, f))}: ${m ? m[1].trim().slice(0, 70) : '(no title)'}`;
  });
  const config = loadContextConfig(dir);
  const lower = path.basename(dir).toLowerCase();
  const gitRoot = gitRootOf(dir);
  return {
    path: toPosix(path.relative(root, dir)) || '.',
    absolute: toPosix(dir),
    kind: config.valid ? 'compass' : DECISION_DIR_NAMES.has(lower) ? 'decisions' : 'named',
    repository: gitRoot ? path.basename(gitRoot) : null,
    files: files.length,
    markdownFiles: markdown.length,
    sample: files.slice(0, 8).map((f) => toPosix(path.relative(dir, f))),
    titles,
    topics: Object.keys(topics),
    collisions: ['README.md', CONTEXT_DEFAULTS.projectFile, CONTEXT_DEFAULTS.logFile, '.context-config.json'].filter((n) => fs.existsSync(path.join(dir, n))),
    format: config.valid ? { version: config.version, support: config.support } : null,
  };
}

function resolveContext(opts, roots) {
  const settings = loadContextSettings(roots);
  if (opts.context) {
    const dir = path.resolve(opts.context);
    if (!isDirectory(dir)) fail(`--context is not a folder: ${dir}`);
    return { dir, source: '--context', settings };
  }
  if (!settings) return { dir: null, settings: null, reason: 'not enabled' };
  if (!settings.enabled) return { dir: null, settings, reason: settings.valid ? 'not enabled' : 'settings file is invalid' };
  if (settings.path) return { dir: path.resolve(path.dirname(settings.file), settings.path), source: CONTEXT_SETTINGS, settings };
  const compass = findContextCandidates(roots).filter((d) => loadContextConfig(d).valid);
  if (compass.length === 1) return { dir: compass[0], source: 'the only Cartridge Compass context folder found', settings };
  return { dir: null, settings, reason: compass.length ? 'several context folders found, set "path"' : 'no context folder found, set "path"', candidates: compass.map(toPosix) };
}

function splitLog(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const entries = [];
  const archived = [];
  const problems = [];
  let current = null;
  let inArchive = false;
  lines.forEach((line, i) => {
    const n = i + 1;
    if (/^(<<<<<<< |=======$|>>>>>>> )/.test(line)) problems.push({ level: 'error', line: n, message: 'Merge conflict marker. Resolve the conflict with the developer. Keep both contributions where their meaning allows.' });
    if (/^## /.test(line)) {
      inArchive = /archiv/i.test(line);
      current = null;
      return;
    }
    if (/^### /.test(line)) {
      const m = line.match(/^### (\d{4}-\d{2}-\d{2}) \| ([^|]+?) \| (.+?)\s*$/);
      if (!m) {
        problems.push({ level: 'error', line: n, message: `Entry heading must be "### YYYY-MM-DD | TICKET or no-ticket | Title". Found: ${line.slice(0, 80)}` });
        current = null;
        return;
      }
      current = { heading: line.slice(4).trim(), date: m[1], ticket: m[2].trim(), title: m[3].trim(), line: n, fields: {}, rows: [line] };
      entries.push(current);
      return;
    }
    if (inArchive) {
      const b = line.match(/^\s*[-*]\s+(.+)$/);
      if (b) archived.push({ text: b[1].trim(), line: n });
      return;
    }
    if (!current) return;
    current.rows.push(line);
    const f = line.match(/^- ([A-Za-z-]+):\s*(.*)$/);
    if (f && FIELD_KEYS.includes(f[1].toLowerCase())) {
      current.lastKey = f[1].toLowerCase();
      current.fields[current.lastKey] = f[2].trim();
    } else if (/^\s{2,}\S/.test(line) && current.lastKey) {
      current.fields[current.lastKey] += ` ${line.trim()}`;
    }
  });
  for (const e of entries) {
    while (e.rows.length && !e.rows[e.rows.length - 1].trim()) e.rows.pop();
    e.text = e.rows.join('\n');
    e.lineCount = e.rows.filter((r) => r.trim()).length;
    e.key = `${e.date}|${e.ticket}|${e.title}`.toLowerCase();
  }
  for (const e of entries) {
    const ref = (e.fields.supersedes || '').toLowerCase();
    if (!ref) continue;
    for (const other of entries) {
      if (other !== e && ((other.ticket && ref.includes(other.ticket.toLowerCase()) && !/^no-ticket$/i.test(other.ticket)) || ref.includes(other.title.toLowerCase()))) other.supersededBy = e.ticket && !/^no-ticket$/i.test(e.ticket) ? e.ticket : e.title;
    }
  }
  return { entries, archived, problems };
}

const hasTicket = (e) => e.ticket && !/^(no-ticket|-|none|n\/a)$/i.test(e.ticket);

function wordSet(text) {
  return new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w)));
}

function similarity(a, b) {
  const [x, y] = [wordSet(a), wordSet(b)];
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}

function scanText(text, rel) {
  const issues = [];
  text.split('\n').forEach((line, i) => {
    for (const [rx, label] of SECRET_PATTERNS) if (rx.test(line)) issues.push({ level: 'error', file: rel, line: i + 1, message: `Looks like ${label}. Remove it. Shared context is committed to Git.` });
    for (const [rx, label] of PERSONAL_PATTERNS) if (rx.test(line)) issues.push({ level: 'warn', file: rel, line: i + 1, message: `Contains ${label}. Personal data does not belong in shared context unless the developer confirms.` });
  });
  return issues;
}

function checkEntry(entry, { mode, limits, today }) {
  const issues = [];
  const add = (level, message) => issues.push({ level, message });
  const f = entry.fields;
  for (const key of ['developer', 'status', 'why', 'what']) if (!f[key]) add('error', `Missing "- ${key[0].toUpperCase()}${key.slice(1)}:" line.`);
  if (!f.impact && !f.scope) add('warn', 'Add "Impact" or "Scope" so other developers can find this by component or repository.');
  const dev = f.developer || '';
  if (/^(\[.*\]|<.*>|unknown|n\/a|tbd|none|-)$/i.test(dev)) add('error', 'Developer is a placeholder. Ask the developer for their name. Never invent one.');
  else if (/\b(claude|chatgpt|gpt|copilot|codex|gemini|cursor|assistant)\b/i.test(dev)) add('error', 'Developer must be the person who did the work, not an AI tool.');
  if (Number.isNaN(Date.parse(entry.date))) add('error', `Invalid date ${entry.date}.`);
  else if (Date.parse(entry.date) > Date.parse(today) + 86400000) add('warn', `Date ${entry.date} is in the future.`);
  if (mode === 'new' && !/^completed$/i.test(f.status || '')) add('error', 'Only completed work is recorded. Status must be "Completed".');
  if (mode === 'file' && f.status && !/^(completed|reverted|superseded( by .+)?)$/i.test(f.status)) add('warn', `Unusual status "${f.status}". Use Completed, Superseded by <ref> or Reverted.`);
  if (entry.lineCount > limits.entryLines * 2) add('error', `Entry has ${entry.lineCount} lines. Keep it near ${limits.entryLines}.`);
  else if (entry.lineCount > limits.entryLines) add('warn', `Entry has ${entry.lineCount} lines. Keep it near ${limits.entryLines}.`);
  if (/^\s*```/m.test(entry.text)) add('warn', 'Entry contains a code block. Store the reasoning, not the code.');
  return issues;
}

function contextState(dir) {
  const config = loadContextConfig(dir);
  const read = (name) => {
    const file = path.join(dir, name);
    return fs.existsSync(file) ? { file, name, text: readText(file) } : null;
  };
  const project = read(config.projectFile);
  const log = read(config.logFile);
  const parsed = log ? splitLog(log.text) : { entries: [], archived: [], problems: [] };
  return { dir, config, project, log, parsed, gitRoot: gitRootOf(dir) };
}

function contextWarnings(st, settings) {
  const out = [];
  const add = (level, message) => out.push({ level, message });
  const { config } = st;
  if (!config.present) add('warn', 'No .context-config.json. This is not a Cartridge Compass context folder yet.');
  for (const p of config.problems) add('error', p);
  if (config.support === 'newer') add('error', `The folder uses format version ${config.version}, newer than this tool supports (${CONTEXT_VERSION}). Read it, but do not write to it. Update Cartridge Compass first.`);
  if (config.support === 'older') add('warn', `The folder uses format version ${config.version}. This tool writes version ${CONTEXT_VERSION}. Migrating needs the developer's approval and must not rewrite history.`);
  if (config.support === 'unknown') add('warn', 'The format version in .context-config.json is missing or not a whole number.');
  if (!st.project) add('warn', `${config.projectFile} not found.`);
  if (!st.log) add('warn', `${config.logFile} not found.`);
  for (const f of [st.project, st.log].filter(Boolean)) {
    if (/^(<<<<<<< |>>>>>>> )/m.test(f.text)) add('error', `${f.name} has merge conflict markers. Resolve with the developer. Do not choose a side silently.`);
  }
  if (st.project && st.project.text.split('\n').length > config.limits.projectLines) add('warn', `${config.projectFile} is over ${config.limits.projectLines} lines. Propose trimming it, with the developer's approval.`);
  if (st.parsed.entries.length > config.limits.logEntries) add('warn', `${config.logFile} has more than ${config.limits.logEntries} entries. Propose consolidating the oldest into an archive summary, with the developer's approval.`);
  if (!st.gitRoot) add('warn', 'The folder is not inside a Git repository, so it will not be shared through Git. Do not run git init. Choose a folder inside a repository, or ask the developer.');
  else {
    const attrs = [path.join(st.dir, '.gitattributes'), path.join(st.gitRoot, '.gitattributes')].map((f) => readText(f)).join('\n');
    if (!new RegExp(`${config.logFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+merge=union`).test(attrs)) add('warn', `${config.logFile} is not set to merge=union in .gitattributes. Two developers appending at the same time would hit a merge conflict.`);
  }
  if (settings && settings.valid) {
    const dirOfSettings = path.dirname(settings.file);
    const root = gitRootOf(dirOfSettings);
    if (root && !readText(path.join(root, '.gitignore')).includes(CONTEXT_SETTINGS)) add('warn', `${CONTEXT_SETTINGS} holds the developer's name and may be committed. Suggest adding it to ${toPosix(path.relative(dirOfSettings, path.join(root, '.gitignore'))) || '.gitignore'}. Ask before editing .gitignore.`);
    if (!settings.developer) add('warn', 'No developer name configured. Ask the developer before writing an entry. Never invent a name.');
  }
  return out;
}

function printIssues(issues) {
  return issues.map((i) => `${i.level === 'error' ? 'ERROR' : i.level === 'info' ? 'NOTE ' : 'WARN '} ${i.file ? `${i.file}${i.line ? `:${i.line}` : ''}  ` : i.line ? `line ${i.line}  ` : ''}${i.message}`);
}

function ageNote(date, today) {
  const days = Math.floor((Date.parse(today) - Date.parse(date)) / 86400000);
  return days > 365 ? ` (${Math.floor(days / 30)} months old, verify against the code)` : '';
}

function contextCommand(opts) {
  const roots = opts.roots.map((r) => path.resolve(r));
  for (const root of roots) if (!isDirectory(root)) fail(`root is not a folder: ${root}`);
  const sub = opts.positional.shift();
  const today = new Date().toISOString().slice(0, 10);
  const emit = (data, lines) => console.log(opts.json ? JSON.stringify(data, null, 2) : lines.join('\n'));
  const notEnabled = (ctx) => {
    const msg = `Team context is not enabled${ctx.reason === 'not enabled' ? '' : ` (${ctx.reason})`}. Nothing to read.`;
    emit({ enabled: false, reason: ctx.reason, candidates: ctx.candidates || [] }, [msg, ...(ctx.candidates || []).map((c) => `- ${c}`), ...(ctx.settings ? ctx.settings.notes : [])]);
  };

  if (sub === 'discover') {
    const candidates = findContextCandidates(roots);
    const found = candidates.map((d) => describeCandidate(d, roots));
    const lines = ['# Context folders found', ''];
    if (!found.length) lines.push('None found. Nothing is created until the developer chooses a location.');
    for (const c of found.slice(0, opts.max)) {
      lines.push(`## ${c.path}  [${c.kind === 'compass' ? 'Cartridge Compass format' : c.kind === 'decisions' ? 'decision records' : 'other format'}]`);
      lines.push(`Repository: ${c.repository || 'none (not inside Git)'}. Files: ${c.files}, markdown: ${c.markdownFiles}.`);
      if (c.titles.length) lines.push(...c.titles.map((t) => `- ${t}`));
      lines.push(`Topics seen: ${c.topics.join(', ') || 'none recognized'}`);
      if (c.collisions.length) lines.push(`Already present here: ${c.collisions.join(', ')}. Never overwrite these.`);
      lines.push(c.kind === 'compass' ? 'Can be used as is once the developer agrees.' : 'Read it as background. Ask the developer before writing anything in or next to it.', '');
    }
    if (found.length > opts.max) lines.push(`${found.length - opts.max} more not shown. Use --max.`, '');
    if (candidates.truncated) lines.push('The search stopped early in a very large workspace. Pass a narrower --root to be sure nothing was missed.');
    lines.push('Judging whether a folder is relevant is for the developer. This list reports facts only.');
    return emit({ candidates: found }, lines);
  }

  const ctx = resolveContext(opts, roots);

  if (sub === 'authors') {
    const repos = opts.repo ? uniq(opts.repo.split(',').map((r) => gitRootOf(path.resolve(r.trim()))).filter(Boolean)) : historyRepos(roots, ctx.dir);
    const paths = opts.paths ? opts.paths.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const since = opts.since || '18.months.ago';
    const configured = ctx.settings ? ctx.settings.developer : null;
    const evidence = historyEvidence(repos, { ticket: opts.ticket, paths, since, max: 500 });
    const seen = uniq(evidence.flatMap((e) => e.authors.map((a) => a.name)));
    const verdict = !evidence.some((e) => e.ok) ? 'no history' : !seen.length ? 'no matching commits' : configured ? (seen.some((a) => sameDeveloper(configured, a)) ? 'matches' : 'differs') : 'no configured name';
    const gitName = localGitName(repos);
    const lines = ['# Commit history evidence', `Configured developer: ${configured || 'not set'}`, `Local Git identity: ${gitName || 'none'}${gitName ? '  (offer it only. Use it as the name only if the developer says yes)' : ''}`, `Searched: since ${since}${opts.ticket ? `, ticket ${opts.ticket}` : ''}${paths.length ? `, paths ${paths.join(', ')}` : ''}`, ''];
    if (!repos.length) lines.push('No Git repository found under the given roots. Ask the developer who did the work.', '');
    for (const e of evidence) {
      lines.push(`## ${e.repository}${e.branch ? `  (branch ${e.branch})` : ''}`);
      if (!e.ok) lines.push('Git history could not be read here.', '');
      else {
        lines.push(`Uncommitted changes: ${e.uncommitted === null ? 'unknown' : `${e.uncommitted} file(s). They are not in history yet`}`, `Matching commits: ${e.matched} of ${e.searched} searched`);
        lines.push(...e.authors.slice(0, opts.max).map((a) => `- ${a.name}: ${a.commits} commit(s), latest ${a.latest}`), '');
      }
    }
    lines.push(`Verdict: ${verdict}${verdict === 'matches' ? ` (the configured name matches a commit author)` : verdict === 'differs' ? ' (the configured name matches none of the commit authors)' : ''}`);
    lines.push('History shows who committed, not necessarily who did the work. Show it to the developer and confirm the name before using it. Never name someone from history alone.');
    return emit({ configured, gitIdentity: gitName, since, ticket: opts.ticket || null, paths, verdict, repositories: evidence }, lines);
  }

  if (sub === 'status') {
    const settings = ctx.settings;
    if (!ctx.dir) return notEnabled(ctx);
    if (!isDirectory(ctx.dir)) {
      return emit({ enabled: true, folder: toPosix(ctx.dir), exists: false }, [`Team context is enabled but the folder does not exist: ${toPosix(ctx.dir)}`, 'Ask the developer. Do not create it without approval.']);
    }
    const st = contextState(ctx.dir);
    const warnings = contextWarnings(st, settings);
    const data = {
      enabled: true,
      source: ctx.source,
      folder: toPosix(ctx.dir),
      repository: st.gitRoot ? path.basename(st.gitRoot) : null,
      developer: settings ? settings.developer : null,
      format: { version: st.config.version, support: st.config.support },
      project: st.project ? { file: st.config.projectFile, lines: st.project.text.split('\n').length, limit: st.config.limits.projectLines } : null,
      log: st.log ? { file: st.config.logFile, entries: st.parsed.entries.length, limit: st.config.limits.logEntries } : null,
      writable: st.config.support !== 'newer',
      issues: warnings,
    };
    const lines = ['# Team context', `Enabled: yes (${ctx.source})`, `Folder: ${toPosix(path.relative(process.cwd(), ctx.dir)) || '.'}${data.repository ? `  (repository ${data.repository})` : ''}`, `Developer: ${data.developer || 'not set'}`];
    lines.push(`Format: ${st.config.valid ? `${CONTEXT_FORMAT} v${st.config.version}, ${st.config.support === 'ok' ? 'supported' : st.config.support}` : 'unknown'}`);
    if (data.project) lines.push(`Project context: ${data.project.file}, ${data.project.lines} lines (limit ${data.project.limit})`);
    if (data.log) lines.push(`Engineering log: ${data.log.file}, ${data.log.entries} entries (limit ${data.log.limit})`);
    if (warnings.length) lines.push('', ...printIssues(warnings));
    return emit(data, lines);
  }

  if (sub === 'list' || sub === 'find') {
    if (!ctx.dir) return notEnabled(ctx);
    if (!isDirectory(ctx.dir)) fail(`context folder not found: ${ctx.dir}`);
    const st = contextState(ctx.dir);
    const { entries, archived } = st.parsed;
    if (sub === 'list') {
      const rows = entries.map((e) => ({ date: e.date, ticket: e.ticket, title: e.title, developer: e.fields.developer || '', status: e.supersededBy ? `superseded by ${e.supersededBy}` : e.fields.status || '', scope: e.fields.scope || e.fields.impact || '' }));
      return emit({ entries: rows, archived: archived.length }, [`# Engineering log index (${rows.length} entries${archived.length ? `, ${archived.length} archived lines` : ''})`, ...rows.slice(-opts.max).map((r) => `- ${r.date} | ${r.ticket} | ${r.title} | ${r.developer} | ${r.status}${r.scope ? ` | ${r.scope}` : ''}`), ...(rows.length > opts.max ? [`(showing the latest ${opts.max}. Use --max.)`] : [])]);
    }
    const terms = uniq(opts.positional.flatMap((t) => t.toLowerCase().split(/\s+/)).filter((t) => t.length >= 2));
    if (!terms.length) fail('find needs search terms, for example: context find payment retry CC-1042');
    const score = (text, heading, scope, ticket) => terms.reduce((s, t) => s + (ticket && ticket.toLowerCase() === t ? 6 : 0) + (heading.includes(t) ? 3 : 0) + (scope.includes(t) ? 2 : 0) + (text.includes(t) ? 1 : 0), 0);
    const hits = entries
      .map((e) => ({ e, score: score(e.text.toLowerCase(), e.heading.toLowerCase(), `${e.fields.scope || ''} ${e.fields.impact || ''}`.toLowerCase(), hasTicket(e) ? e.ticket : '') }))
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score || b.e.date.localeCompare(a.e.date))
      .slice(0, opts.max);
    const archiveHits = archived.filter((a) => terms.some((t) => a.text.toLowerCase().includes(t))).slice(0, opts.max);
    const lines = [`# Team context matching: ${terms.join(', ')}`, ''];
    if (!hits.length && !archiveHits.length) lines.push('No matching entries. That is not proof that nothing relevant exists. Check the project context file too.');
    for (const h of hits) {
      const flags = `${h.e.supersededBy ? `[superseded by ${h.e.supersededBy}] ` : ''}${/^reverted/i.test(h.e.fields.status || '') ? '[reverted] ' : ''}${ageNote(h.e.date, today).trim()}`.trim();
      if (flags) lines.push(flags);
      lines.push(...h.e.rows.filter((r) => r.trim()).slice(0, 24), '');
    }
    for (const a of archiveHits) lines.push(`[archived summary] ${a.text}`, '');
    lines.push('Entries are past decisions, not current facts. Verify against the code before relying on them.');
    return emit({ terms, entries: hits.map((h) => ({ score: h.score, heading: h.e.heading, status: h.e.fields.status || null, supersededBy: h.e.supersededBy || null, text: h.e.text })), archived: archiveHits.map((a) => a.text) }, lines);
  }

  if (sub === 'check') {
    const issues = [];
    let st = null;
    if (ctx.dir) {
      if (!isDirectory(ctx.dir)) fail(`context folder not found: ${ctx.dir}`);
      st = contextState(ctx.dir);
    }
    const limits = st ? st.config.limits : CONTEXT_DEFAULTS.limits;
    if (opts.entry) {
      if (opts.entry === '-' && process.stdin.isTTY) fail('--entry - reads the proposed entry from standard input. Pipe it in, or pass a file.');
      let text;
      try {
        text = fs.readFileSync(opts.entry === '-' ? 0 : path.resolve(opts.entry), 'utf8');
      } catch {
        fail(`could not read the entry: ${opts.entry}`);
      }
      const parsed = splitLog(text.replace(/\r\n/g, '\n'));
      issues.push(...parsed.problems);
      if (parsed.entries.length !== 1) issues.push({ level: 'error', message: `Propose exactly one entry at a time. Found ${parsed.entries.length}.` });
      const entry = parsed.entries[0];
      if (entry) {
        issues.push(...checkEntry(entry, { mode: 'new', limits, today }));
        issues.push(...scanText(entry.text, null));
        issues.push(...developerHistoryIssues(entry, historyRepos(roots, ctx.dir), opts.since || '18.months.ago'));
        if (st) {
          for (const old of st.parsed.entries) {
            if (old.key === entry.key) issues.push({ level: 'error', message: `The same entry already exists (line ${old.line}).` });
            else if (hasTicket(entry) && old.ticket.toLowerCase() === entry.ticket.toLowerCase()) issues.push({ level: 'warn', message: `${entry.ticket} is already recorded (line ${old.line}: ${old.title}). Propose an update, or a new entry that says "Related:" or "Supersedes:", instead of a duplicate. Tell the developer.` });
            else if (similarity(`${entry.title} ${entry.fields.why || ''}`, `${old.title} ${old.fields.why || ''}`) >= 0.6) issues.push({ level: 'warn', message: `Possible duplicate of the entry at line ${old.line}: ${old.title}. Compare before proposing.` });
          }
        }
      }
    } else {
      if (!st) return notEnabled(ctx);
      issues.push(...contextWarnings(st, ctx.settings));
      issues.push(...st.parsed.problems.map((p) => ({ ...p, file: st.config.logFile })));
      const seen = new Map();
      for (const e of st.parsed.entries) {
        issues.push(...checkEntry(e, { mode: 'file', limits, today }).map((i) => ({ ...i, level: i.level === 'error' && /Developer|Missing/.test(i.message) ? 'warn' : i.level, file: st.config.logFile, line: e.line })));
        if (seen.has(e.key)) issues.push({ level: 'error', file: st.config.logFile, line: e.line, message: `Duplicate entry, also at line ${seen.get(e.key)}. Often a merge result. Ask the developer which to keep.` });
        else seen.set(e.key, e.line);
      }
      for (const f of [st.project, st.log].filter(Boolean)) issues.push(...scanText(f.text, f.name));
    }
    const errors = issues.filter((i) => i.level === 'error').length;
    const warnings = issues.filter((i) => i.level === 'warn').length;
    emit({ ok: errors === 0, errors, warnings, issues }, [...printIssues(issues), `context check: ${errors} error(s), ${warnings} warning(s)`]);
    if (errors) process.exitCode = 1;
    return;
  }

  fail(`context needs a subcommand: status, discover, list, find, authors or check. Got "${sub || ''}".`);
}

// ---------- commit history evidence ----------

function runGit(repo, args) {
  try {
    return execFileSync('git', ['-C', repo, '--no-pager', ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10000,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    });
  } catch {
    return null;
  }
}

const normalizeName = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** A display name such as "Gaurav" should match a Git author such as "gauravk-io". Short names must match exactly. */
function sameDeveloper(a, b) {
  const [x, y] = [normalizeName(a), normalizeName(b)];
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x));
}

const splitDevelopers = (value) => value.split(/,|&|\+|\band\b/i).map((n) => n.trim()).filter(Boolean);

function historyRepos(roots, extraDir, limit = 12) {
  const repos = new Set();
  const add = (dir) => {
    const root = gitRootOf(dir);
    if (root) repos.add(root);
  };
  for (const root of roots) {
    add(root);
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      /* unreadable folder, skip */
    }
    for (const e of entries) if (e.isDirectory() && !SKIP_DIRS.has(e.name) && fs.existsSync(path.join(root, e.name, '.git'))) repos.add(path.join(root, e.name));
  }
  if (extraDir) add(extraDir);
  return [...repos].slice(0, limit);
}

/** Who committed, per repository, for a ticket and/or paths. Reads history only. Names only, never email addresses. */
function historyEvidence(repos, { ticket, paths, since, max }) {
  const searchTicket = ticket && /^[A-Za-z0-9._#-]{1,40}$/.test(ticket) ? ticket : null;
  return repos.map((repo) => {
    const result = { repository: path.basename(repo), path: toPosix(repo), branch: null, uncommitted: null, searched: 0, matched: 0, authors: [], ok: false };
    const branch = runGit(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch === null) return result;
    result.ok = true;
    result.branch = branch.trim();
    const status = runGit(repo, ['status', '--porcelain']);
    result.uncommitted = status === null ? null : status.split('\n').filter(Boolean).length;
    const base = ['log', `--max-count=${max}`, `--since=${since}`, '--format=%aN%x1f%aI'];
    result.searched = (runGit(repo, [...base, '--format=%h']) || '').split('\n').filter(Boolean).length;
    const filter = [...(searchTicket ? ['-i', '-F', `--grep=${searchTicket}`] : [])];
    const out = runGit(repo, [...base, ...filter, ...(paths.length ? ['--', ...paths] : [])]);
    const byAuthor = new Map();
    for (const line of (out || '').split('\n').filter(Boolean)) {
      const [name, date] = line.split('\x1f');
      const cur = byAuthor.get(name) || { name, commits: 0, latest: date.slice(0, 10) };
      cur.commits++;
      if (date.slice(0, 10) > cur.latest) cur.latest = date.slice(0, 10);
      byAuthor.set(name, cur);
    }
    result.authors = [...byAuthor.values()].sort((a, b) => b.commits - a.commits);
    result.matched = result.authors.reduce((n, a) => n + a.commits, 0);
    return result;
  });
}

function localGitName(repos) {
  for (const repo of repos) {
    const name = runGit(repo, ['config', '--get', 'user.name']);
    if (name && name.trim()) return name.trim();
  }
  return null;
}

/** Compares the names in an entry with who committed work that mentions its ticket. */
function developerHistoryIssues(entry, repos, since) {
  const note = (message) => ({ level: 'info', message });
  const named = splitDevelopers(entry.fields.developer || '');
  if (!repos.length) return [note('No Git repository was found, so the developer name could not be checked against commit history. Ask the developer to confirm it.')];
  if (!hasTicket(entry)) return [note('The entry has no ticket to search commit history with. Run "context authors --paths <changed files>" and confirm the name with the developer.')];
  const evidence = historyEvidence(repos, { ticket: entry.ticket, paths: [], since, max: 500 }).filter((e) => e.ok);
  if (!evidence.length) return [note('Git history could not be read, so the developer name was not checked against it. Ask the developer to confirm it.')];
  const authors = uniq(evidence.flatMap((e) => e.authors.map((a) => a.name)));
  if (!authors.length) return [note(`No commit mentions ${entry.ticket} yet. This is normal for uncommitted work or when the ticket is not in commit messages. The name rests on the developer's confirmation.`)];
  const unmatched = named.filter((n) => !authors.some((a) => sameDeveloper(n, a)));
  if (unmatched.length) return [{ level: 'warn', message: `Commits that mention ${entry.ticket} are by ${authors.slice(0, 5).join(', ')}, and none matches ${unmatched.join(', ')}. Ask the developer who did the work before naming anyone. Commit authors are evidence, not proof, because someone may have committed for a colleague.` }];
  return [];
}

// ---------- text output ----------

const BLIND_SPOTS = 'Limits: static reading of local code only. Computed route, template or module names, code loaded with importScript, Business Manager configuration and code outside the scanned folders are not seen. Absence here is not proof of absence.';

function siteLabel(group, total) {
  if (total && group.sites.length === total && total > 1) return `all ${total} sites`;
  return group.sites.length > 6 ? `${group.sites.length} sites (${group.sites.slice(0, 6).join(', ')}, ...)` : group.sites.join(', ');
}

function printRoute(groups, total, title, hasSites) {
  const out = [`# ${title}`, ''];
  for (const g of groups) {
    const a = g.answer;
    out.push(hasSites ? `## ${siteLabel(g, total)}` : '## Candidates (precedence unknown)');
    out.push(`Result: ${a.verdict}`);
    a.chain.forEach((l, i) => {
      const defs = l.defs.length ? l.defs.map((d) => `${d.verb} (line ${d.line})`).join(', ') : 'does not define this action';
      out.push(`${i + 1}. ${l.cartridge}  ${l.file}  [${l.style}]  ${defs}${l.extendsBase ? '  extends the next file' : ''}`);
    });
    if (a.pipeline) out.push(`Pipeline: ${a.pipeline.cartridge}  ${a.pipeline.file}`);
    if (a.shadowed) out.push(`Never reached (shadowed copies): ${a.shadowed.join(', ')}`);
    for (const n of a.notes) out.push(`Note: ${n}`);
    out.push('');
  }
  return out;
}

function print(lines, opts, data) {
  if (opts.json) console.log(JSON.stringify(data, null, 2));
  else console.log([...lines, BLIND_SPOTS].join('\n'));
}

// ---------- code rules, shared by "gate" and "audit" ----------

const MAX_LINE = 5000;
const MAX_CALL = 20000;
const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const AREAS = ['security', 'performance', 'quality'];
const DOCS = 'https://developer.salesforce.com/docs/commerce/';
const TOOLING_RULES = 'https://github.com/SalesforceCommerceCloud/b2c-developer-tooling/blob/main/docs/guide/security-rules.md';
const KB_CODE = 'https://help.salesforce.com/s/articleView?id=000391851&type=1';
const KB_SERVICES = 'https://help.salesforce.com/s/articleView?id=000391847&type=1';
const KB_TIMEOUT = 'https://help.salesforce.com/s/articleView?id=000396029&type=1';

/** Every rule: area, severity, message, fix and, for platform claims, the official source. */
const RULES = {
  'credential-file': ['security', 'critical', 'A credential file is part of the change.', 'Remove it from the commit, add it to .gitignore and rotate what it contains.'],
  'secret-value': ['security', 'critical', 'Looks like a real credential.', 'Remove it, rotate it, and read it from a service credential or an environment variable.', `${TOOLING_RULES}#hardcoded-credentials`],
  'secret-literal': ['security', 'high', 'A literal is assigned to a name that says it is a secret.', 'Read it from a service credential or an environment variable. Rotate it if it is real.', `${TOOLING_RULES}#hardcoded-credentials`],
  'browser-secret': ['security', 'high', 'A secret is read in code that is also sent to the browser.', 'Use the secret only on the server, for example in app/ssr.js.', `${DOCS}commerce-api/guide/slas-best-practices.html`],
  'csrf-appended': ['security', 'high', 'A security check is added with server.append, so it runs after the original handler.', 'Use server.prepend, or repeat the check in server.replace.', `${TOOLING_RULES}#sfra-post-without-csrf`],
  'post-without-csrf': ['security', 'high', 'An SFRA POST route has no CSRF check.', 'Add csrfProtection.validateAjaxRequest or validateRequest. Server-to-server callbacks need their own verification instead.', `${TOOLING_RULES}#sfra-post-without-csrf`],
  'replace-drops-middleware': ['security', 'high', 'server.replace drops protection the replaced route had.', 'Repeat the listed middleware in the new chain.', `${TOOLING_RULES}#sfra-replace-drops-middleware`],
  'protection-removed': ['security', 'high', 'The change removes a security check from a route.', 'Put the check back, or confirm that the route no longer needs it.', `${TOOLING_RULES}#sfra-replace-drops-middleware`],
  'dynamic-code': ['security', 'high', 'Code is built from a string at runtime.', 'Replace eval or new Function with a map of known functions.', `${TOOLING_RULES}#dynamic-code`],
  'query-concat': ['security', 'high', 'A query string is built by concatenation.', 'Use {0} placeholders and pass the values as arguments.', `${TOOLING_RULES}#object-query-injection`],
  'open-redirect': ['security', 'medium', 'The redirect target comes straight from the request.', 'Redirect only to targets from an allowlist.', `${TOOLING_RULES}#open-redirect`],
  'unescaped-output': ['security', 'medium', 'isprint encoding is switched off.', 'Keep it only when the value can never contain shopper input. Otherwise use an encoding context.', `${DOCS}b2c-commerce/guide/b2c-isprint.html`],
  'raw-html': ['security', 'medium', 'dangerouslySetInnerHTML renders markup without escaping.', 'Confirm the markup comes from a trusted source, or sanitize it.'],
  'pii-in-logs': ['security', 'medium', 'A log call appears to include personal or payment data.', 'Log an identifier such as the customer number.', `${TOOLING_RULES}#pii-in-logs`],
  'conflict-marker': ['quality', 'critical', 'Unresolved merge conflict marker.', 'Resolve the conflict.'],
  'invalid-json': ['quality', 'high', 'The file is not valid JSON.', 'Fix the syntax. The platform or build cannot read it.'],
  'debugger': ['quality', 'high', 'A debugger statement was left in.', 'Remove it.'],
  'focused-test': ['quality', 'high', 'A focused test (.only) stops every other test in the file from running.', 'Remove .only.'],
  'base-edited': ['quality', 'high', 'A file of the SFRA base or the modules folder was edited.', 'Overlay it from your own cartridge.', `${DOCS}sfra/guide/b2c-sfra-features-and-comps.html`],
  'extend-missing': ['quality', 'high', 'The controller appends, prepends or replaces a route and never calls server.extend.', 'Call server.extend(module.superModule) before changing routes.', `${DOCS}sfra/guide/b2c-customizing-sfra.html`],
  'next-missing': ['quality', 'high', 'A route handler never calls next(), so SFRA does not finish the route and sends an empty response.', 'Call next() at the end of every path through the handler.', `${DOCS}sfra/guide/b2c-sfra-features-and-comps.html`],
  'hides-routes': ['quality', 'high', 'The controller does not extend, so every route of the lower copy disappears.', 'Extend module.superModule, unless hiding the lower controller is intended.', `${DOCS}sfra/guide/b2c-sfra-features-and-comps.html`],
  'es-module': ['quality', 'high', 'Server scripts are CommonJS modules. import and export do not work there.', 'Use require and module.exports.', `${DOCS}b2c-commerce/guide/b2c-working-with-scripts.html`],
  'hook-script-missing': ['quality', 'high', 'hooks.json registers a script that does not exist.', 'Fix the path. It is relative to hooks.json.', `${DOCS}commerce-api/guide/extensibility_via_hooks.html`],
  'custom-api-incomplete': ['quality', 'high', 'A custom API needs schema.yaml, api.json and an implementation script.', 'Add the missing part. The endpoint is not registered without it.', `${DOCS}commerce-api/guide/custom-apis.html`],
  'duplicate-cache-id': ['quality', 'high', 'Two cartridges define the same custom cache ID, so the platform does not enable the cache.', 'Give each cache an ID that is unique in the code version.', `${DOCS}b2c-commerce/guide/b2c-custom-caches.html`],
  'deprecated-service-registry': ['quality', 'medium', 'dw.svc.ServiceRegistry is deprecated.', 'Use dw.svc.LocalServiceRegistry.', KB_SERVICES],
  'ocapi-usage': ['quality', 'medium', 'Calls OCAPI, which is deprecated since April 2026.', 'Use the SCAPI equivalent for new work, or record why OCAPI is needed.', `${DOCS}commerce-api/guide/why-use-scapi.html`],
  'hardcoded-host': ['quality', 'medium', 'An instance or API host is hardcoded.', 'Read it from configuration or a service credential.'],
  'site-id-check': ['quality', 'medium', 'Code compares the current site ID with a literal.', 'Use a site preference or a site cartridge.'],
  'generated-edited': ['quality', 'medium', 'Compiled output under cartridge/static changed and its source did not.', 'Change the source under cartridge/client and rebuild.'],
  'block-scoped': ['quality', 'low', 'let or const in server-side script.', 'Salesforce recommends var in server-side script, because the engine does not handle block scope reliably. Follow the project if it decided otherwise.', KB_CODE],
  'console-log': ['quality', 'low', 'console.log was left in storefront code.', 'Remove it or use the project logger.'],
  'catalog-scan': ['performance', 'high', 'Iterates over the whole catalog in request code.', 'Move it to a job, or use product search with a limit.', KB_CODE],
  'service-on-hot-page': ['performance', 'medium', 'Uses a web service on a heavily visited page.', 'Import the data ahead of time, cache it, or load it after the page.', KB_SERVICES],
  'remote-call-in-transaction': ['performance', 'high', 'A remote call runs inside a database transaction and holds it open.', 'Call the service first, then open the transaction to store the result.', KB_TIMEOUT],
  'no-timeout': ['performance', 'medium', 'An HTTP, FTP or SFTP client is used without setTimeout.', 'Use the service framework with a timeout, or call setTimeout.', KB_TIMEOUT],
  'remote-include-in-loop': ['performance', 'medium', 'A remote include runs inside a loop. Each one is a separate request.', 'Keep the include cacheable without unique parameters such as a position, and limit the number of items.', `${DOCS}commerce-solutions/guide/caching-strategies-sk.html`],
  'iterator-not-closed': ['performance', 'medium', 'A SeekableIterator is opened and close() is never called in this file.', 'Call close() in a finally block unless the iterator is always read to the end.', `${DOCS}b2c-commerce/references/b2c-script-api/dw.util.SeekableIterator.html`],
  'product-lookup-in-template': ['performance', 'medium', 'A template looks up products through ProductMgr.', 'Prepare the data in a model, outside the template.', KB_CODE],
  'transactional-step': ['performance', 'medium', 'The job step runs as one, potentially very large, transaction.', 'Set transactional to false and commit in small transactions.', `${DOCS}b2c-commerce/guide/b2c-custom-job-steps.html`],
  'iscache-tag': ['performance', 'low', 'The iscache tag sets caching for the whole response from inside a template.', 'Set it in the controller with response.setExpires or the SFRA cache middleware.', `${DOCS}commerce-solutions/guide/caching-strategies-sk.html`],
};

const ITERATOR_CALL = /\b(?:querySystemObjects|queryCustomObjects|queryOrders|searchOrders|queryProfiles|searchProfiles|queryAllSiteProducts|queryAllSiteProductsSorted|queryProductsInCatalog|queryProductsInCatalogSorted)\s*\(/;

/** Rules that look at one line. Each entry: rule, kinds of file it applies to, pattern. */
const LINE_RULES = [
  ['debugger', ['server', 'client', 'headless', 'isml'], /^\s*debugger\s*;?\s*$/],
  ['focused-test', ['test'], /\b(?:describe|it|test|context)\.only\s*\(/],
  ['dynamic-code', ['server'], /(?:^|[^\w.])eval\s*\(|\bnew\s+Function\s*\(/],
  ['open-redirect', ['server'], /\bres(?:ponse)?\.redirect\(\s*(?:req\.(?:querystring|form)|request\.httpParameterMap)\b/],
  // SFRA encodes the values inside "attributes" of a form field, and a Page Designer region renders markup.
  ['unescaped-output', ['isml'], /<isprint\b(?![^>]*(?:\.attributes\s*\}|\bregions\b[^>]*\.render\(\)\s*\}))[^>]*\bencoding\s*=\s*["']off["']/i],
  ['raw-html', ['headless'], /\bdangerouslySetInnerHTML\b/],
  ['pii-in-logs', ['server'], /\b(?:Logger|logger|log|LOGGER)\.(?:debug|info|warn|error|fatal)\([^;]*\.(?:email|phone\w*|creditCard\w*|password|firstName|lastName|birthday|address1)\b/],
  ['es-module', ['server'], /^\s*(?:import\s+[\w{*][^;]*\bfrom\s*['"]|export\s+(?:default|const|let|var|function|class)\b)/],
  ['deprecated-service-registry', ['server'], /dw[./]svc[./]ServiceRegistry\b/],
  ['ocapi-usage', ['server', 'client', 'headless', 'isml'], /\/dw\/(?:shop|data)\/v\d/],
  ['hardcoded-host', ['server', 'client', 'headless', 'isml'], /https?:\/\/[\w.-]+\.(?:demandware\.net|commercecloud\.salesforce\.com)/],
  ['site-id-check', ['server', 'isml'], /\bSite\.(?:current|getCurrent\(\))\.(?:ID|getID\(\))\s*={2,3}\s*['"]/],
  ['console-log', ['client', 'headless'], /\bconsole\.log\s*\(/],
  ['product-lookup-in-template', ['isml'], /\bProductMgr\.getProduct\s*\(/],
  ['iscache-tag', ['isml'], /<iscache\b/i],
  ['transactional-step', ['steptypes'], /"transactional"\s*:\s*"?true\b/],
];
/** Text joined with a value. Two literals joined to break a long line are fine. */
const STRING_BUILT = /['"]\s*\+\s*[^\s'"]|[\w)\]]\s*\+\s*['"]|`[^`]*\$\{/;
const SECRET_LITERAL = /(?:password|passwd|secret|api[_-]?key|access[_-]?token|private[_-]?key)['"]?\s*[:=]\s*(['"])(?=[^'"]*\d)[^'"\s]{8,}\1/i;
const BROWSER_SECRET = /\bprocess\.env\.\w*SECRET\w*/;
const HOT_CONTROLLER = /(^|\/)controllers\/(Home|Product|Search|Tile)\.js$/;

function kindOf(rel, headlessDirs) {
  if (/(^|\/)(tests?|__tests__|__mocks__|e2e|mocks?|fixtures|jest)\//.test(rel) || /\.(test|spec|stories|mock)\.[cm]?[jt]sx?$|(^|[-_/])mock(s|-data)?\.[cm]?[jt]sx?$|(^|\/)jest[\w.-]*\.[cm]?js$/.test(rel)) return 'test';
  if (/(^|\/)cartridge\/static\//.test(rel)) return 'generated';
  if (/(^|\/)steptypes\.json$/.test(rel)) return 'steptypes';
  if (/(^|\/)cartridge\/client\/.+\.(js|jsx|ts|tsx)$/.test(rel)) return 'client';
  if (/(^|\/)cartridge\/.+\.(js|ds)$/.test(rel)) return 'server';
  if (/\.isml$/.test(rel)) return 'isml';
  if (/\.json$/.test(rel)) return 'json';
  if (/\.xml$/.test(rel)) return 'xml';
  if (/(^|\/)(scripts|bin)\/|\.config\.[cm]?[jt]s$/.test(rel)) return 'other';
  if (/\.[cm]?[jt]sx?$/.test(rel) && headlessDirs.some((d) => !d || rel.startsWith(`${d}/`))) return 'headless';
  return 'other';
}

/** The text between a call's opening bracket and its closing one. Skips strings, so a bracket in text is not counted. */
function callText(src, open) {
  let depth = 0;
  let quote = '';
  const limit = Math.min(src.length, open + MAX_CALL);
  for (let i = open; i < limit; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote || (ch === '\n' && quote !== '`')) quote = '';
    } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i);
      if (end < 0) break;
      i = end;
    } else if (ch === '(') depth++;
    else if (ch === ')' && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1, limit);
}

/** SFRA route registrations with the middleware listed before the handler. */
function routesOf(src) {
  return [...src.matchAll(/\bserver\.(get|post|use|append|prepend|replace)\(\s*['"]([\w$]+)['"]/g)].map((m) => {
    const text = callText(src, m.index + m[0].indexOf('('));
    const handler = text.search(/\bfunction\b|=>/);
    return { verb: m[1], action: m[2], line: lineOf(src, m.index), text, middleware: handler < 0 ? text : text.slice(0, handler) };
  });
}

/** Only an inline handler can be judged. Any mention of next counts, for example when it is passed on. A handler that writes the response itself does not need it. */
const neverCallsNext = (route) => route.text !== route.middleware && !/\bresponse\.(?:writer|getWriter)\b/.test(route.text) && !/\bnext\b/.test(route.text.slice(route.middleware.length).replace(/^[^{]*\)\s*(?:=>)?\s*\{/, ''));

const PROTECTION = [
  ['CSRF check', /\bcsrf\w*\.validate\w*/i],
  ['login check', /\bvalidateLoggedIn\w*/],
  ['HTTPS check', /\bserver\.middleware\.https\b/],
];

function protectionOf(route) {
  const found = PROTECTION.filter(([, rx]) => rx.test(route.middleware)).map(([label]) => label);
  for (const method of ['get', 'post']) if (route.verb === method || new RegExp(`server\\.middleware\\.${method}\\b`).test(route.middleware)) found.push(`${method.toUpperCase()} restriction`);
  return found;
}

/** Lower copies of a controller: per configured site path, or the SFRA base when no path is known. */
function lowerControllers(ctx, owner, rel) {
  const lower = new Set();
  for (const s of ctx.sites.sites) {
    const at = s.cartridgePath.indexOf(owner.name);
    if (at >= 0) s.cartridgePath.slice(at + 1).forEach((n) => ctx.byName.get(n)?.files.has(rel) && lower.add(n));
  }
  if (!ctx.sites.sites.length && owner.name !== 'app_storefront_base' && ctx.byName.get('app_storefront_base')?.files.has(rel)) lower.add('app_storefront_base');
  return [...lower].map((n) => ctx.byName.get(n));
}

function controllerFindings(ctx, file, src, add, before) {
  if (!/require\(\s*['"]server['"]\s*\)/.test(src)) return;
  const routes = routesOf(src);
  const extendsBase = /server\.extend\(/.test(src);
  const owner = ctx.cartridges.find((c) => file.abs.startsWith(c.dir + path.sep));
  const rel = owner && toPosix(path.relative(path.join(owner.dir, 'cartridge'), file.abs));
  const lower = owner ? lowerControllers(ctx, owner, rel) : [];
  const change = routes.find((r) => ['append', 'prepend', 'replace'].includes(r.verb));
  if (change && !extendsBase) add('extend-missing', change.line);
  if (!change && !extendsBase && lower.length) add('hides-routes', 1, `Lower copies: ${lower.map((c) => c.name).join(', ')}.`);
  const lowerRoutes = lower.flatMap((c) => routesOf(readText(c.files.get(rel))).map((r) => ({ ...r, cartridge: c.name })));
  const oldRoutes = before ? routesOf(before) : [];
  for (const r of routes) {
    // Deleted lines are not in the new file, so the route is compared with its previous version.
    const old = oldRoutes.find((o) => o.action === r.action && o.verb === r.verb);
    const gone = old ? protectionOf(old).filter((p) => !protectionOf(r).includes(p)) : [];
    if (gone.length) add('protection-removed', r.line, `Route ${r.action} had: ${gone.join(', ')}.`, true);
    if (neverCallsNext(r)) add('next-missing', r.line, `Route ${r.action}.`, Boolean(old) && !neverCallsNext(old));
    if (r.verb === 'append' && /validate(?:Ajax)?Request|validateLoggedIn/.test(r.middleware)) add('csrf-appended', r.line, `Route ${r.action}.`);
    // generateToken only creates a token for the page. It checks nothing.
    if (r.verb === 'post' && !/csrf/i.test(r.text.replace(/\bcsrf\w*\.generateToken\b/gi, '')) && !/requestBodyAsString|req\.body\b/.test(r.text)) add('post-without-csrf', r.line, `Route ${r.action}.`);
    if (r.verb === 'replace') {
      const base = lowerRoutes.find((b) => b.action === r.action && ['get', 'post', 'use', 'replace'].includes(b.verb));
      const missing = base ? protectionOf(base).filter((p) => !protectionOf(r).includes(p)) : [];
      if (missing.length) add('replace-drops-middleware', r.line, `Route ${r.action} in ${base.cartridge} had: ${missing.join(', ')}.`);
    }
  }
}

function serverFindings(file, src, lines, add) {
  // Report once per file, and stay quiet in a change when the file already uses let or const.
  const scoped = src.split(/\r?\n/).flatMap((text, i) => (/^\s*(?:let|const)\s+[\w{[]/.test(text) ? [i + 1] : []));
  if (scoped.length && (!lines || scoped.every((n) => lines.has(n)))) add('block-scoped', scoped[0], `${scoped.length} in this file.`);
  for (const m of src.matchAll(/\bTransaction\.wrap\s*\(/g)) {
    const text = callText(src, m.index + m[0].length - 1);
    const call = text.search(/\b\w*(?:service|svc)\w*(?:\(\))?\.call\s*\(/i);
    if (call >= 0) add('remote-call-in-transaction', lineOf(src, m.index + m[0].length + call));
  }
  for (const m of src.matchAll(/\b(?:query|search)(?:SystemObjects?|CustomObjects?|Orders?|Profiles?)\s*\(/g)) {
    const args = callText(src, m.index + m[0].length - 1);
    // shortcut: a query built in a variable is followed one step, within the 5,000 characters before the call. "b2c security scan" follows it further.
    const before = src.slice(Math.max(0, m.index - MAX_LINE), m.index);
    const names = [...args.matchAll(/(?:^|,)\s*([A-Za-z_$][\w$]*)\s*(?=,|$)/g)].map((a) => a[1]);
    const built = names.length > 0 && names.some((name) => {
      const last = [...before.matchAll(/\b(?:var|let|const)\s+([\w$]+)\s*=([^;]*)/g)].filter((d) => d[1] === name).pop();
      return Boolean(last) && STRING_BUILT.test(last[2]);
    });
    if (built || STRING_BUILT.test(args)) add('query-concat', lineOf(src, m.index));
  }
  const client = src.match(/dw[./]net[./](?:HTTPClient|FTPClient|SFTPClient)\b/);
  if (client && /\bnew\s+(?:[\w.]+\.)?(?:HTTPClient|FTPClient|SFTPClient)\b/.test(src) && !/setTimeout\s*\(|\.timeout\s*=/.test(src)) add('no-timeout', lineOf(src, client.index));
  const query = src.match(ITERATOR_CALL);
  if (query && !/\.close\s*\(|\.asList\s*\(/.test(src)) add('iterator-not-closed', lineOf(src, query.index));
  const scanAll = src.match(/\bqueryAllSiteProducts(?:Sorted)?\s*\(/);
  if (scanAll && /(^|\/)(controllers|models|rest-apis|hooks|middleware)\//.test(file.rel)) add('catalog-scan', lineOf(src, scanAll.index));
  const service = HOT_CONTROLLER.test(file.rel) && src.match(/LocalServiceRegistry|\b\w*[sS]ervice\w*(?:\(\))?\.call\s*\(/);
  if (service) add('service-on-hot-page', lineOf(src, service.index));
}

function ismlFindings(src, add) {
  let depth = 0;
  for (const m of src.matchAll(/<isloop\b|<\/isloop>|<isinclude\b[^>]{0,2000}\burl\s*=/gi)) {
    if (/^<isloop/i.test(m[0])) depth++;
    else if (m[0].startsWith('</')) depth = Math.max(0, depth - 1);
    else if (depth) add('remote-include-in-loop', lineOf(src, m.index));
  }
}

/**
 * Applies the rules to one file. "lines" is the set of line numbers to report on, or null for
 * the whole file, so a gate reports only what the change adds.
 */
function scanFile(ctx, file, original, lines, before = '') {
  const findings = [];
  const rows = original.split(/\r?\n/);
  // Compiled or generated code. Patterns take minutes on such lines, so they are left out and reported.
  const long = rows.flatMap((text, i) => (text.length > MAX_LINE && (!lines || lines.has(i + 1)) ? [i + 1] : []));
  if (long.length) ctx.longLines.push(`${file.rel}:${long[0]}`);
  rows.forEach((text, i) => {
    if (text.length > MAX_LINE) rows[i] = '';
  });
  const src = rows.join('\n');
  const kind = kindOf(file.rel, ctx.headlessDirs);
  const add = (rule, line, detail = '', always = false) => {
    if (lines && !always && !lines.has(line) && !(line === 1 && ['invalid-json', 'hides-routes'].includes(rule))) return;
    if ([rows[line - 1], rows[line - 2]].some((t) => t && t.includes('compass-ignore') && t.includes(rule))) return void ctx.suppressed.push({ rule, file: file.rel, line, by: 'comment' });
    findings.push({ rule, file: file.rel, line, detail });
  };
  if (kind === 'generated') return findings;
  rows.forEach((text, i) => {
    if (lines && !lines.has(i + 1)) return;
    if (/^(<{7}|>{7}) /.test(text)) add('conflict-marker', i + 1);
    // The last two shared patterns are too broad for source code, so a quoted literal is required instead.
    const known = SECRET_PATTERNS.slice(0, -2).find(([rx]) => rx.test(text));
    if (known && kind !== 'test') add('secret-value', i + 1, `Pattern: ${known[1]}.`);
    else if (SECRET_LITERAL.test(text) && kind !== 'test') add('secret-literal', i + 1);
    if (/^\s*(\/\/|\*|\/\*)/.test(text)) return;
    for (const [rule, kinds, rx] of LINE_RULES) {
      if (!kinds.includes(kind) || !rx.test(text)) continue;
      if (rule === 'hardcoded-host' && /(^|\/)config\//.test(file.rel)) continue;
      add(rule, i + 1);
    }
    if (kind === 'headless' && BROWSER_SECRET.test(text) && !/(^|\/)(ssr|server)\b|(^|\/)config\/|\.server\./.test(file.rel)) add('browser-secret', i + 1);
  });
  if (/(^|\/)(hooks|steptypes|caches|api|package)\.json$/.test(file.rel)) {
    try {
      JSON.parse(original.replace(/^\uFEFF/, ''));
    } catch {
      add('invalid-json', 1);
    }
  }
  if (kind === 'server') {
    serverFindings(file, src, lines, add);
    if (/(^|\/)controllers\/[^/]+\.js$/.test(file.rel)) controllerFindings(ctx, file, src, add, before);
  }
  if (kind === 'isml') ismlFindings(src, add);
  return findings;
}

/** Problems in how a cartridge is wired: hooks, custom APIs and caches. */
function wiringFindings(ctx, state) {
  const findings = [];
  const rootRel = (c, rel) => ctx.relOf(path.join(c.root, rel));
  for (const h of collectHooks(state)) {
    const c = state.cartridges.find((x) => x.name === h.cartridge);
    if (!h.scriptFile) findings.push({ rule: 'hook-script-missing', file: rootRel(c, h.registeredIn), line: 0, detail: `${h.point} points at ${h.script || 'nothing'}.` });
  }
  const caches = new Map();
  for (const c of state.cartridges) {
    const apis = uniq([...c.files.keys()].map((r) => r.match(/^rest-apis\/([^/]+)\//)?.[1]).filter(Boolean));
    for (const api of apis) {
      const has = (rx) => [...c.files.keys()].some((r) => r.startsWith(`rest-apis/${api}/`) && rx.test(r));
      const missing = [['an OpenAPI schema', /\.ya?ml$/], ['api.json', /\/api\.json$/], ['an implementation script', /\.js$/]].filter(([, rx]) => !has(rx)).map(([label]) => label);
      if (missing.length) findings.push({ rule: 'custom-api-incomplete', file: ctx.relOf(path.join(c.dir, 'cartridge/rest-apis', api)), line: 0, detail: `Missing: ${missing.join(', ')}.` });
    }
    const pkg = readJson(path.join(c.dir, 'package.json'));
    const defs = pkg && typeof pkg.caches === 'string' && readJson(path.resolve(c.dir, pkg.caches));
    for (const d of (defs && Array.isArray(defs.caches) && defs.caches) || []) {
      if (!d || !d.id) continue;
      if (caches.has(d.id)) findings.push({ rule: 'duplicate-cache-id', file: ctx.relOf(path.resolve(c.dir, pkg.caches)), line: 0, detail: `${d.id} is also defined in ${caches.get(d.id)}.` });
      else caches.set(d.id, c.name);
    }
  }
  return findings;
}

function ruleContext(state, sites, byName, base) {
  const relOf = (abs) => toPosix(path.relative(base, abs));
  const headlessDirs = state.packages.filter((p) => {
    const pkg = readJson(p.file);
    return pkg && Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some((n) => /^@salesforce\/(pwa-kit-|storefront-next-)/.test(n));
  }).map((p) => relOf(path.dirname(p.file))).filter((d) => !d.startsWith('..'));
  return { cartridges: state.cartridges, sites, byName, relOf, headlessDirs, suppressed: [], longLines: [] };
}

function describeFinding(f) {
  const [area, severity, message, fix, source] = RULES[f.rule];
  return { ...f, area, severity, message, fix, source: source || null };
}

const bySeverity = (a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || a.rule.localeCompare(b.rule) || a.file.localeCompare(b.file) || a.line - b.line;

function printFindings(findings, max) {
  const out = [];
  for (const severity of SEVERITIES) {
    const group = findings.filter((f) => f.severity === severity);
    if (!group.length) continue;
    out.push(`## ${severity} (${group.length})`);
    for (const rule of uniq(group.map((f) => f.rule))) {
      const hits = group.filter((f) => f.rule === rule);
      out.push(`- [${rule}] ${hits[0].message} Fix: ${hits[0].fix}`);
      for (const h of hits.slice(0, max)) out.push(`    ${h.file}${h.line ? `:${h.line}` : ''}${h.detail ? `  ${h.detail}` : ''}`);
      if (hits.length > max) out.push(`    ${hits.length - max} more. Use --max or --json.`);
      if (hits[0].source) out.push(`    Source: ${hits[0].source}`);
    }
    out.push('');
  }
  return out;
}

// ---------- gate: review of a change before commit, push or pull request ----------

const TOOLKIT_CONFIG = 'compass.skills.json';
const STAGES = ['commit', 'push', 'pr'];
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const SAMPLE_ENV = /(^|\/)\.env\.(example|sample|template|dist)$/;

function loadGateConfig(roots) {
  const config = { commit: true, push: true, pr: true, failOn: 'high', ignoreRules: [], ignorePaths: [], file: null };
  const file = roots.map((r) => path.join(r, TOOLKIT_CONFIG)).find((f) => fs.existsSync(f));
  if (!file) return config;
  const data = readJson(file);
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(`${TOOLKIT_CONFIG} is not valid JSON. Fix it, because the gate settings cannot be read.`);
  const gate = data.gate === undefined ? {} : data.gate;
  if (!gate || typeof gate !== 'object' || Array.isArray(gate)) fail(`"gate" in ${TOOLKIT_CONFIG} must be an object.`);
  for (const [key, value] of Object.entries(gate)) {
    if (STAGES.includes(key) ? typeof value !== 'boolean' : key === 'failOn' ? !SEVERITIES.includes(value) : !(['ignoreRules', 'ignorePaths'].includes(key) && Array.isArray(value) && value.every((v) => typeof v === 'string'))) {
      fail(`"gate.${key}" in ${TOOLKIT_CONFIG} is not a known setting or has a wrong value.`);
    }
  }
  const unknown = (gate.ignoreRules || []).filter((r) => !RULES[r]);
  if (unknown.length) fail(`"gate.ignoreRules" in ${TOOLKIT_CONFIG} names unknown rules: ${unknown.join(', ')}.`);
  return { ...config, ...gate, file: toPosix(file) };
}

/** What the stage compares. Never guesses silently: the description is printed with the result. */
function changeRange(repo, stage, base) {
  const ref = (name) => (runGit(repo, ['rev-parse', '--verify', '--quiet', `${name}^{commit}`]) || '').trim();
  const head = ref('HEAD');
  if (stage === 'commit') {
    const staged = runGit(repo, ['diff', '--cached', '--name-only']);
    if (staged === null) fail(`cannot read the staged changes in ${repo}.`);
    if (staged.trim()) return { args: ['--cached'], source: 'index', label: 'staged changes' };
    return { args: [head || EMPTY_TREE], source: 'worktree', label: 'nothing is staged, so all uncommitted changes' };
  }
  if (!head) return null;
  let from = base;
  if (from && (from.startsWith('-') || !ref(from))) fail(`--base ${from} is not a commit in ${path.basename(repo)}.`);
  if (!from && stage === 'push') from = ['@{upstream}'].find(ref);
  if (!from) {
    const remoteHead = (runGit(repo, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']) || '').trim();
    from = [remoteHead, 'origin/main', 'origin/master', 'origin/develop', 'main', 'master', 'develop'].filter(Boolean).find(ref);
  }
  if (!from) fail(`cannot tell what to compare with in ${path.basename(repo)}. Pass --base <branch or commit>.`);
  const mergeBase = (runGit(repo, ['merge-base', from, 'HEAD']) || '').trim();
  if (!mergeBase) fail(`${from} and HEAD have no common commit in ${path.basename(repo)}. A shallow clone needs more history.`);
  return { args: [mergeBase, head], source: 'HEAD', label: `commits since ${from}`, mergeBase };
}

/** Changed files with added and removed lines. Credential files are listed by name and never opened. */
function readChange(repo, range) {
  const list = runGit(repo, ['diff', '--no-renames', '--name-status', '-z', ...range.args]);
  if (list === null) fail(`cannot read the change in ${repo}.`);
  const parts = list.split('\0');
  const files = new Map();
  for (let i = 0; i + 1 < parts.length; i += 2) files.set(parts[i + 1], { rel: parts[i + 1], status: parts[i][0], added: new Map(), removed: [] });
  if (range.source === 'worktree') {
    const untracked = runGit(repo, ['ls-files', '--others', '--exclude-standard', '-z']);
    if (untracked === null) fail(`cannot list untracked files in ${repo}.`);
    for (const rel of untracked.split('\0').filter(Boolean)) files.set(rel, { rel, status: 'A', added: null, removed: [] });
  }
  const readable = [...files.values()].filter((f) => f.added && !NEVER_READ.test(f.rel) && !/(^|\/)cartridge\/static\/|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(f.rel)).map((f) => f.rel);
  for (let i = 0; i < readable.length; i += 200) {
    const text = runGit(repo, ['--literal-pathspecs', '-c', 'core.quotepath=off', 'diff', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', '--src-prefix=a/', '--dst-prefix=b/', ...range.args, '--', ...readable.slice(i, i + 200)]);
    if (text === null) fail(`cannot read the content of the change in ${repo}. It may be larger than 64 MB.`);
    parseDiff(text, files);
  }
  return [...files.values()].sort((a, b) => a.rel.localeCompare(b.rel));
}

function parseDiff(text, files) {
  let file = null;
  let oldLeft = 0;
  let newLeft = 0;
  let line = 0;
  for (const row of text.split('\n')) {
    // Count hunk lines, so content that looks like a header ("+++ x") is not taken for one.
    if (oldLeft > 0 && row[0] === '-') {
      oldLeft--;
      if (file) file.removed.push(row.slice(1));
    } else if (newLeft > 0 && row[0] === '+') {
      newLeft--;
      if (file) file.added.set(line, row.slice(1));
      line++;
    } else if (row.startsWith('--- a/') || row.startsWith('+++ b/')) file = files.get(row.slice(6).replace(/\t$/, '')) || null;
    else {
      const m = row.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (m) {
        oldLeft = m[1] === undefined ? 1 : Number(m[1]);
        line = Number(m[2]);
        newLeft = m[3] === undefined ? 1 : Number(m[3]);
      }
    }
  }
}

function changedContent(repo, range, rel) {
  if (range.source === 'worktree') return readText(path.join(repo, rel));
  const text = runGit(repo, ['show', `${range.source === 'index' ? '' : 'HEAD'}:${rel}`]);
  return text && text.length <= MAX_BYTES ? text : '';
}

/** Things other code may rely on that the change removes. Candidates for a person to judge. */
function breakingCandidates(files) {
  const out = [];
  const rules = [
    [/(^|\/)controllers\/[^/]+\.js$/, /\bserver\.(?:get|post|use)\(\s*['"]([\w$]+)['"]/, 'route'],
    [/(^|\/)cartridge\/(?:scripts|models)\/.+\.js$/, /^\s*(?:module\.)?exports\.([\w$]+)\s*=/, 'export'],
    [/\.xml$/, /<attribute-definition\s[^>]*attribute-id="([^"]+)"/, 'attribute definition'],
    [/(^|\/)rest-apis\/.+\.ya?ml$/, /^\s*operationId:\s*['"]?([\w-]+)/, 'custom API operation'],
    [/(^|\/)hooks\.json$/, /"name"\s*:\s*"([^"]+)"/, 'hook registration'],
  ];
  for (const f of files) {
    if (kindOf(f.rel, []) === 'test') continue;
    if (f.status === 'D' && /(^|\/)cartridge\/(?!static\/)/.test(f.rel)) {
      out.push({ file: f.rel, what: 'file deleted' });
      continue;
    }
    for (const [fileRx, rx, label] of rules) {
      if (!fileRx.test(f.rel)) continue;
      const names = (rows) => rows.map((r) => r.match(rx)?.[1]).filter(Boolean);
      const kept = new Set(names([...(f.added || new Map()).values()]));
      for (const name of uniq(names(f.removed))) if (!kept.has(name)) out.push({ file: f.rel, what: `${label} "${name}" removed` });
    }
  }
  return out;
}

const STAGE_SCRIPTS = {
  commit: /^(lint(:(js|css|isml|a11y|scss))?|typecheck|format:check)$/,
  push: /^(lint(:(js|css|isml|a11y|scss))?|typecheck|format:check|test|test:unit|unit|build|compile:(js|scss|fonts))$/,
  pr: /^(lint(:(js|css|isml|a11y|scss))?|typecheck|format:check|test|test:unit|unit|build|compile:(js|scss|fonts)|cover|coverage|test:integration|bundlesize|test:max-file-size)$/,
};

/** Commands the project itself defines for this stage, from the package.json nearest to each changed file. */
function projectCommands(repo, files, stage) {
  const dirs = new Set();
  for (const f of files) {
    let dir = path.dirname(path.join(repo, f.rel));
    while (dir.startsWith(repo)) {
      const pkg = readJson(path.join(dir, 'package.json'));
      if (pkg && pkg.scripts) {
        dirs.add(dir);
        break;
      }
      if (dir === repo) break;
      dir = path.dirname(dir);
    }
  }
  return [...dirs].sort().flatMap((dir) => {
    const lockDir = [dir, repo].find((d) => ['pnpm-lock.yaml', 'yarn.lock', 'package-lock.json'].some((l) => fs.existsSync(path.join(d, l)))) || dir;
    const runner = fs.existsSync(path.join(lockDir, 'pnpm-lock.yaml')) ? 'pnpm' : fs.existsSync(path.join(lockDir, 'yarn.lock')) ? 'yarn' : 'npm run';
    const where = toPosix(path.relative(repo, dir));
    return Object.entries(readJson(path.join(dir, 'package.json')).scripts)
      .filter(([name, body]) => STAGE_SCRIPTS[stage].test(name) && !/no test specified/.test(String(body)))
      .map(([name]) => ({ directory: where || '.', command: `${runner} ${name}`, note: name === 'test:integration' ? 'needs a sandbox and credentials, ask first' : '' }));
  });
}

function toolCommands(files, cartridges) {
  const out = [];
  const xml = files.filter((f) => f.status !== 'D' && /\.xml$/.test(f.rel) && !/(^|\/)cartridge\//.test(f.rel)).map((f) => f.rel);
  if (xml.length) out.push({ directory: '.', command: `b2c validate ${xml.slice(0, 5).map((x) => `"${x}"`).join(' ')}${xml.length > 5 ? ' ...' : ''}`, note: 'when the B2C CLI is installed' });
  if (cartridges.length) out.push({ directory: '.', command: `b2c security scan ${cartridges.slice(0, 5).map((c) => `"${c}"`).join(' ')}${cartridges.length > 5 ? ' ...' : ''}`, note: 'when the B2C CLI is installed' });
  return out;
}

function gateRepo(repo, stage, opts, state, sites, byName, config) {
  const range = changeRange(repo, stage, opts.base);
  if (!range) return null;
  const files = readChange(repo, range);
  if (!files.length) return null;
  const ctx = ruleContext(state, sites, byName, repo);
  const raw = [];
  const notRead = [];
  for (const f of files) {
    if (f.status === 'D') continue;
    if (NEVER_READ.test(f.rel)) {
      if (!SAMPLE_ENV.test(f.rel)) raw.push({ rule: 'credential-file', file: f.rel, line: 0, detail: 'The file was not opened.' });
      continue;
    }
    if (/(^|\/)app_storefront_base\/|(^|\/)cartridges\/modules\//.test(f.rel)) raw.push({ rule: 'base-edited', file: f.rel, line: 0, detail: '' });
    if (kindOf(f.rel, []) === 'generated') {
      const cartridge = f.rel.slice(0, f.rel.indexOf('/cartridge/static/') + 1);
      if (/\.(js|css)$/.test(f.rel) && !files.some((x) => x.rel.startsWith(`${cartridge}cartridge/client/`)) && fs.existsSync(path.join(repo, cartridge, 'cartridge/client'))) raw.push({ rule: 'generated-edited', file: f.rel, line: 0, detail: '' });
      continue;
    }
    if (kindOf(f.rel, ctx.headlessDirs) === 'other' && !/\.(ya?ml|properties|md|txt|sh|env\.\w+|html|css|scss)$/.test(f.rel)) continue;
    const src = changedContent(repo, range, f.rel);
    if (!src) {
      if (!f.added || f.added.size) notRead.push(f.rel);
      continue;
    }
    const before = f.status === 'M' && /(^|\/)controllers\/[^/]+\.js$/.test(f.rel) ? runGit(repo, ['show', `${range.source === 'index' ? 'HEAD' : range.args[0]}:${f.rel}`]) || '' : '';
    raw.push(...scanFile(ctx, { rel: f.rel, abs: path.join(repo, f.rel) }, src, f.added ? new Set(f.added.keys()) : null, before.length > MAX_BYTES ? '' : before));
  }
  const changed = new Set(files.map((f) => f.rel));
  const touches = (rel) => changed.has(rel) || [...changed].some((c) => c.startsWith(`${rel}/`));
  const wired = wiringFindings(ctx, state).filter((f) => touches(f.file) || files.some((x) => x.status === 'D' && x.rel.startsWith(path.posix.dirname(f.file))));
  const ignored = [];
  const findings = [...raw, ...wired].map(describeFinding).filter((f) => {
    const by = config.ignoreRules.includes(f.rule) ? 'gate.ignoreRules' : config.ignorePaths.some((p) => f.file.startsWith(p)) ? 'gate.ignorePaths' : null;
    if (by) ignored.push({ rule: f.rule, file: f.file, line: f.line, by });
    return !by;
  }).sort(bySeverity);

  const touched = state.cartridges.filter((c) => files.some((f) => path.join(repo, f.rel).startsWith(c.dir + path.sep)));
  const code = files.filter((f) => f.status !== 'D' && ['server', 'client', 'headless'].includes(kindOf(f.rel, ctx.headlessDirs)));
  const tests = files.filter((f) => kindOf(f.rel, ctx.headlessDirs) === 'test');
  const manifests = files.filter((f) => /(^|\/)package\.json$/.test(f.rel) && f.added && [...f.added.values()].some((l) => /^\s*"[@\w./-]+"\s*:\s*"[~^]?\d/.test(l) && !/"version"/.test(l)));
  const attention = [];
  if (code.length && !tests.length) attention.push(`${code.length} code file(s) changed and no test file changed. Say which existing test covers the change, or add one.`);
  if (manifests.length && !files.some((f) => /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(f.rel)) && ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'].some((l) => fs.existsSync(path.join(repo, l)))) attention.push('Dependencies changed in package.json and the lock file did not.');
  if (files.some((f) => /\.xml$/.test(f.rel) && !/(^|\/)cartridge\//.test(f.rel))) attention.push('Import data or metadata changed. State how and when it is imported on each instance.');
  if (ctx.longLines.length) attention.push(`Lines over ${MAX_LINE} characters were not checked, also not for secrets: ${ctx.longLines.slice(0, 5).join(', ')}${ctx.longLines.length > 5 ? ', ...' : ''}.`);
  if (notRead.length) attention.push(`Not scanned, because the content is empty or over 768 KB: ${notRead.slice(0, 5).join(', ')}${notRead.length > 5 ? ', ...' : ''}.`);
  return {
    repository: path.basename(repo),
    compared: range.label,
    architecture: architectureOf(state, repo).map((a) => a.type),
    files: files.map((f) => ({ file: f.rel, status: f.status, added: f.added ? f.added.size : null, removed: f.removed.length })),
    findings,
    ignored: [...ignored, ...ctx.suppressed],
    reach: touched.map((c) => ({ cartridge: c.name, sites: sites.sites.filter((s) => s.cartridgePath.includes(c.name)).map((s) => s.id) })),
    breaking: stage === 'commit' ? [] : breakingCandidates(files),
    attention,
    commits: range.mergeBase ? (runGit(repo, ['log', '--no-merges', '--format=%h %s', `${range.mergeBase}..HEAD`]) || '').trim().split('\n').filter(Boolean) : [],
    notRun: [...projectCommands(repo, files, stage), ...toolCommands(files, touched.map((c) => toPosix(path.relative(repo, c.dir))))],
  };
}

function gateCommand(opts, state, sites, byName) {
  const stage = opts.positional[0];
  if (!STAGES.includes(stage)) fail(`gate needs a stage: ${STAGES.join(', ')}.`);
  const config = loadGateConfig(state.roots);
  if (!config[stage]) return print([`# Gate: ${stage}`, '', `Turned off in ${config.file}. NOTHING WAS CHECKED.`, ''], opts, { stage, enabled: false, repositories: [] });
  const repos = historyRepos(state.roots, null, Infinity);
  if (!repos.length) fail('no Git repository found under the scanned folders.');
  const results = repos.map((r) => gateRepo(r, stage, opts, state, sites, byName, config)).filter(Boolean);
  const limit = SEVERITIES.indexOf(config.failOn);
  const blocking = results.flatMap((r) => r.findings).filter((f) => SEVERITIES.indexOf(f.severity) <= limit).length;
  const out = [`# Gate: ${stage}`, ''];
  if (!results.length) out.push('No changes found for this stage.', '');
  for (const r of results) {
    out.push(`# ${r.repository}: ${r.files.length} file(s), ${r.compared}`, `Architecture (detected): ${r.architecture.join(', ') || 'unknown'}`, '');
    out.push(...(r.findings.length ? printFindings(r.findings, opts.max) : ['No finding from the automated rules.', '']));
    if (r.reach.length) {
      out.push('## Sites reached');
      for (const c of r.reach) out.push(`- ${c.cartridge}: ${!sites.sites.length ? 'unknown, cartridge paths are not configured' : c.sites.length === 0 ? 'no configured site path' : c.sites.length === sites.sites.length ? `EVERY configured site (${c.sites.length})` : c.sites.join(', ')}`);
      out.push('');
    }
    if (r.breaking.length) out.push('## May break other code (confirm each)', ...r.breaking.slice(0, opts.max).map((b) => `- ${b.file}: ${b.what}`), ...(r.breaking.length > opts.max ? [`- ${r.breaking.length - opts.max} more.`] : []), '');
    if (r.attention.length) out.push('## Needs an answer', ...r.attention.map((a) => `- ${a}`), '');
    if (stage === 'pr' && r.commits.length) out.push('## Commits', ...r.commits.slice(0, opts.max).map((c) => `- ${c}`), '');
    if (r.ignored.length) out.push('## Suppressed findings', ...r.ignored.slice(0, opts.max).map((i) => `- [${i.rule}] ${i.file}:${i.line} by ${i.by}`), '');
    out.push('## NOT RUN by this tool', ...(r.notRun.length ? r.notRun.map((c) => `- (${c.directory}) ${c.command}${c.note ? `  [${c.note}]` : ''}`) : ['- No lint, test or build script was found in package.json.']), '');
  }
  out.push(`Result: ${blocking ? `BLOCKED by ${blocking} finding(s) of severity ${config.failOn} or higher` : results.length ? 'no blocking finding. This covers the automated rules only, not the commands listed as NOT RUN' : 'nothing to check'}.`, '');
  print(out, opts, { stage, enabled: true, failOn: config.failOn, blocking, repositories: results });
  if (blocking) process.exitCode = 1;
}

// ---------- audit: the same rules over the whole code base ----------

function listHeadlessFiles(state) {
  const files = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !isCartridgeDir(full, e.name)) walk(full);
      } else if (e.isFile() && /\.[cm]?[jt]sx?$/.test(e.name) && files.length < MAX_FILES) files.push(full);
    }
  };
  for (const p of state.packages) {
    const pkg = readJson(p.file);
    if (pkg && Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some((n) => /^@salesforce\/(pwa-kit-|storefront-next-)/.test(n))) walk(path.dirname(p.file));
  }
  return uniq(files);
}

function auditCommand(opts, state, sites, byName) {
  const area = opts.positional[0];
  if (area && !AREAS.includes(area)) fail(`audit takes one of: ${AREAS.join(', ')}. Leave it out for all.`);
  const base = state.roots.length === 1 ? state.roots[0] : process.cwd();
  const ctx = ruleContext(state, sites, byName, base);
  const reference = new Set(['app_storefront_base', 'modules']);
  const targets = [
    ...state.cartridges.filter((c) => !reference.has(c.name)).flatMap((c) => [...c.files.values(), ...['steptypes.json', 'package.json', 'caches.json', 'hooks.json'].map((f) => path.join(c.dir, f)).filter((f) => fs.existsSync(f))]),
    ...listHeadlessFiles(state),
  ];
  const raw = [];
  let read = 0;
  for (const abs of uniq(targets)) {
    if (!/\.(js|ds|isml|json|ya?ml|properties|[cm]?[jt]sx?)$/.test(abs)) continue;
    const src = readText(abs);
    if (!src) continue;
    read++;
    raw.push(...scanFile(ctx, { rel: ctx.relOf(abs), abs }, src, null));
  }
  raw.push(...wiringFindings(ctx, state));
  const findings = raw.map(describeFinding).filter((f) => !area || f.area === area).sort(bySeverity);
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, findings.filter((f) => f.severity === s).length]));
  const skipped = state.cartridges.filter((c) => reference.has(c.name)).map((c) => c.name);
  const out = [`# Audit: ${area || 'all areas'}`, '', `Files read: ${read}. Findings: ${SEVERITIES.map((s) => `${counts[s]} ${s}`).join(', ')}.`];
  if (skipped.length) out.push(`Reference code left out: ${skipped.join(', ')}.`);
  if (state.truncated) out.push(`The scan stopped after ${MAX_FILES} files. Narrow --root for complete results.`);
  if (ctx.longLines.length) out.push(`Lines over ${MAX_LINE} characters were not checked in ${ctx.longLines.length} file(s), first ${ctx.longLines[0]}.`);
  out.push('Each finding is a pattern match and a lead. Read the code before you report it as a defect.', '', ...printFindings(findings, opts.max));
  if (ctx.suppressed.length) out.push(`Suppressed by a compass-ignore comment: ${ctx.suppressed.length}.`, '');
  return print(out, opts, { area: area || 'all', filesRead: read, counts, skipped, suppressed: ctx.suppressed, longLines: ctx.longLines, findings });
}

// ---------- deps: how cartridges depend on each other ----------

function depsCommand(opts, state, sites, byName) {
  const edges = new Map();
  const noBase = [];
  for (const c of state.cartridges) {
    for (const [rel, file] of c.files) {
      if (!/\.(js|ds)$/.test(rel) || /^(static|client)\//.test(rel)) continue;
      const src = readText(file);
      for (const m of src.matchAll(/require\(\s*['"]([A-Za-z]\w*)\/cartridge\/[^'"]+['"]\s*\)/g)) {
        if (m[1] === c.name) continue;
        const key = `${c.name}>${m[1]}`;
        if (!edges.has(key)) edges.set(key, { from: c.name, to: m[1], uses: [] });
        edges.get(key).uses.push(`${toPosix(path.relative(c.root, file))}:${lineOf(src, m.index)}`);
      }
      if (/module\.superModule/.test(src)) {
        const without = sites.sites.filter((s) => {
          const at = s.cartridgePath.indexOf(c.name);
          const right = s.cartridgePath.slice(at + 1);
          return at >= 0 && right.every((n) => byName.has(n) && !byName.get(n).files.has(rel));
        }).map((s) => s.id);
        if (without.length) noBase.push({ cartridge: c.name, file: toPosix(path.relative(c.root, file)), sites: without });
      }
    }
  }
  const list = [...edges.values()].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  for (const e of list) {
    e.inCode = byName.has(e.to);
    e.sitesWithout = sites.sites.filter((s) => s.cartridgePath.includes(e.from) && !s.cartridgePath.includes(e.to)).map((s) => s.id);
  }
  const next = new Map();
  for (const e of list) next.set(e.from, [...(next.get(e.from) || []), e.to]);
  const cycles = new Map();
  const visit = (name, trail) => {
    const at = trail.indexOf(name);
    if (at >= 0) {
      const loop = trail.slice(at);
      cycles.set([...loop].sort().join('>'), [...loop, name]);
      return;
    }
    if (trail.length > 12) return;
    for (const to of next.get(name) || []) visit(to, [...trail, name]);
  };
  for (const name of next.keys()) visit(name, []);
  const data = { pathSource: sites.source, dependencies: list, cycles: [...cycles.values()], superModuleWithoutBase: noBase };
  const out = ['# Cartridge dependencies by name', '', `Cartridge paths: ${sites.sites.length ? sites.source : 'NOT CONFIGURED'}.`, 'Only requires that name a cartridge are listed. Requires that start with */ follow the cartridge path instead.', ''];
  for (const e of list.slice(0, opts.max)) {
    out.push(`- ${e.from} -> ${e.to} (${e.uses.length} use(s), first ${e.uses[0]})${e.inCode ? '' : '  NOT in the scanned code'}${e.sitesWithout.length ? `  not on the path of: ${e.sitesWithout.join(', ')}` : ''}`);
  }
  if (list.length > opts.max) out.push(`- ${list.length - opts.max} more. Use --max or --json.`);
  if (!list.length) out.push('- None found.');
  out.push('', '## Cycles', ...(data.cycles.length ? data.cycles.map((c) => `- ${c.join(' -> ')}`) : ['- None found.']));
  out.push('', '## module.superModule without a lower copy', ...(noBase.length ? noBase.slice(0, opts.max).map((n) => `- ${n.cartridge}  ${n.file}  on ${n.sites.join(', ')}. superModule has nothing to load there.`) : [sites.sites.length ? '- None found.' : '- Needs cartridge paths.']), '');
  return print(out, opts, data);
}

// ---------- commands ----------

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.command || opts.command === 'help') {
    console.log(HELP);
    return;
  }
  if (opts.command === 'context') return contextCommand(opts);
  const state = scan(opts.roots);
  const index = cartridgeIndex(state);
  const sites = loadSites(opts, state);
  const { byName } = index;
  const hasSites = sites.sites.length > 0;
  const total = sites.sites.length;
  const header = hasSites ? `Cartridge paths: ${sites.source}.` : 'Cartridge paths: NOT CONFIGURED. Answers list candidates only. Do not infer precedence.';

  if (opts.command === 'overview') {
    const data = buildOverview(state, sites, index);
    const out = ['# Workspace overview', '', `Repositories: ${data.repositories.length}. Cartridges: ${data.cartridgeCount}. Sites: ${data.sites.count} (${data.sites.source}). Business Manager path: ${data.sites.businessManagerPath}.`, ''];
    for (const r of data.repositories) {
      const arch = r.architecture.length ? r.architecture.map((a) => `${a.type} (${a.confidence})`).join(', ') : 'unknown';
      out.push(`## ${r.name}${r.git ? '' : ' (not a git repository)'}`, `Architecture (detected, a hint and not a fact): ${arch}`);
      for (const a of r.architecture) out.push(`- ${a.type}: ${a.evidence.join('. ')}`);
      if (r.cartridges.length) out.push(`Cartridges (${r.cartridges.length}): ${r.cartridges.slice(0, opts.max).join(', ')}${r.cartridges.length > opts.max ? ', ...' : ''}`);
      out.push('');
    }
    if (data.duplicateCartridgeNames.length) out.push(`Cartridge names found more than once: ${data.duplicateCartridgeNames.join(', ')}. Only the first copy is used in answers.`, '');
    if (data.onPathNotLocal.length) out.push(`On a site path but not in the scanned code (${data.onPathNotLocal.length}): ${data.onPathNotLocal.slice(0, opts.max).join(', ')}`, '');
    if (data.localOnNoPath.length) out.push(`In the code but on no configured path (${data.localOnNoPath.length}): ${data.localOnNoPath.slice(0, opts.max).join(', ')}. These may be Business Manager, job-only or unused.`, '');
    out.push('## Gaps to respect', ...(data.gaps.length ? data.gaps.map((g) => `- ${g}`) : ['- None detected by this tool.']), ...data.notes.map((n) => `- ${n}`), '');
    return print(out, opts, data);
  }

  if (opts.command === 'sites') {
    if (opts.export) {
      const site = sites.sites.find((s) => s.id === opts.export);
      if (!site) fail(`site not found: ${opts.export}`);
      console.log(site.cartridgePath.join(':'));
      return;
    }
    const shared = hasSites ? sites.sites[0].cartridgePath.filter((c) => sites.sites.every((s) => s.cartridgePath.includes(c))) : [];
    const usage = new Map();
    for (const s of sites.sites) for (const c of s.cartridgePath) usage.set(c, [...(usage.get(c) || []), s.id]);
    const data = {
      source: sites.source,
      sites: sites.sites.map((s) => ({ id: s.id, cartridges: s.cartridgePath.length, cartridgePath: s.cartridgePath, notLocal: s.cartridgePath.filter((c) => !byName.has(c)) })),
      sharedByAll: shared,
      usage: Object.fromEntries([...usage.entries()].sort()),
      notes: sites.notes,
    };
    const out = ['# Sites', '', header, ''];
    for (const s of data.sites) out.push(`- ${s.id}: ${s.cartridges} cartridges${s.notLocal.length ? `, ${s.notLocal.length} not in the scanned code` : ''}`);
    if (hasSites && total > 1) out.push('', `Shared by all ${total} sites (a change here reaches every site): ${shared.join(', ') || 'none'}`);
    out.push(...sites.notes.map((n) => `Note: ${n}`), '');
    return print(out, opts, data);
  }

  if (opts.command === 'resolve') {
    if (opts.route) {
      const [controller, action] = opts.route.split('-');
      if (!controller || !action) fail('--route expects Controller-Action, for example Cart-Show.');
      let results;
      if (hasSites) results = sites.sites.map((s) => ({ site: s.id, ...resolveRoute(s.cartridgePath, byName, controller, action) }));
      else {
        const holders = state.cartridges.filter((c) => c.files.has(`controllers/${controller}.js`) || c.files.has(`pipelines/${controller}.xml`));
        const chain = holders.filter((c) => c.files.has(`controllers/${controller}.js`)).map((c) => ({ cartridge: c.name, file: toPosix(path.relative(c.root, c.files.get(`controllers/${controller}.js`))), ...parseController(c.files.get(`controllers/${controller}.js`), action) }));
        if (!holders.length) results = [{ site: '(no path)', signature: 'x', answer: { controller, action, chain, verdict: 'not found', notes: [`No controllers/${controller}.js or pipelines/${controller}.xml in the scanned cartridges. Check the spelling, or the code may be in a cartridge outside the scanned folders.`] } }];
        else results = [{ site: '(no path)', signature: 'x', answer: { controller, action, chain, verdict: 'precedence unknown', notes: ['Every cartridge that has this controller is listed. Which one runs depends on the site cartridge path, which is not configured.'] } }];
      }
      const groups = groupBySignature(results);
      return print([header, '', ...printRoute(groups, total, `Route ${opts.route}`, hasSites)], opts, { route: opts.route, pathSource: sites.source, groups });
    }
    const rels = opts.template ? templateRels(state, opts.template) : opts.file ? [fileRel(state, opts.file)] : null;
    if (!rels) fail('resolve needs --route, --template or --file.');
    const data = [];
    const out = [header, ''];
    if (opts.template && !rels.length) out.push(`No template named ${opts.template} in the scanned cartridges.`, '');
    for (const rel of rels) {
      let results;
      if (hasSites) results = sites.sites.map((s) => ({ site: s.id, ...resolveFile(s.cartridgePath, byName, rel) }));
      else results = [{ site: '(no path)', signature: 'x', answer: { file: rel, winner: null, lower: state.cartridges.filter((c) => c.files.has(rel)).map((c) => c.name), notes: ['Precedence unknown. Cartridges that contain this file are listed.'] } }];
      const groups = groupBySignature(results);
      data.push({ file: rel, groups });
      out.push(`# cartridge/${rel}`, '');
      for (const g of groups) {
        const a = g.answer;
        out.push(`## ${hasSites ? siteLabel(g, total) : 'Candidates (precedence unknown)'}`);
        out.push(a.winner ? `Wins: ${a.winner.cartridge}  ${a.winner.file}` : hasSites ? 'Wins: none of the scanned cartridges on this path has the file' : `Contained in: ${a.lower.join(', ') || 'no scanned cartridge'}`);
        if (a.winner && a.lower.length) out.push(`Lower copies: ${a.lower.join(', ')}`);
        for (const n of a.notes) out.push(`Note: ${n}`);
        out.push('');
      }
    }
    return print(out, opts, { pathSource: sites.source, results: data });
  }

  if (opts.command === 'hooks') {
    const all = collectHooks(state).filter((h) => !opts.point || h.point.includes(opts.point));
    const points = uniq(all.map((h) => h.point)).sort();
    const data = [];
    const out = [header, ''];
    if (!all.length) out.push(opts.point ? `No registration matches "${opts.point}".` : 'No hook registrations found.', '');
    for (const point of points.slice(0, opts.max)) {
      const regs = all.filter((h) => h.point === point);
      let groups;
      if (hasSites) {
        groups = groupBySignature(sites.sites.map((s) => {
          const ordered = s.cartridgePath.flatMap((n) => regs.filter((r) => r.cartridge === n));
          return { site: s.id, signature: JSON.stringify(ordered.map((r) => [r.cartridge, r.script])), answer: ordered };
        }));
      } else groups = [{ sites: ['(no path)'], answer: regs }];
      data.push({ point, kind: regs[0].kind, groups });
      out.push(`# ${point}  [${regs[0].kind} extension point]`);
      for (const g of groups) {
        out.push(`## ${hasSites ? siteLabel(g, total) : 'Registrations (order unknown)'}`);
        if (!g.answer.length) out.push('No registration on this path.');
        g.answer.forEach((r, i) => out.push(`${i + 1}. ${r.cartridge}  ${r.scriptFile || `${r.script} (script not found next to ${r.registeredIn})`}`));
      }
      out.push(regs[0].kind === 'system'
        ? 'Rule: registrations run in cartridge path order. The first one that returns a value skips the later ones and the system implementation.'
        : 'Rule: every registration of a custom extension point runs, whatever it returns.', '');
    }
    if (points.length > opts.max) out.push(`${points.length - opts.max} more extension points not shown. Use --point to filter.`, '');
    return print(out, opts, { pathSource: sites.source, points: data });
  }

  if (opts.command === 'impact') {
    const fileArg = opts.positional[0];
    if (!fileArg) fail('impact needs a file path.');
    const target = locate(state, fileArg);
    if (!target) fail(`${fileArg} is not inside a scanned cartridge. Pass --root for the folder that contains it.`);
    const data = buildImpact(state, sites, byName, target);
    const out = [`# Impact of changing ${data.file}`, '', `Cartridge: ${data.cartridge}. Repository: ${data.repository}.`, header, ''];
    if (hasSites) {
      out.push(data.sitesIncluding.length
        ? `Sites that include ${data.cartridge}: ${data.sitesIncluding.length} of ${data.sitesConfigured}${data.sitesIncluding.length === data.sitesConfigured && total > 1 ? ' (EVERY configured site)' : ''}.`
        : `${data.cartridge} is on no configured site path. It may be Business Manager, job-only or unused. Confirm before assuming the change has no effect.`);
      for (const g of data.groups) out.push(`- ${g.answer.status}${g.answer.detail ? ` (${g.answer.detail})` : ''}: ${siteLabel(g, 0)}`);
    }
    out.push('', `## What depends on this file (${data.dependents.length} found)`);
    for (const d of data.dependents.slice(0, opts.max)) out.push(`- ${d.cartridge}  ${d.file}${d.line ? `:${d.line}` : ''}  ${d.kind}`);
    if (data.dependents.length > opts.max) out.push(`- ${data.dependents.length - opts.max} more. Use --json or --max.`);
    if (!data.dependents.length) out.push('- None found by static search.');
    out.push('');
    return print(out, opts, data);
  }

  if (opts.command === 'gate') return gateCommand(opts, state, sites, byName);
  if (opts.command === 'audit') return auditCommand(opts, state, sites, byName);
  if (opts.command === 'deps') return depsCommand(opts, state, sites, byName);

  if (opts.command === 'metadata') {
    if (!opts.find) fail('metadata needs --find <id>, for example --find c_giftMessage or --find Product.c_giftMessage.');
    const data = findMetadata(state.roots, opts.find);
    const out = [`# Metadata definitions matching "${opts.find}"`, ''];
    const describe = (d) => `- ${d.kind} ${d.id}${d.kind === 'attribute' ? ` on ${d.objectType || 'an unnamed type'}` : ''} (${d.objectKind || 'unknown kind'})  ${d.file}:${d.line}`;
    if (data.definitions.length) out.push(`Defined ${data.definitions.length} time(s):`, ...data.definitions.slice(0, opts.max).map(describe), '');
    else out.push(`No definition found in ${data.filesRead} metadata XML file(s) in the scanned folders. Do not assume it exists.`, 'It may be defined only on the instance, in a repository that was not scanned, or in a file over 768 KB. Ask the user, or check the instance with the read-only "b2c object-types" commands when a sandbox is available.', '');
    if (data.closeMatches.length) out.push('Same ID with different capitalization (IDs are case sensitive):', ...data.closeMatches.slice(0, opts.max).map(describe), '');
    return print(out, opts, data);
  }

  fail(`unknown command "${opts.command}". Run with --help.`);
}

main();
