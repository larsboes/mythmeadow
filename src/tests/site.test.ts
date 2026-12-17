import { expect, test } from "bun:test";
import { journal, opening } from "../../scripts/site";

test("the field guide takes only the opening pair, even when other chapters have numbered lists", () => {
    const guide = "1. Setup\n## The Waking Valley\n1. Tracks\n2. Crop\n3. Spoiler\n## Other\n1. Other";
    expect(opening(guide)).toEqual(["Tracks", "Crop"]);
    expect(() => opening("## Other\n1. Tracks\n2. Crop")).toThrow("Waking Valley");
    expect(() => opening("## The Waking Valley\n1. Tracks")).toThrow("Waking Valley");
});

test("the public journal skips drafts, saves and non-release headings", () => {
    const change = (title: string) => `## ${title}\n### Added\n- One\n- Two\n- Three\n### Saves\n- Omit\n`;
    const draft = change("[Unreleased]") + change("Internal");
    expect(() => journal(draft)).toThrow("No published");
    expect(journal(draft + change("[1.2.3] - 2026-10-14"))).toEqual([
        { version: "1.2.3", date: "2026-10-14", notes: ["One", "Two"] },
    ]);
});
