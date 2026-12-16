import { expect, test } from "bun:test";
import { pythonUnits } from "../../scripts/python-units";

const source = `"""Module docstring
def not_a_function():
"""
import math

ROWS = (
(1, 2),
)


@decorator
def walk(look,
finish=None):
    text = """
def inner():
"""
    return text


class Part:
    def loft(self):
        return math.tau
# a column-0 comment stays with the class


TAIL = {"x": 1}
`;

test("Python units follow top-level defs and classes, including decorators and multi-line syntax", () => {
    const units = pythonUnits(source);
    expect([...units.keys()]).toEqual(["<module>", "walk", "Part"]);
    expect(units.get("walk")).toStartWith("@decorator\ndef walk(look,\nfinish=None):");
    expect(units.get("walk")).toContain("def inner():");
    expect(units.get("Part")).toContain("# a column-0 comment");
    expect(units.get("<module>")).toContain("def not_a_function():");
    expect(units.get("<module>")).toContain("(1, 2),\n)");
    expect(units.get("<module>")).toContain('TAIL = {"x": 1}');
    // Every line lands in exactly one unit.
    expect([...units.values()].join("").length).toBe(source.length + 1);
});
