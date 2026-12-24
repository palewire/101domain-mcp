import { describe, expect, it } from "vitest";
import { resolveApiKey, API_KEY_ENV_VAR } from "./credentials.js";

const ref = { source: "env", provider: "default", id: "X" };
const never = async () => {
    throw new Error("should not resolve");
};

describe("resolveApiKey", () => {
    it("uses a plain config value, trimmed", async () => {
        expect(await resolveApiKey({ apiKey: " abc " }, never, {})).toBe("abc");
    });
    it("resolves a SecretRef through the host", async () => {
        expect(await resolveApiKey({ apiKey: ref }, async () => " from-ref ", {})).toBe("from-ref");
    });
    it("falls back to the environment", async () => {
        expect(await resolveApiKey({}, never, { [API_KEY_ENV_VAR]: "env-key" })).toBe("env-key");
        expect(await resolveApiKey({ apiKey: "" }, never, { [API_KEY_ENV_VAR]: "env-key" })).toBe(
            "env-key",
        );
        expect(await resolveApiKey(undefined, never, { [API_KEY_ENV_VAR]: "env-key" })).toBe(
            "env-key",
        );
    });
    it("names the setting when nothing is set", async () => {
        await expect(resolveApiKey({}, never, {})).rejects.toThrow(API_KEY_ENV_VAR);
    });
    it("does not fall back to the environment when a SecretRef fails", async () => {
        await expect(
            resolveApiKey({ apiKey: ref }, never, { [API_KEY_ENV_VAR]: "env-key" }),
        ).rejects.toThrow("SecretRef could not be resolved");
    });
    it("rejects a SecretRef that resolves to nothing", async () => {
        await expect(resolveApiKey({ apiKey: ref }, async () => undefined, {})).rejects.toThrow(
            "No API key",
        );
    });
});
