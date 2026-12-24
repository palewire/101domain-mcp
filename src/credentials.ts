import { DomainMcpError } from "./mcp-client.js";

export const API_KEY_ENV_VAR = "DOMAIN101_API_KEY"; // pragma: allowlist secret

/** A pointer to a secret the host holds, so the key stays out of the config file. */
export type SecretRef = { source: string; provider: string; id: string };

export type PluginConfig = {
    apiKey?: string | SecretRef;
};

/** Turns a SecretRef into its value. The host provides the real one. */
export type SecretResolver = (ref: SecretRef) => Promise<string | undefined>;

/**
 * Work out which key a call uses.
 *
 * The key comes from the plugin config, as plain text or a SecretRef, then from
 * the environment. A missing value is named in the error, never printed.
 *
 * @param config - The plugin config the host passes to a tool.
 * @param resolveRef - Resolves a SecretRef through the host.
 * @param env - The environment to read. Defaults to the process environment.
 * @returns The API key.
 * @throws DomainMcpError when no key is set.
 */
export async function resolveApiKey(
    config: PluginConfig | undefined,
    resolveRef: SecretResolver,
    env: Record<string, string | undefined> = process.env,
): Promise<string> {
    const configured = config?.apiKey;
    let key = "";
    if (typeof configured === "string") {
        key = configured.trim();
    } else if (configured) {
        try {
            key = ((await resolveRef(configured)) ?? "").trim();
        } catch {
            throw new DomainMcpError(
                "The apiKey SecretRef could not be resolved. Check the secret provider.",
            );
        }
    }
    if (!key && (configured === undefined || configured === "")) {
        key = (env[API_KEY_ENV_VAR] ?? "").trim();
    }
    if (!key) {
        throw new DomainMcpError(
            `No API key. Set apiKey in the plugin config (plain text or a SecretRef), or ${API_KEY_ENV_VAR} in the Gateway environment.`,
        );
    }
    return key;
}
