/** A small client for 101domain's hosted MCP server, which speaks JSON-RPC over HTTP. */

export const MCP_URL = "https://mcp.101domain.com";
export const PROTOCOL_VERSION = "2025-03-26";
const TIMEOUT_MS = 30_000;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** A failure the agent can read. Messages never contain the API key. */
export class DomainMcpError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "DomainMcpError";
    }
}

/**
 * Read a JSON-RPC reply that is either plain JSON or a server-sent-event body.
 *
 * @param text - The raw response body.
 * @returns The parsed JSON-RPC message.
 * @throws DomainMcpError when the body is neither form.
 * @example
 * parseMcpResponse('data: {"jsonrpc":"2.0","id":1,"result":{}}');
 */
export function parseMcpResponse(text: string): Record<string, unknown> {
    try {
        return JSON.parse(text) as Record<string, unknown>;
    } catch {
        // Fall through to the event-stream form.
    }
    const dataLine = text.split(/\r?\n/).find((line) => line.startsWith("data:"));
    if (dataLine) {
        try {
            return JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
        } catch {
            // Fall through to the error below.
        }
    }
    throw new DomainMcpError("101domain MCP returned an unreadable response.");
}

/**
 * Talks to the 101domain MCP server and keeps its session id.
 *
 * The server implements an older protocol revision and rejects the optional
 * `initialized` notification, so the client sends `initialize` and nothing more.
 * All HTTP lives here, with an injectable `fetch` so tests never touch the network.
 */
export class DomainMcpClient {
    private readonly fetchImpl: FetchLike;
    private sessionId: string | undefined;
    private requestId = 0;

    constructor(fetchImpl: FetchLike = (input, init) => fetch(input, init)) {
        this.fetchImpl = fetchImpl;
    }

    /**
     * List the 101domain tools this account can use.
     *
     * @param apiKey - The 101domain API key.
     * @param signal - Optional abort signal from the host.
     * @returns The server's `tools/list` result.
     * @throws DomainMcpError when the call fails.
     */
    async listTools(apiKey: string, signal?: AbortSignal): Promise<unknown> {
        return this.request(apiKey, "tools/list", {}, signal);
    }

    /**
     * Call one 101domain tool by its exact name.
     *
     * @param apiKey - The 101domain API key.
     * @param name - The exact 101domain tool name.
     * @param args - The arguments that tool accepts.
     * @param signal - Optional abort signal from the host.
     * @returns The server's `tools/call` result.
     * @throws DomainMcpError when the call fails or the name is empty.
     */
    async callTool(
        apiKey: string,
        name: string,
        args: Record<string, unknown> = {},
        signal?: AbortSignal,
    ): Promise<unknown> {
        const toolName = name.trim();
        if (!toolName) {
            throw new DomainMcpError(
                "Give the exact 101domain tool name. List them with the catalog tool.",
            );
        }
        return this.request(apiKey, "tools/call", { name: toolName, arguments: args }, signal);
    }

    /** Start a session if there is none, run one method, and start over once if the session expired. */
    private async request(
        apiKey: string,
        method: string,
        params: unknown,
        signal?: AbortSignal,
    ): Promise<unknown> {
        for (let attempt = 0; attempt < 2; attempt += 1) {
            const hadSession = this.sessionId !== undefined;
            try {
                await this.initialize(apiKey, signal);
                return await this.rpc(apiKey, method, params, signal);
            } catch (error) {
                // A saved session the server no longer knows comes back as 404. Retry once with a new one.
                if (hadSession && attempt === 0 && error instanceof SessionExpired) {
                    this.sessionId = undefined;
                    continue;
                }
                throw error instanceof SessionExpired ? new DomainMcpError(error.message) : error;
            }
        }
        /* c8 ignore next -- the loop always returns or throws */
        throw new DomainMcpError("101domain MCP did not answer.");
    }

    private async initialize(apiKey: string, signal?: AbortSignal): Promise<void> {
        if (this.sessionId !== undefined) return;
        await this.rpc(
            apiKey,
            "initialize",
            {
                protocolVersion: PROTOCOL_VERSION,
                capabilities: {},
                clientInfo: { name: "OpenClaw 101domain MCP", version: "0.1.0" },
            },
            signal,
        );
        // Some servers give no session id. Use a marker so initialize runs once.
        this.sessionId ??= "";
    }

    private async rpc(
        apiKey: string,
        method: string,
        params: unknown,
        signal?: AbortSignal,
    ): Promise<unknown> {
        const headers: Record<string, string> = {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "MCP-Protocol-Version": PROTOCOL_VERSION,
        };
        if (this.sessionId) headers["Mcp-Session-Id"] = this.sessionId;
        const timeout = AbortSignal.timeout(TIMEOUT_MS);
        let response: Response;
        try {
            response = await this.fetchImpl(MCP_URL, {
                method: "POST",
                headers,
                signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
                body: JSON.stringify({ jsonrpc: "2.0", id: ++this.requestId, method, params }),
            });
        } catch {
            throw new DomainMcpError(
                "The request to 101domain MCP failed before an answer came back.",
            );
        }
        if (response.status === 404) {
            throw new SessionExpired("101domain MCP endpoint was not found.");
        }
        if (response.status === 401 || response.status === 403) {
            throw new DomainMcpError("101domain MCP rejected the API key.");
        }
        if (!response.ok) {
            throw new DomainMcpError(`101domain MCP answered HTTP ${response.status}.`);
        }
        const discovered = response.headers.get("mcp-session-id");
        if (discovered) this.sessionId = discovered;
        const payload = parseMcpResponse(await response.text());
        const failure = payload.error as { message?: unknown } | undefined;
        if (failure) {
            const text = typeof failure.message === "string" ? failure.message : "unknown error";
            throw new DomainMcpError(`101domain MCP error: ${text}`);
        }
        return payload.result;
    }
}

/** A 404, which is a missing endpoint or an expired session. Turned into a DomainMcpError before it leaves. */
class SessionExpired extends Error {}
