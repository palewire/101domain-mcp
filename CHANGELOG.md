# Changelog

All notable changes are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0]

First release as a plugin built on the shared template. It carries over the earlier plugin from the `kip-claw` account.

### Added

- `101domain_mcp_catalog` lists the 101domain MCP tools the account can use.
- `101domain_mcp_call` calls one of them by its exact name.
- A bundled skill that tells an agent to read the catalog first and to change the account only when asked.
- The API key can be plain text, a SecretRef, or the `DOMAIN101_API_KEY` environment variable.

### Changed

- Rewritten in TypeScript with a 30-second time limit on every request.
- A session the server no longer knows now starts a fresh one once, in place of failing every later call.
- The plugin loads only when one of its tools is needed. Its id, `101domain-mcp-adapter`, is unchanged, so saved settings keep working.
