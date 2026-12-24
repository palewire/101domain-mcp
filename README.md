# 101domain MCP

[![CI](https://github.com/palewire/101domain-mcp/actions/workflows/ci.yaml/badge.svg)](https://github.com/palewire/101domain-mcp/actions/workflows/ci.yaml)

An [OpenClaw](https://openclaw.ai) plugin that connects an agent to [101domain](https://www.101domain.com)'s hosted MCP server (`https://mcp.101domain.com`, listed on their Domain API and MCP page). It bundles a short skill that tells the agent how to use the tools carefully.

The plugin is a thin pass-through. It adds two tools and does not hard-code 101domain's own tool list, so new 101domain tools work without a plugin update.

> **Some 101domain tools change your account, and some can spend money.** The plugin cannot tell which. Read the catalog, create the API key with only the access you want, and consider an approval policy before you enable this on an unattended agent.

This plugin is unofficial and is not affiliated with 101domain. The icon is 101domain's own mark and belongs to them.

## Install

```bash
openclaw plugins install clawhub:@palewire/101domain-mcp
```

## Configure

Create an API key in your 101domain account, store it in a secret provider, and point the plugin at it:

```json5
{
  plugins: {
    entries: {
      "101domain-mcp-adapter": {
        enabled: true,
        config: {
          apiKey: { source: "env", provider: "default", id: "DOMAIN101_API_KEY" },
        },
      },
    },
  },
}
```

The key can also be plain text in `apiKey`, or the `DOMAIN101_API_KEY` environment variable if `apiKey` is not set. A SecretRef is the better choice, because the key stays out of the config file.

The plugin id is `101domain-mcp-adapter`. It is the id the first version used, so existing settings keep working.

## The tools

- `101domain_mcp_catalog` lists the 101domain MCP tools your account can use, with their exact names and arguments. Read-only. Call it first.
- `101domain_mcp_call` calls one of them. It takes `name`, the exact 101domain tool name, and optional `arguments`.

## How it behaves

- Each call sends `Authorization: Bearer <key>` and JSON-RPC 2.0 to `https://mcp.101domain.com`, with a 30-second time limit.
- It keeps the session id the server returns and sends `initialize` once. 101domain's endpoint implements an older MCP revision and rejects the optional `initialized` notification, so the plugin skips it.
- If the server no longer knows the session (HTTP 404 after one worked), the plugin starts a new one and sends the request once more. It does nothing else on its own. It never repeats a call after a timeout or a server error, because that could repeat a purchase.
- Errors are short plain messages. They never contain the API key or the request address.

## Develop

```bash
npm ci --ignore-scripts
npm run check
```

`npm run check` runs lint, the format check, manifest validation, the tests and a coverage floor. The tests use fake responses and never touch the network or an account. See `AGENTS.md` for the rules and `RELEASING.md` for how a release works.

## License

MIT. See `LICENSE`.
