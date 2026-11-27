import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// Enforces the layer rules in AGENTS.md ("Strict Layer Boundaries") on import specifiers.
const src = join(import.meta.dirname, "..");

function sources(layer: string): string[] {
    return readdirSync(join(src, layer), { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".ts"))
        .map((file) => join(src, layer, file));
}

function imports(file: string): string[] {
    return [...readFileSync(file, "utf8").matchAll(/(?:from\s+|import\s*\(\s*)["']([^"']+)["']/g)].map((match) => match[1]!);
}

function violations(layer: string, forbidden: (specifier: string) => boolean) {
    return sources(layer).flatMap((file) =>
        imports(file).filter(forbidden).map((specifier) => `${relative(src, file)} → ${specifier}`));
}

const runtimeOnly = (specifier: string) => specifier.startsWith("bun") || specifier.startsWith("node:");

test("domain imports nothing outside domain", () => {
    expect(violations("domain", (s) => runtimeOnly(s) || s.startsWith("@") ||
        /\/(client|game|server)\//.test(s))).toEqual([]);
});

test("game runs in the browser: only Shallot and domain", () => {
    expect(violations("game", (s) => runtimeOnly(s) || /\/(client|server)\//.test(s) ||
        (s.startsWith("@") && !s.startsWith("@dylanebert/shallot")))).toEqual([]);
});

test("client never imports server code", () => {
    expect(violations("client", (s) => /\/server\//.test(s) || s.startsWith("bun:"))).toEqual([]);
});
