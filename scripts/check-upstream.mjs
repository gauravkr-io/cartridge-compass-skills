#!/usr/bin/env node
/**
 * Compares the latest @salesforce/b2c-cli release with the version recorded in
 * docs/UPSTREAM.md. Needs network access, so it is not part of `npm run check`.
 * Exit codes: 0 up to date, 1 upstream is newer, 2 could not check.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELEASES = 'https://api.github.com/repos/SalesforceCommerceCloud/b2c-developer-tooling/releases?per_page=30';

const parse = (v) => v.split('.').map((n) => Number(n));
const isNewer = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

const doc = fs.readFileSync(path.join(ROOT, 'docs/UPSTREAM.md'), 'utf8');
const recorded = doc.match(/`@salesforce\/b2c-cli`\s*\|\s*(\d+\.\d+\.\d+)/);
if (!recorded) {
  console.error('check-upstream: docs/UPSTREAM.md has no @salesforce/b2c-cli version row.');
  process.exit(2);
}

let releases;
try {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'cartridge-compass-skills-check' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(RELEASES, { headers });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  releases = await res.json();
} catch (err) {
  console.error(`check-upstream: could not read releases (${err.message}).`);
  process.exit(2);
}

const versions = releases
  .map((r) => r.tag_name.match(/^@salesforce\/b2c-cli@(\d+\.\d+\.\d+)$/))
  .filter(Boolean)
  .map((m) => m[1]);
if (!versions.length) {
  console.error('check-upstream: no @salesforce/b2c-cli release found in the latest 30 releases.');
  process.exit(2);
}
const latest = versions.reduce((a, b) => (isNewer(b, a) ? b : a));

if (isNewer(latest, recorded[1])) {
  console.log(`Upstream is newer: b2c-cli ${latest} is published, the skills were checked against ${recorded[1]}.`);
  console.log('Read the release notes, re-check the items in docs/UPSTREAM.md, then update it.');
  process.exit(1);
}
console.log(`Up to date: b2c-cli ${latest}, recorded ${recorded[1]}.`);
