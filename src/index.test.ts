import { getToolPluginMetadata } from "openclaw/plugin-sdk/tool-plugin";
import { describe, expect, it } from "vitest";
import entry from "./index.js";

describe("101domain-mcp", () => {
    it("declares both tools", () => {
        const names = getToolPluginMetadata(entry)?.tools.map((tool) => tool.name);
        expect(names).toEqual(["101domain_mcp_catalog", "101domain_mcp_call"]);
    });
});
