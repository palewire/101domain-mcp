import { describe, expect, it } from "vitest";
import { DomainMcpClient, DomainMcpError, MCP_URL, parseMcpResponse } from "./mcp-client.js";

const KEY = "test-key-123"; // pragma: allowlist secret

type Call = { body: { method: string; params: unknown }; headers: Record<string, string> };

function reply(result: unknown, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
        status: 200,
        headers,
    });
}

/** A fake server. `script` answers each request in order. */
function fake(script: Array<(call: Call) => Response | Promise<Response>>) {
    const calls: Call[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
        expect(url).toBe(MCP_URL);
        const call: Call = {
            body: JSON.parse(String(init?.body)),
            headers: init?.headers as Record<string, string>,
        };
        calls.push(call);
        const next = script[calls.length - 1];
        if (!next) throw new Error("unexpected request");
        return next(call);
    };
    return { calls, client: new DomainMcpClient(fetchImpl) };
}

const gone = () => new Response("", { status: 404 });

describe("parseMcpResponse", () => {
    it("reads plain JSON", () => {
        expect(parseMcpResponse('{"result":1}')).toEqual({ result: 1 });
    });
    it("reads an event-stream body", () => {
        expect(parseMcpResponse('event: message\ndata: {"result":2}\n')).toEqual({ result: 2 });
    });
    it.each(["nonsense", "data: {broken"])("rejects %s", (text) => {
        expect(() => parseMcpResponse(text)).toThrow(DomainMcpError);
    });
});

describe("DomainMcpClient", () => {
    it("initializes once, reuses the session and sends the key as a bearer token", async () => {
        const { client, calls } = fake([
            () => reply({}, { "mcp-session-id": "s1" }),
            () => reply({ tools: [{ name: "a" }] }),
            () => reply({ ok: true }),
        ]);
        expect(await client.listTools(KEY)).toEqual({ tools: [{ name: "a" }] });
        expect(await client.callTool(KEY, " domain_check ", { name: "x.com" })).toEqual({
            ok: true,
        });
        expect(calls.map((c) => c.body.method)).toEqual(["initialize", "tools/list", "tools/call"]);
        expect(calls[0].headers.Authorization).toBe(`Bearer ${KEY}`);
        expect(calls[1].headers["Mcp-Session-Id"]).toBe("s1");
        expect(calls[2].body.params).toEqual({
            name: "domain_check",
            arguments: { name: "x.com" },
        });
    });

    it("works when the server gives no session id", async () => {
        const { client, calls } = fake([
            () => reply({}),
            () => reply({ a: 1 }),
            () => reply({ b: 2 }),
        ]);
        await client.listTools(KEY);
        await client.listTools(KEY);
        expect(calls.map((c) => c.body.method)).toEqual(["initialize", "tools/list", "tools/list"]);
    });

    it("starts a new session once when the old one is gone", async () => {
        const { client, calls } = fake([
            () => reply({}, { "mcp-session-id": "old" }),
            () => reply({ first: true }),
            () => new Response("", { status: 404 }),
            () => reply({}, { "mcp-session-id": "new" }),
            () => reply({ second: true }),
        ]);
        await client.listTools(KEY);
        expect(await client.listTools(KEY)).toEqual({ second: true });
        expect(calls[3].body.method).toBe("initialize");
        expect(calls[3].headers["Mcp-Session-Id"]).toBeUndefined();
        expect(calls[4].headers["Mcp-Session-Id"]).toBe("new");
    });

    it("says the endpoint was not found when there was no session to lose", async () => {
        const { client } = fake([() => new Response("", { status: 404 })]);
        await expect(client.listTools(KEY)).rejects.toThrow("not found");
    });

    it("stops after one retry", async () => {
        const { client } = fake([
            () => reply({}, { "mcp-session-id": "s" }),
            () => reply({}),
            gone,
            () => reply({}),
            gone,
        ]);
        await client.listTools(KEY);
        await expect(client.listTools(KEY)).rejects.toThrow(DomainMcpError);
    });

    it.each([
        [401, "rejected the API key"],
        [403, "rejected the API key"],
        [500, "HTTP 500"],
    ])("turns HTTP %i into a plain error without the key", async (status, text) => {
        const { client } = fake([() => new Response("secret body", { status })]);
        const error = await client.listTools(KEY).catch((e: Error) => e);
        expect(error).toBeInstanceOf(DomainMcpError);
        expect((error as Error).message).toContain(text);
        expect((error as Error).message).not.toContain(KEY);
        expect((error as Error).message).not.toContain("secret body");
    });

    it("shows the server's error text", async () => {
        const { client } = fake([
            () => reply({}),
            () => new Response(JSON.stringify({ error: { message: "bad name" } })),
        ]);
        await expect(client.callTool(KEY, "x")).rejects.toThrow("bad name");
    });

    it("handles an error with no message", async () => {
        const { client } = fake([() => new Response(JSON.stringify({ error: {} }))]);
        await expect(client.listTools(KEY)).rejects.toThrow("unknown error");
    });

    it("reports a network failure without the address or key", async () => {
        const client = new DomainMcpClient(async () => {
            throw new Error(`connect failed ${KEY}`);
        });
        const error = await client.listTools(KEY).catch((e: Error) => e);
        expect((error as Error).message).toContain("failed before an answer");
        expect((error as Error).message).not.toContain(KEY);
    });

    it("refuses an empty tool name", async () => {
        const { client, calls } = fake([]);
        await expect(client.callTool(KEY, "  ")).rejects.toThrow("exact 101domain tool name");
        expect(calls).toHaveLength(0);
    });

    it("passes the host's abort signal along", async () => {
        const controller = new AbortController();
        let seen: AbortSignal | null | undefined;
        const client = new DomainMcpClient(async (_url, init) => {
            seen = init?.signal;
            return reply({});
        });
        await client.listTools(KEY, controller.signal);
        controller.abort();
        expect(seen?.aborted).toBe(true);
    });

    it("uses the global fetch by default", async () => {
        const original = globalThis.fetch;
        let called = false;
        globalThis.fetch = (async () => {
            called = true;
            return reply({});
        }) as typeof fetch;
        try {
            await new DomainMcpClient().listTools(KEY);
        } finally {
            globalThis.fetch = original;
        }
        expect(called).toBe(true);
    });
});
