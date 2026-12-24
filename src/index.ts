import { resolveRequiredConfiguredSecretRefInputString } from "openclaw/plugin-sdk/secret-input-runtime";
import { defineToolPlugin } from "openclaw/plugin-sdk/tool-plugin";
import { Type } from "typebox";
import { resolveApiKey, type PluginConfig, type SecretRef } from "./credentials.js";
import { DomainMcpClient } from "./mcp-client.js";

const client = new DomainMcpClient();
const CONFIG_PATH = 'plugins.entries["101domain-mcp-adapter"].config.apiKey';

export default defineToolPlugin({
    // The id stays the one the first version used, so saved config keeps working.
    id: "101domain-mcp-adapter",
    name: "101domain MCP",
    description: "Reach 101domain's hosted MCP server to look up and manage domains.",
    // contracts.tools lets OpenClaw load the plugin only when one of its tools is needed.
    activation: { onStartup: false },
    configSchema: Type.Object(
        {
            apiKey: Type.Optional(
                Type.Union([
                    Type.String({ description: "API key as plain text. Prefer a SecretRef." }),
                    Type.Object(
                        { source: Type.String(), provider: Type.String(), id: Type.String() },
                        { additionalProperties: false },
                    ),
                ]),
            ),
        },
        { additionalProperties: false },
    ),
    tools: (tool) => [
        tool({
            name: "101domain_mcp_catalog",
            label: "101domain MCP catalog",
            description:
                "List the 101domain MCP tools this account can use, with their exact names and arguments. Read-only. Call it before 101domain_mcp_call.",
            parameters: Type.Object({}, { additionalProperties: false }),
            execute: async (_params, config, context) =>
                client.listTools(await keyFor(config as PluginConfig, context), context.signal),
        }),
        tool({
            name: "101domain_mcp_call",
            label: "101domain MCP call",
            description:
                "Call one 101domain MCP tool by its exact name. Some tools change the account or spend money. Use those only when the user has asked for that exact action.",
            parameters: Type.Object(
                {
                    name: Type.String({
                        description: "Exact 101domain MCP tool name from the catalog.",
                    }),
                    arguments: Type.Optional(
                        Type.Record(Type.String(), Type.Unknown(), {
                            description: "Arguments that tool accepts.",
                        }),
                    ),
                },
                { additionalProperties: false },
            ),
            execute: async (params, config, context) =>
                client.callTool(
                    await keyFor(config as PluginConfig, context),
                    params.name,
                    params.arguments ?? {},
                    context.signal,
                ),
        }),
    ],
});

/** Resolve the key through the host's secret store, so a SecretRef never reaches the plugin as text. */
async function keyFor(
    config: PluginConfig,
    context: { api: { config: unknown } },
): Promise<string> {
    return resolveApiKey(config, (ref: SecretRef) =>
        resolveRequiredConfiguredSecretRefInputString({
            config: context.api.config as never,
            env: process.env,
            value: ref,
            path: CONFIG_PATH,
        }),
    );
}
