---
name: 101domain-mcp
description: Use 101domain's hosted MCP tools through OpenClaw to look up domains and manage a 101domain account. Some tools change the account.
license: MIT
metadata:
  { "openclaw": { "emoji": "🌐", "requires": { "config": ["plugins.entries.101domain-mcp-adapter.enabled"] } } }
---

# 101domain MCP

This plugin is a thin pass-through to 101domain's own MCP server. It does not list 101domain's tools itself, so new ones appear without a plugin update. You use two tools.

## How to use them

1. Call `101domain_mcp_catalog` first. It lists the 101domain tools this account can use, with their exact names and arguments.
2. Call `101domain_mcp_call` with that exact `name` and an `arguments` object.

Do not guess a tool name or its arguments. If the catalog does not list a tool, it is not available.

## Reading before changing

Some 101domain tools only read, such as checking availability or listing domains. Others change the account: registering, renewing, transferring, or changing DNS or contacts. Registering and renewing can spend money.

- Use a reading tool when the user asks a question.
- Use a changing tool only when the user has asked for that exact action on that exact domain. Say what you are about to do and what it may cost first, and wait for a yes unless the user already gave a clear instruction.
- Never repeat a changing call to "make sure". If a call fails or times out, say so and check the account's state before trying again.

## Reading the results

- An error is "not done", never "nothing found". Say so in the answer.
- A rejected key means the API key is wrong or lacks access. Say that, and do not try other keys.
- Report what 101domain returned, as it came back. Do not fill in prices, dates or availability you were not given.

## Limits

- The plugin cannot see what a tool does before it runs. The only protection against an unwanted change is your judgment and the user's approval.
- It uses one API key. It does not switch accounts.
