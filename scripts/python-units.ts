/**
 * Split Python source into top-level units: each `def` or `class` with its decorators, and
 * `<module>` for every other top-level statement. The input tracer names the same units.
 */
export function pythonUnits(source: string): Map<string, string> {
    const units = new Map<string, string>();
    const add = (unit: string, line: string) => units.set(unit, (units.get(unit) ?? "") + line + "\n");
    let current = "<module>";
    let decorators: string[] = [];
    let depth = 0;
    let quote: string | null = null;
    for (const line of source.split("\n")) {
        const topLevel = depth === 0 && quote === null && /^[^\s#)\]}]/.test(line);
        if (topLevel) {
            const block = /^(?:async\s+)?(?:def|class)\s+(\w+)/.exec(line);
            if (line.startsWith("@")) decorators.push(line);
            else {
                current = block ? block[1]! : "<module>";
                for (const decorator of decorators) add(current, decorator);
                decorators = [];
            }
        }
        if (!(topLevel && line.startsWith("@"))) add(current, line);
        [depth, quote] = scan(line, depth, quote);
    }
    return units;
}

/** Track bracket depth and open triple-quoted strings across one line. */
function scan(line: string, depth: number, quote: string | null): [number, string | null] {
    for (let i = 0; i < line.length; i++) {
        if (quote) {
            if (line[i] === "\\") i++;
            else if (line.startsWith(quote, i)) { i += quote.length - 1; quote = null; }
            continue;
        }
        const char = line[i]!;
        if (char === "#") break;
        if (char === "'" || char === "\"") {
            quote = line.startsWith(char.repeat(3), i) ? char.repeat(3) : char;
            i += quote.length - 1;
        } else if ("([{".includes(char)) depth++;
        else if (")]}".includes(char)) depth = Math.max(0, depth - 1);
    }
    // A single-quoted string cannot span lines.
    return [depth, quote && quote.length === 3 ? quote : null];
}
