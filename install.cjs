#!/usr/bin/env node
/**
 * Entry point for the installer.
 *
 * This file is plain CommonJS on purpose. Old Node.js versions cannot load
 * install.mjs and fail with a confusing ERR_REQUIRE_ESM error. Checking the
 * version here lets us say what is actually wrong.
 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 18 || (major === 18 && minor < 17)) {
  console.error(`install: Node.js 18.17 or newer is required. You have ${process.versions.node}.`);
  console.error('Download the LTS version from https://nodejs.org, reopen your terminal, and run this again.');
  process.exit(1);
}

// import() through a string keeps this file parseable by very old Node versions.
const loadModule = new Function('url', 'return import(url)');
loadModule(pathToFileURL(path.join(__dirname, 'install.mjs')).href).catch((err) => {
  console.error(err);
  process.exit(1);
});
