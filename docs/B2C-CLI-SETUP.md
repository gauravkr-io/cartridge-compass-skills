# B2C CLI and MCP setup guide

How to install, configure and use the official Salesforce B2C CLI (`b2c`) and the B2C MCP tools. Guide date: 21 December 2026.

**This setup is optional.** With it, your agent reads site IDs and cartridge paths directly from the instance, and you do not need to maintain `compass.sites.json`. Without it, follow the manual setup in [SETUP.md step 6](../SETUP.md#6-site-cartridge-paths-optional-strongly-recommended-for-multi-site-projects).

All values here are placeholders. The example sandbox is `abcd_001`. Replace it with yours.

## Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Install the CLI](#install-the-cli)
- [How the pieces fit](#how-the-pieces-fit)
- [Step 1: Get an Account Manager API client](#step-1-get-an-account-manager-api-client)
- [Step 2: Create .env in the project root](#step-2-create-env-in-the-project-root)
- [Step 3: Clean up dw.json](#step-3-clean-up-dwjson)
- [Step 4: Verify the setup](#step-4-verify-the-setup)
- [Step 5: Use the CLI and MCP tools](#step-5-use-the-cli-and-mcp-tools)
- [Step 6: Upload code from VS Code](#step-6-upload-code-from-vs-code)
- [Use the CLI with Cartridge Compass](#use-the-cli-with-cartridge-compass)
- [Troubleshooting](#troubleshooting)
- [Security checklist](#security-checklist)
- [Sources](#sources)

## Overview

Request one Account Manager API client, store its credentials in `.env`, trim `dw.json`, then verify.

This guide configures B2C CLI and MCP tooling on the development sandbox only. It covers jobs, code versions, sites and cartridge paths, catalogs, Business Manager users and roles, SCAPI schemas and custom APIs, eCDN and Managed Runtime.

| Item | Value |
|---|---|
| Sandbox | `abcd_001` |
| Hostname | `abcd-001.dx.commercecloud.salesforce.com` |
| Organization | Example Org (`<org-id>`) |
| Auth method | OAuth client credentials (`client_secret_basic`) |
| Config files | `.env` (secrets) and `dw.json` (instance settings) |
| Tools covered | `b2c` CLI, B2C MCP tools in Claude, Prophet (VS Code) |

## Prerequisites

- Access to an Example Org Account Manager admin who can create API clients
- Node.js 22.19 or newer, and the `b2c` CLI installed and working in your terminal (next section)
- A project folder that holds `dw.json` (called `<project-root>` in this guide)
- Your sandbox WebDAV password or access key

## Install the CLI

```bash
node --version
npm install -g @salesforce/b2c-cli
b2c --version
```

The CLI runs on macOS, Linux and Windows. The Cartridge Compass skills themselves need only Node.js 18.17.

## How the pieces fit

Each tool reads a different set of files, so keep secrets in `.env` and instance settings in `dw.json`. When both define a value, `.env` wins.

| Tool | Reads | Used for |
|---|---|---|
| `b2c` CLI (terminal or Claude) | `.env` and `dw.json` (`.env` wins) | Jobs, sites, code versions, catalogs, auth tokens |
| B2C MCP tools in Claude | `.env` and `dw.json` | The same operations, called by Claude |
| Prophet (VS Code upload) | `dw.json` only | Uploading cartridge code over WebDAV |

| Credential | Lives in | Purpose |
|---|---|---|
| Account Manager API client ID and secret | `.env` | CLI and MCP: Admin-style APIs (jobs, sites, code versions) |
| SLAS shopper client ID and secret | `.env` | Shopper APIs only |
| WebDAV username and password | `dw.json` | Prophet code upload |

## Step 1: Get an Account Manager API client

Ask your Example Org Account Manager admin to create one API client with the settings below. You receive a client ID and a client secret.

### Client settings

| Setting | Value |
|---|---|
| Display name | `Your-Name abcd_001 CLI` |
| Organization | Example Org (`<org-id>`) |
| Password (client secret) | Alphanumeric characters only, 12 to 128 characters. Set by the admin and shared securely, or provided by the requester |
| Token endpoint auth method | `client_secret_basic` |
| Access token format | JWT |
| Redirect URIs | None |
| Status | Enabled / Active |

### Role

| Role | Tenant filter |
|---|---|
| Salesforce Commerce API (`SALESFORCE_COMMERCE_API`) | `abcd_001` |

The tenant filter is the sandbox tenant ID: a four-character realm ID, an underscore, then the instance ID (for example `abcd_001`). Several tenants are comma-separated. The role without a matching tenant filter does not grant access to the sandbox.

### Rules from Salesforce for this client

- Use one client per API framework: a client with the Salesforce Commerce API role cannot also be used for OCAPI.
- Do not add shopper (SLAS) scopes to the Account Manager client. Shopper credentials stay in the separate SLAS client.
- The Salesforce Commerce API role can be assigned to API clients only, not to user accounts.

### Default scopes and allowed scopes

An API client has two scope lists. The CLI requests the `sfcc.*` scopes by name, so they belong in **Allowed Scopes**. Salesforce corrected its guidance on this in CLI 2.19.0. A client that already has them in both lists keeps working, because they are in Allowed Scopes too.

**Default Scopes**, for identity and tenant filtering:

```text
mail roles tenantFilter openid profile
```

**Allowed Scopes**, depending on what you use:

| Scope | Covers |
|---|---|
| `sfcc.jobs.rw` | Jobs |
| `sfcc.scripts.rw` | Scripts (code versions) |
| `sfcc.sites.rw` | Sites and cartridge paths |
| `sfcc.users.rw`, `sfcc.roles.rw` | Business Manager users and roles |
| `sfcc.catalogs.rw` | Catalogs |
| `sfcc.scapi-schemas` | SCAPI schemas |
| `sfcc.custom-apis` | Custom APIs |
| `sfcc.cdn-zones.rw` | eCDN |
| `sfcc.storefront.storefronts.rw`, `sfcc.storefront.environments.rw`, `sfcc.storefront.deployments.rw` | Managed Runtime |

Copy-paste string for Allowed Scopes:

```text
sfcc.jobs.rw sfcc.scripts.rw sfcc.sites.rw sfcc.users.rw sfcc.roles.rw sfcc.catalogs.rw sfcc.scapi-schemas sfcc.custom-apis sfcc.cdn-zones.rw sfcc.storefront.storefronts.rw sfcc.storefront.environments.rw sfcc.storefront.deployments.rw
```

**Only reading sites and cartridge paths?** Then ask for less. With the same Default Scopes, this one Allowed Scope is all Cartridge Compass needs, and it cannot change anything:

```text
sfcc.sites
```

`b2c <command> --help` lists the scopes a command needs under REQUIRED SCOPES.

## Step 2: Create .env in the project root

Create `<project-root>/.env` and paste in the credentials from Step 1.

```bash
# Account Manager API client (jobs, sites, code versions, ...)
SFCC_CLIENT_ID=<client-id>
SFCC_CLIENT_SECRET=<client-secret>

# SLAS shopper client (Shopper APIs only)
SFCC_SLAS_CLIENT_ID=<slas-client-id>
SFCC_SLAS_CLIENT_SECRET=<slas-client-secret>
```

Restrict the file to your user (macOS and Linux):

```bash
cd "<project-root>"
chmod 600 .env
```

> **Warning:** do not add `SFCC_SERVER` to `.env`. If it differs from the hostname in `dw.json`, the CLI ignores the connection settings in `dw.json`.

## Step 3: Clean up dw.json

Keep only the fields below in `<project-root>/dw.json`.

```json
{
  "hostname": "abcd-001.dx.commercecloud.salesforce.com",
  "code-version": "development",
  "username": "<your-email>",
  "password": "<webdav-password-or-access-key>",
  "short-code": "<short-code>",
  "tenant-id": "abcd_001"
}
```

- Remove `clientId` and `clientSecret`. They now live in `.env`.
- Keep `username` and `password`. Prophet uses them to upload code from VS Code.
- A `safety` setting may stay as well. See [SETUP.md step 8](../SETUP.md#8-salesforce-b2c-cli-optional).

## Step 4: Verify the setup

Run these from the project root. Each command should succeed before you move on.

```bash
cd "<project-root>"

b2c setup inspect   # clientId should come from .env, auth method = client-credentials
b2c auth token      # should return a token, not "invalid_client"
b2c sites list      # read-only call that confirms API access works
```

| Command | Expected result |
|---|---|
| `b2c setup inspect` | Client ID sourced from `.env`, and the auth method is client-credentials |
| `b2c auth token` | A token is returned (no `invalid_client` error) |
| `b2c sites list` | The sandbox sites are listed |

`b2c auth token` only proves that the client ID and secret are valid. `b2c sites list` is the real test because it also needs the role and tenant filter from Step 1.

Run `b2c auth token` in your own terminal, not through an agent. It prints a working token.

### If b2c sites list fails with invalid_scope

Typical output when the role is missing:

```text
400 invalid_scope: Unknown/invalid tenant scope:
SALESFORCE_COMMERCE_API:abcd_001
```

Account Manager accepted the client ID and secret, but the client has no Salesforce Commerce API role for tenant `abcd_001`. Your `tenant-id` in `dw.json` is not the cause. The fix is on the client in Account Manager:

1. Open the client in Account Manager (API Client, then the client) and go to **Roles**.
2. Make sure **Salesforce Commerce API** is listed. If not, click **Add** and select it.
3. Click the filter button next to the role, select the organization, select the sandbox hostname (or All Sandboxes), then click **Add**.
4. Confirm the sandbox's realm belongs to the same organization as the client.
5. Save the client, then re-run `b2c auth token` and `b2c sites list`.

To check what the client currently holds, run this as a user who can read API clients (it opens a browser login):

```bash
b2c am clients get <client-id> --expand organizations,roles --json --user-auth
```

The output should show the `SALESFORCE_COMMERCE_API` role with the tenant filter `SALESFORCE_COMMERCE_API:abcd_001`. An admin can also set it from the terminal. Run `b2c am clients update --help` first and make sure the role list you pass includes every role the client needs:

```bash
b2c am clients update <client-id> \
  --roles SALESFORCE_COMMERCE_API \
  --role-tenant-filter "SALESFORCE_COMMERCE_API:abcd_001"
```

## Step 5: Use the CLI and MCP tools

Always run `b2c` from the project root, where it finds `.env` and `dw.json`.

```bash
cd "<project-root>"
b2c job run ProcessEmailQueue
```

To run from another folder, point to both files explicitly:

```bash
b2c job run ProcessEmailQueue \
  --dotenv-file "<project-root>/.env" \
  --config "<project-root>/dw.json"
```

`ProcessEmailQueue` is an example job ID. Running a job changes the instance, so an agent that uses these skills asks you first.

The B2C MCP tools in Claude read the same `.env` and `dw.json`, so no extra setup is needed once Step 4 passes.

## Step 6: Upload code from VS Code

Nothing changes. Prophet keeps uploading with the `hostname`, `code-version`, `username` and `password` from `dw.json`.

## Use the CLI with Cartridge Compass

Once `b2c sites list` works, start an agent session in the project root and ask: *"Orient yourself in this SFCC project. Get the cartridge paths with the B2C CLI."*

The agent runs two read-only commands and gives the result to `compass.mjs`:

```bash
b2c sites list --json
b2c sites cartridges list --site-id Shop_US --json
```

- **You do not write or maintain `compass.sites.json`.** The agent keeps the paths in a temporary file outside your project and passes it with `--sites`.
- **`compass.mjs` itself never contacts an instance.** If you run it by hand, give it a path: `resolve --route Cart-Show --path "<path from the CLI>"`.
- **The paths belong to the instance in `dw.json`.** A sandbox can differ from production.
- **An existing `compass.sites.json` still works.** The agent uses it first. Delete it, or ask for the CLI, when the instance should be the source.
- **A build server** has no agent, so `compass.mjs` in a pipeline still needs a committed `compass.sites.json` or `site.xml` to name sites.

## Troubleshooting

| Error | Fix |
|---|---|
| Browser opens, "client not found" | `SFCC_CLIENT_ID` is missing or is the SLAS ID. Check `.env` |
| `401 invalid_client` | The client ID or secret is wrong, or the client is disabled in Account Manager |
| 403 / "invalid scope" | The scope is missing in the client's Allowed Scopes (Step 1), or the tenant filter is not `abcd_001` |
| Values not picked up | You are not in the project root. Run `b2c setup inspect` to see which sources are used |
| `400 invalid_scope: Unknown/invalid tenant scope` | The client has no Salesforce Commerce API role, or its tenant filter does not include the sandbox tenant (`abcd_001`). See the [invalid_scope fix](#if-b2c-sites-list-fails-with-invalid_scope) in Step 4 |

## Security checklist

- [ ] `.env` is set to `chmod 600`
- [ ] `.env` and `dw.json` are listed in `.gitignore` and never committed
- [ ] No `clientId` or `clientSecret` remains in `dw.json`
- [ ] `SFCC_SERVER` is not set in `.env`
- [ ] Any `creds.txt` or similar scratch file in the project root is deleted or moved out of the workspace once its values are in `.env`
- [ ] The client secret is shared through a secure channel, never by chat or email in plain text
- [ ] This guide and any screenshots contain placeholders only

## Sources

- [Authorization for SCAPI Admin APIs](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-admin-apis.html), Salesforce Developers
- [Base URL and Request Formation](https://developer.salesforce.com/docs/commerce/commerce-api/guide/base-url.html), Salesforce Developers (tenant ID format)
- [Installation](https://salesforcecommercecloud.github.io/b2c-developer-tooling/guide/installation.html), [Configuration](https://salesforcecommercecloud.github.io/b2c-developer-tooling/guide/configuration.html) and [Authentication](https://salesforcecommercecloud.github.io/b2c-developer-tooling/guide/authentication.html), B2C Developer Tooling
- [Sites commands](https://salesforcecommercecloud.github.io/b2c-developer-tooling/cli/sites.html) and [Account Manager commands](https://salesforcecommercecloud.github.io/b2c-developer-tooling/cli/account-manager.html), B2C Developer Tooling
