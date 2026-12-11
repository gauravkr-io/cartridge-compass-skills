import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMPASS = path.join(ROOT, 'src/compass.mjs');
const TEMPLATES = path.join(ROOT, 'skills/sfcc-team-context/assets');

const put = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'compass-context-'));

/** Runs "compass context ...". Returns the exit status and output instead of throwing. */
function ctx(root, args, input) {
  const r = spawnSync(process.execPath, [COMPASS, 'context', ...args, '--root', root], { encoding: 'utf8', input });
  return { status: r.status, out: r.stdout, err: r.stderr };
}

/** Everything under a folder with its content, to prove a command wrote nothing. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else out[path.relative(dir, full)] = fs.readFileSync(full, 'utf8');
    }
  };
  walk(dir);
  return out;
}

/** Creates the files the skill creates after the developer confirms. */
function createContextFolder(dir, { gitattributes = true } = {}) {
  put(path.join(dir, 'README.md'), fs.readFileSync(path.join(TEMPLATES, 'README.template.md'), 'utf8'));
  put(path.join(dir, 'PROJECT-CONTEXT.md'), fs.readFileSync(path.join(TEMPLATES, 'PROJECT-CONTEXT.template.md'), 'utf8'));
  put(path.join(dir, 'ENGINEERING-LOG.md'), fs.readFileSync(path.join(TEMPLATES, 'ENGINEERING-LOG.template.md'), 'utf8'));
  put(path.join(dir, '.context-config.json'), fs.readFileSync(path.join(TEMPLATES, 'context-config.template.json'), 'utf8'));
  if (gitattributes) put(path.join(dir, '.gitattributes'), fs.readFileSync(path.join(TEMPLATES, 'gitattributes.template'), 'utf8'));
}

const ENTRY = (over = {}) => {
  const f = { date: '2026-12-11', ticket: 'CC-1042', title: 'Payment retry handling', developer: 'Gaurav', status: 'Completed', why: 'Duplicate payment attempts happened when a customer retried.', what: 'The payment service checks the transaction state before starting another attempt.', impact: 'Payment service and the checkout flow.', ...over };
  const lines = [`### ${f.date} | ${f.ticket} | ${f.title}`];
  for (const k of ['developer', 'status', 'scope', 'why', 'what', 'impact', 'keep', 'related', 'supersedes']) if (f[k]) lines.push(`- ${k[0].toUpperCase()}${k.slice(1)}: ${f[k]}`);
  return `${lines.join('\n')}\n`;
};

/** A workspace with two repositories and a shared context folder inside the first. */
function enabledWorkspace({ developer = 'Gaurav', gitattributes = true } = {}) {
  const root = tmp();
  put(path.join(root, 'storefront/.git/HEAD'), 'ref: refs/heads/main\n');
  put(path.join(root, 'integrations/.git/HEAD'), 'ref: refs/heads/main\n');
  createContextFolder(path.join(root, 'storefront/AI-context'), { gitattributes });
  put(path.join(root, 'compass.context.local.json'), JSON.stringify({ enabled: true, path: 'storefront/AI-context', ...(developer ? { developer } : {}) }));
  return root;
}

const logFile = (root) => path.join(root, 'storefront/AI-context/ENGINEERING-LOG.md');
const addEntry = (root, text) => fs.appendFileSync(logFile(root), `\n${text}`);

test('A: with no context folder, discovery reports none and creates nothing', () => {
  const root = tmp();
  put(path.join(root, 'storefront/.git/HEAD'), 'ref: refs/heads/main\n');
  const before = snapshot(root);
  const found = ctx(root, ['discover']);
  assert.match(found.out, /None found/);
  assert.match(ctx(root, ['status']).out, /not enabled/);
  assert.deepEqual(snapshot(root), before);
});

test('B: an existing folder in another format is reported with facts and never marked reusable as is', () => {
  const root = tmp();
  put(path.join(root, 'storefront/.git/HEAD'), 'ref: refs/heads/main\n');
  put(path.join(root, 'storefront/AI-context/sprint-12.md'), '# Sprint 12\n\nJIRA ticket CC-100, upgrade planning.\n');
  put(path.join(root, 'storefront/AI-context/ENGINEERING-LOG.md'), '# Our own log\n\nfree text\n');
  const out = ctx(root, ['discover']).out;
  assert.match(out, /storefront\/AI-context\s+\[other format\]/);
  assert.match(out, /Topics seen: .*sprint notes/);
  assert.match(out, /Already present here: ENGINEERING-LOG\.md\. Never overwrite/);
  assert.match(out, /Ask the developer before writing/);
  assert.doesNotMatch(out, /Cartridge Compass format/);
});

test('C: several candidate folders are all listed, and an enabled setup without a path says it is ambiguous', () => {
  const root = tmp();
  put(path.join(root, 'storefront/.git/HEAD'), 'ref: refs/heads/main\n');
  createContextFolder(path.join(root, 'storefront/AI-context'));
  createContextFolder(path.join(root, 'integrations/team-context'));
  put(path.join(root, 'storefront/docs/adr/0001.md'), '# ADR 1\n\nDecision about architecture.\n');
  const out = ctx(root, ['discover']).out;
  for (const name of ['storefront/AI-context', 'integrations/team-context', 'storefront/docs/adr']) assert.ok(out.includes(name), name);
  assert.match(out, /decision records/);
  put(path.join(root, 'compass.context.local.json'), JSON.stringify({ enabled: true, developer: 'Gaurav' }));
  const status = ctx(root, ['status']).out;
  assert.match(status, /not enabled \(several context folders found, set "path"\)/);
});

test('D and E: the folder comes from a repository path or a custom path, and a folder outside Git is flagged', () => {
  const root = enabledWorkspace();
  assert.match(ctx(root, ['status']).out, /Folder: .*storefront\/AI-context  \(repository storefront\)/);
  const outside = tmp();
  createContextFolder(path.join(outside, 'shared'));
  put(path.join(root, 'compass.context.local.json'), JSON.stringify({ enabled: true, path: path.join(outside, 'shared'), developer: 'Gaurav' }));
  const status = ctx(root, ['status']).out;
  assert.match(status, /not inside a Git repository/);
  assert.match(status, /Do not run git init/);
});

test('F: without a developer name the status says to ask and never to invent one', () => {
  const root = enabledWorkspace({ developer: null });
  const out = ctx(root, ['status']).out;
  assert.match(out, /Developer: not set/);
  assert.match(out, /Ask the developer .* Never invent a name/);
});

test('F: a placeholder or AI developer name is rejected', () => {
  const root = enabledWorkspace();
  for (const developer of ['[Developer Name]', 'unknown', 'Claude']) {
    const r = ctx(root, ['check', '--entry', '-'], ENTRY({ developer }));
    assert.equal(r.status, 1, developer);
    assert.match(r.out, /Developer (is a placeholder|must be the person)/, developer);
  }
});

test('G: no command writes anything, so a rejected proposal leaves the context unchanged', () => {
  const root = enabledWorkspace();
  addEntry(root, ENTRY());
  const before = snapshot(root);
  for (const args of [['status'], ['list'], ['find', 'payment'], ['check'], ['discover']]) ctx(root, args);
  ctx(root, ['check', '--entry', '-'], ENTRY({ ticket: 'CC-2000', title: 'Something else' }));
  assert.deepEqual(snapshot(root), before);
});

test('H: an approved entry validates, is indexed and is found by ticket, keyword and component', () => {
  const root = enabledWorkspace();
  const draft = ENTRY({ scope: 'storefront, int_payment', keep: 'The state check must stay before any retry.' });
  assert.equal(ctx(root, ['check', '--entry', '-'], draft).status, 0);
  addEntry(root, draft);
  assert.equal(ctx(root, ['check']).status, 0);
  assert.match(ctx(root, ['list']).out, /2026-12-11 \| CC-1042 \| Payment retry handling \| Gaurav \| Completed/);
  for (const term of ['cc-1042', 'retry', 'int_payment']) assert.match(ctx(root, ['find', term]).out, /Payment retry handling/, term);
  assert.match(ctx(root, ['find', 'unrelated', 'term']).out, /No matching entries/);
});

test('I: the same ticket from another developer is a warning that points to an update', () => {
  const root = enabledWorkspace();
  addEntry(root, ENTRY());
  const r = ctx(root, ['check', '--entry', '-'], ENTRY({ developer: 'Priya', title: 'Retry follow-up', why: 'Saved cards also retried.', what: 'Same check in the saved card flow.' }));
  assert.equal(r.status, 0);
  assert.match(r.out, /CC-1042 is already recorded[\s\S]*Related:[\s\S]*Supersedes:/);
});

test('J: an identical entry is an error and a near copy is a warning', () => {
  const root = enabledWorkspace();
  addEntry(root, ENTRY());
  const same = ctx(root, ['check', '--entry', '-'], ENTRY());
  assert.equal(same.status, 1);
  assert.match(same.out, /same entry already exists/);
  const near = ctx(root, ['check', '--entry', '-'], ENTRY({ ticket: 'CC-1099', title: 'Payment retry handling again', date: '2026-12-12' }));
  assert.equal(near.status, 0);
  assert.match(near.out, /Possible duplicate/);
});

test('K: two developers appending at once merge without a conflict and nothing is lost', (t) => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('git is not installed');
  const repo = tmp();
  const git = (...args) => execFileSync('git', ['-c', 'user.email=a@example.com', '-c', 'user.name=Test', ...args], { cwd: repo, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  createContextFolder(path.join(repo, 'AI-context'));
  git('add', '-A');
  git('commit', '-qm', 'base');
  const log = path.join(repo, 'AI-context/ENGINEERING-LOG.md');
  git('switch', '-q', '-c', 'dev-a');
  fs.appendFileSync(log, `\n${ENTRY({ ticket: 'CC-1', title: 'Work by A', developer: 'A', why: 'a reason', what: 'a change' })}`);
  git('commit', '-qam', 'a');
  git('switch', '-q', 'main');
  git('switch', '-q', '-c', 'dev-b');
  fs.appendFileSync(log, `\n${ENTRY({ ticket: 'CC-2', title: 'Work by B', developer: 'B', why: 'b reason', what: 'b change' })}`);
  git('commit', '-qam', 'b');
  git('merge', '-q', 'dev-a');
  const merged = fs.readFileSync(log, 'utf8');
  assert.match(merged, /CC-1 \| Work by A/);
  assert.match(merged, /CC-2 \| Work by B/);
  assert.doesNotMatch(merged, /^(<<<<<<<|>>>>>>>)/m);
  const r = ctx(repo, ['check', '--context', path.join(repo, 'AI-context')]);
  assert.equal(r.status, 0, r.out);
  assert.equal((ctx(repo, ['list', '--context', path.join(repo, 'AI-context')]).out.match(/CC-/g) || []).length, 2);
});

test('K: a log without the merge rule is flagged, and conflict markers and duplicates are errors', () => {
  const root = enabledWorkspace({ gitattributes: false });
  assert.match(ctx(root, ['status']).out, /not set to merge=union/);
  addEntry(root, ENTRY());
  addEntry(root, ENTRY());
  fs.appendFileSync(path.join(root, 'storefront/AI-context/PROJECT-CONTEXT.md'), '\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> branch\n');
  const r = ctx(root, ['check']);
  assert.equal(r.status, 1);
  assert.match(r.out, /Duplicate entry/);
  assert.match(r.out, /PROJECT-CONTEXT\.md has merge conflict markers\. Resolve with the developer/);
});

test('L: work that is not completed is never accepted as an entry', () => {
  const root = enabledWorkspace();
  for (const status of ['In progress', 'Abandoned', 'Failed']) {
    const r = ctx(root, ['check', '--entry', '-'], ENTRY({ status }));
    assert.equal(r.status, 1, status);
    assert.match(r.out, /Only completed work is recorded/);
  }
});

test('M: when team context is off, every subcommand is quiet and exits 0, and other commands are unchanged', () => {
  const root = enabledWorkspace();
  const overviewOn = execFileSync(process.execPath, [COMPASS, 'overview', '--root', root, '--json'], { encoding: 'utf8' });
  put(path.join(root, 'compass.context.local.json'), JSON.stringify({ enabled: false, path: 'storefront/AI-context', developer: 'Gaurav' }));
  for (const args of [['status'], ['list'], ['find', 'payment'], ['check']]) {
    const r = ctx(root, args);
    assert.equal(r.status, 0, args.join(' '));
    assert.match(r.out, /Team context is not enabled/);
  }
  fs.rmSync(path.join(root, 'compass.context.local.json'));
  fs.rmSync(path.join(root, 'storefront/AI-context'), { recursive: true });
  const overviewOff = execFileSync(process.execPath, [COMPASS, 'overview', '--root', root, '--json'], { encoding: 'utf8' });
  assert.equal(overviewOn, overviewOff, 'overview output does not depend on team context');
});

test('N: unrelated documents in a folder are reported as facts and are not treated as context', () => {
  const root = tmp();
  put(path.join(root, 'repo/.git/HEAD'), 'ref: refs/heads/main\n');
  put(path.join(root, 'repo/context/onboarding.md'), '# Onboarding\n\nHow to get a laptop.\n');
  const out = ctx(root, ['discover']).out;
  assert.match(out, /repo\/context\s+\[other format\]/);
  assert.match(out, /Topics seen: none recognized/);
  const r = ctx(root, ['check', '--context', path.join(root, 'repo/context')]);
  assert.match(r.out, /No \.context-config\.json/);
  assert.equal(r.status, 0);
});

test('O: a newer format is read only and an older one asks for an approved migration', () => {
  const root = enabledWorkspace();
  const config = path.join(root, 'storefront/AI-context/.context-config.json');
  const base = JSON.parse(fs.readFileSync(config, 'utf8'));
  fs.writeFileSync(config, JSON.stringify({ ...base, version: 2 }));
  const newer = ctx(root, ['status']);
  assert.match(newer.out, /newer than this tool supports/);
  assert.match(newer.out, /do not write/);
  assert.equal(JSON.parse(ctx(root, ['status', '--json']).out).writable, false);
  assert.equal(ctx(root, ['check']).status, 1);
  fs.writeFileSync(config, JSON.stringify({ ...base, version: 0 }));
  const older = ctx(root, ['status']).out;
  assert.match(older, /Migrating needs the developer's approval/);
  assert.equal(JSON.parse(ctx(root, ['status', '--json']).out).writable, true);
});

test('secrets are errors and personal data is a warning, in a proposal and in the files', () => {
  const root = enabledWorkspace();
  const secret = ctx(root, ['check', '--entry', '-'], ENTRY({ why: 'The client secret = a1b2c3d4e5f6 was rotated.' }));
  assert.equal(secret.status, 1);
  assert.match(secret.out, /credential assignment/);
  const key = ctx(root, ['check', '--entry', '-'], ENTRY({ why: '-----BEGIN RSA PRIVATE KEY-----' }));
  assert.match(key.out, /a private key/);
  const mail = ctx(root, ['check', '--entry', '-'], ENTRY({ what: 'Ask jane.doe@example.com for the export.' }));
  assert.equal(mail.status, 0);
  assert.match(mail.out, /an email address/);
  const ok = ctx(root, ['check', '--entry', '-'], ENTRY({ why: 'Token refresh must run before the session expires, see commit 3f2a9c1b7d4e5f60718293a4b5c6d7e8f9012345.' }));
  assert.equal(ok.status, 0, ok.out);
  fs.appendFileSync(path.join(root, 'storefront/AI-context/PROJECT-CONTEXT.md'), '\npassword: Sup3rSecret99\n');
  const filed = ctx(root, ['check']);
  assert.equal(filed.status, 1);
  assert.match(filed.out, /PROJECT-CONTEXT\.md:\d+ .*credential assignment/);
});

test('an entry must be one short, well formed entry without code blocks', () => {
  const root = enabledWorkspace();
  assert.match(ctx(root, ['check', '--entry', '-'], 'just some text\n').out, /exactly one entry/);
  assert.match(ctx(root, ['check', '--entry', '-'], `${ENTRY()}\n${ENTRY({ ticket: 'CC-1', title: 'Two' })}`).out, /exactly one entry/);
  assert.match(ctx(root, ['check', '--entry', '-'], ENTRY({ why: 'ok' }).replace('- What:', '- Missing:')).out, /Missing "- What:" line/);
  assert.match(ctx(root, ['check', '--entry', '-'], `${ENTRY()}\`\`\`js\nvar x = 1\n\`\`\`\n`).out, /code block/);
  const long = `${ENTRY()}${Array.from({ length: 30 }, (_, i) => `  continuation ${i}\n`).join('')}`;
  assert.equal(ctx(root, ['check', '--entry', '-'], long).status, 1);
});

test('a superseded entry is marked in searches and an old entry says it is old', () => {
  const root = enabledWorkspace();
  addEntry(root, ENTRY({ ticket: 'CC-0900', title: 'Card token storage', date: '2024-01-10', developer: 'Priya', why: 'Tokens sat in a custom attribute.', what: 'Stored in a custom attribute.' }));
  addEntry(root, ENTRY({ ticket: 'CC-0950', title: 'Card token vault', date: '2026-02-01', developer: 'Priya', why: 'Tokens moved out of the attribute.', what: 'Moved to the vault.', supersedes: 'CC-0900' }));
  const out = ctx(root, ['find', 'token']).out;
  assert.match(out, /\[superseded by CC-0950\]/);
  assert.match(out, /months old, verify against the code/);
});

test('config file names cannot point outside the folder', () => {
  const root = enabledWorkspace();
  const config = path.join(root, 'storefront/AI-context/.context-config.json');
  const base = JSON.parse(fs.readFileSync(config, 'utf8'));
  fs.writeFileSync(config, JSON.stringify({ ...base, logFile: '../../secret.md', projectFile: '/etc/passwd' }));
  put(path.join(root, 'secret.md'), '### 2026-12-11 | X-1 | Outside\n- Developer: X\n');
  const out = ctx(root, ['list']).out;
  assert.doesNotMatch(out, /Outside/);
});

test('the settings file is flagged when it could be committed', () => {
  const root = enabledWorkspace();
  put(path.join(root, '.git/HEAD'), 'ref: refs/heads/main\n');
  assert.match(ctx(root, ['status']).out, /compass\.context\.local\.json holds the developer's name and may be committed/);
  put(path.join(root, '.gitignore'), 'compass.context.local.json\n');
  assert.doesNotMatch(ctx(root, ['status']).out, /may be committed/);
});

test('the templates the skill ships form a folder that passes its own check', () => {
  const root = enabledWorkspace();
  const r = ctx(root, ['check']);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /0 error\(s\), 0 warning\(s\)/);
});

test('a log saved with Windows line endings is read the same way', () => {
  const root = enabledWorkspace();
  fs.appendFileSync(logFile(root), `\n${ENTRY()}`.replace(/\n/g, '\r\n'));
  assert.match(ctx(root, ['list']).out, /CC-1042 \| Payment retry handling \| Gaurav \| Completed/);
  assert.equal(ctx(root, ['check']).status, 0);
});

// ---- commit history double check ----

const hasGit = spawnSync('git', ['--version']).status === 0;

/** A real repository where each commit has its own author. Returns the folder. */
function repoWithHistory(commits, { dir = tmp() } = {}) {
  const git = (env, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ...env } });
  git({}, 'init', '-q', '-b', 'main');
  commits.forEach(({ author, message, file }, i) => {
    put(path.join(dir, file || `src/file${i}.js`), `// ${i}\n`);
    git({}, 'add', '-A');
    const env = { GIT_AUTHOR_NAME: author, GIT_AUTHOR_EMAIL: `${author.replace(/\W/g, '').toLowerCase()}@private.example`, GIT_COMMITTER_NAME: author, GIT_COMMITTER_EMAIL: `${author.replace(/\W/g, '').toLowerCase()}@private.example` };
    git(env, 'commit', '-q', '-m', message);
  });
  return dir;
}

test('history: the entry name is checked against commits that mention its ticket', (t) => {
  if (!hasGit) return t.skip('git is not installed');
  const repo = repoWithHistory([{ author: 'gauravk-io', message: 'CC-1042 check state before retry' }, { author: 'Priya S', message: 'CC-0950 move tokens' }]);
  const same = ctx(repo, ['check', '--entry', '-'], ENTRY({ developer: 'Gaurav' }));
  assert.equal(same.status, 0, same.out);
  assert.doesNotMatch(same.out, /Commits that mention/);
  const other = ctx(repo, ['check', '--entry', '-'], ENTRY({ developer: 'Priya' }));
  assert.equal(other.status, 0);
  assert.match(other.out, /WARN .*Commits that mention CC-1042 are by gauravk-io, and none matches Priya\. Ask the developer who did the work/);
  assert.match(ctx(repo, ['check', '--entry', '-'], ENTRY({ developer: 'Gaurav, Priya' })).out, /none matches Priya/);
  assert.doesNotMatch(ctx(repo, ['check', '--entry', '-'], ENTRY({ developer: 'Gaurav and gauravk-io' })).out, /none matches/);
});

test('history: no commit for the ticket, no ticket and no repository are notes and never block', (t) => {
  if (!hasGit) return t.skip('git is not installed');
  const repo = repoWithHistory([{ author: 'gauravk-io', message: 'unrelated work' }]);
  const none = ctx(repo, ['check', '--entry', '-'], ENTRY());
  assert.equal(none.status, 0);
  assert.match(none.out, /NOTE .*No commit mentions CC-1042 yet/);
  assert.match(none.out, /0 error\(s\), 0 warning\(s\)/);
  assert.match(ctx(repo, ['check', '--entry', '-'], ENTRY({ ticket: 'no-ticket' })).out, /NOTE .*no ticket to search commit history/);
  const bare = tmp();
  const outside = ctx(bare, ['check', '--entry', '-'], ENTRY());
  assert.equal(outside.status, 0);
  assert.match(outside.out, /NOTE .*No Git repository was found/);
});

test('history: authors reports who committed, matches a display name to a handle, and never prints emails', (t) => {
  if (!hasGit) return t.skip('git is not installed');
  const repo = repoWithHistory([
    { author: 'gauravk-io', message: 'CC-1042 first part', file: 'src/payment.js' },
    { author: 'gauravk-io', message: 'CC-1042 second part', file: 'src/payment.js' },
    { author: 'Priya S', message: 'CC-1042 review fixes', file: 'src/payment.js' },
    { author: 'Marco', message: 'CC-7 other work', file: 'src/other.js' },
  ]);
  put(path.join(repo, 'compass.context.local.json'), JSON.stringify({ enabled: false, developer: 'Gaurav' }));
  const byTicket = ctx(repo, ['authors', '--ticket', 'CC-1042']);
  assert.match(byTicket.out, /gauravk-io: 2 commit\(s\)/);
  assert.match(byTicket.out, /Priya S: 1 commit\(s\)/);
  assert.doesNotMatch(byTicket.out, /Marco/);
  assert.match(byTicket.out, /Verdict: matches/);
  assert.match(byTicket.out, /Never name someone from history alone/);
  assert.doesNotMatch(byTicket.out, /@private\.example/);
  const byPath = ctx(repo, ['authors', '--paths', 'src/other.js']);
  assert.match(byPath.out, /Marco: 1 commit/);
  assert.match(byPath.out, /Verdict: differs/);
  assert.equal(JSON.parse(ctx(repo, ['authors', '--ticket', 'CC-1042', '--json']).out).verdict, 'matches');
  assert.match(ctx(repo, ['authors', '--ticket', 'CC-9999']).out, /Verdict: no matching commits/);
});

test('history: uncommitted work is reported, the local git name is only offered, and nothing is written', (t) => {
  if (!hasGit) return t.skip('git is not installed');
  const repo = repoWithHistory([{ author: 'gauravk-io', message: 'CC-1 start' }]);
  execFileSync('git', ['config', 'user.name', 'Local Name'], { cwd: repo });
  put(path.join(repo, 'src/new.js'), '// work in progress\n');
  const before = snapshot(repo);
  const out = ctx(repo, ['authors', '--ticket', 'CC-1']).out;
  assert.match(out, /Uncommitted changes: 1 file\(s\)/);
  assert.match(out, /Local Git identity: Local Name  \(offer it only/);
  assert.match(out, /Verdict: no configured name/);
  ctx(repo, ['check', '--entry', '-'], ENTRY({ ticket: 'CC-1' }));
  assert.deepEqual(snapshot(repo), before, 'reading history does not touch the repository, including the index');
});

test('history: a folder with no repository says so and exits 0', () => {
  const bare = tmp();
  const r = ctx(bare, ['authors', '--ticket', 'CC-1']);
  assert.equal(r.status, 0);
  assert.match(r.out, /No Git repository found/);
  assert.match(r.out, /Verdict: no history/);
});
