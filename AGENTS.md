# AGENTS.md

This repository is one OpenClaw plugin, `@palewire/101domain-mcp`, with the
skill it bundles. Read this file before changing anything.

## Layout

- `src/mcp-client.ts` holds the protocol logic: a `DomainMcpClient` class. It
  takes an injectable `fetch`, so tests never touch the network.
- `src/credentials.ts` works out which key a call uses.
- `src/index.ts` is wiring only: it declares the tools and calls the client.
- `src/*.test.ts` are the tests (`vitest`).
- `skills/101domain-mcp/SKILL.md` is the bundled skill. It is text only and is
  shown to an agent only when the plugin is enabled.
- `openclaw.plugin.json` is **generated** by `openclaw plugins build`. The fields
  `skills`, `categories`, `recommendedPrompts`, `toolMetadata` and `uiHints` are
  kept by hand and survive a rebuild. Do not edit the rest. Run
  `npm run plugin:build` and commit the result.
- `assets/icon.png` is the listing thumbnail: a square PNG, 512×512 recommended. Do not invent a logo for a brand. Use the owner's own mark.
- `scripts/pack-clawpack.sh` builds the archive that is published. Both CI and the
  release use it.

## Rules

- This plugin passes calls to a service that can change a domain account, so it must never call a
  101domain tool on its own. Only the agent's `101domain_mcp_call` does, with a name it was given.
  Never retry `tools/call` after a timeout or a server error: a repeated call could register or renew
  twice. The one exception is a 404 for a lost session, where the server did not run the call, so the
  client starts a new session and sends it once more.
- The API key goes in the `Authorization` header only. It must never appear in a URL,
  an error message, a log line, a test fixture or a document. Tests use made-up
  keys.
- Keep runtime dependencies to `typebox`. Adding one needs a reason.
- A failed request must throw. It must never return an empty result.
- Keep this repository free of any employer or customer names. Use
  `example.com` in examples and tests.
- Write plain language in the skill and the docs. Add a doc comment to every
  exported function and say what it throws.
- Tests use fake responses only. No test may touch the network or an account.

## Commands

- `npm ci --ignore-scripts` installs the locked tools.
- `npm run check` runs lint, format check, manifest validation, tests and the
  coverage floor. Run it before opening a pull request.
- `npm run format` formats the source.
- `npm run plugin:build` rebuilds the manifest after changing a tool.

## Workflows and releasing

- Pin every action to a commit, and pin ClawHub's reusable workflow to an exact
  commit. Review the diff before moving a pin.
- Publishing needs the `CLAWHUB_TOKEN` repository secret. Do not create, read,
  print or rotate it. A person does that. See `RELEASING.md`.
- `plugins build` never lowers the version floors. Set `openclaw.compat.pluginApi`, `openclaw.build.openclawVersion` and `install.minHostVersion` to the version you tested, and pin the `openclaw` dev dependency to it.
- Never push a version tag or publish without explicit human approval.
