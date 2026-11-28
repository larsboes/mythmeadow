/**
 * Compare same-sized PNGs: bun scripts/pixel-diff.ts [--allow-thick] <main.png> <worker.png>
 * Clip edges differ by at most 2 px between the worker and the main thread. Thicker regions in scene
 * shots also come from animation that moves between runs (water glints, creatures, the region
 * banner), so look at each listed box. Ghosted scenery produced whole flowers and shadows.
 */
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const allowThick = args.includes("--allow-thick");
const paths = args.filter((arg) => arg !== "--allow-thick");
if (paths.length !== 2 || paths.some((path) => path.startsWith("--"))) {
    throw new Error("Usage: bun scripts/pixel-diff.ts [--allow-thick] <first.png> <second.png>");
}
const images = await Promise.all(paths.map(async (path) => Buffer.from(await Bun.file(path).arrayBuffer()).toString("base64")));
const browser = await chromium.launch();
try {
    const page = await browser.newPage();
    const { different, total, thick } = await page.evaluate(async (images) => {
        const decode = async (base64: string) => {
            const image = new Image();
            image.src = "data:image/png;base64," + base64;
            await image.decode();
            return image;
        };
        const [first, second] = await Promise.all(images.map(decode));
        const { naturalWidth: width, naturalHeight: height } = first!;
        if (width !== second!.naturalWidth || height !== second!.naturalHeight) {
            throw new Error(`PNG dimensions differ: ${width}×${height} vs ${second!.naturalWidth}×${second!.naturalHeight}`);
        }
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        const readPixels = (image: HTMLImageElement) => {
            context.clearRect(0, 0, width, height);
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, width, height).data;
        };
        const a = readPixels(first!), b = readPixels(second!);
        const total = width * height;
        const mask = new Uint8Array(total);
        let different = 0;
        for (let i = 0; i < a.length; i += 4) {
            for (let channel = i; channel < i + 4; channel++) {
                if (Math.abs(a[channel]! - b[channel]!) <= 8) continue;
                mask[i / 4] = 1;
                different++;
                break;
            }
        }
        const queue = new Uint32Array(different);
        const rows = new Uint32Array(height), columns = new Uint32Array(width);
        const thick: { x: number; y: number; width: number; height: number; thickness: number }[] = [];
        for (let seed = 0; seed < total; seed++) {
            if (!mask[seed]) continue;
            let size = 1;
            mask[seed] = 0;
            queue[0] = seed;
            let left = width, top = height, right = 0, bottom = 0;
            let widestRow = 0, widestColumn = 0;
            for (let i = 0; i < size; i++) {
                const pixel = queue[i]!;
                const x = pixel % width, y = Math.floor(pixel / width);
                left = Math.min(left, x); right = Math.max(right, x);
                top = Math.min(top, y); bottom = Math.max(bottom, y);
                widestRow = Math.max(widestRow, ++rows[y]!);
                widestColumn = Math.max(widestColumn, ++columns[x]!);
                // Diagonal neighbors belong to the same region; clamp before computing the index.
                for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
                    for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
                        const neighbor = ny * width + nx;
                        if (!mask[neighbor]) continue;
                        mask[neighbor] = 0;
                        queue[size++] = neighbor;
                    }
                }
            }
            const thickness = Math.min(widestRow, widestColumn);
            if (thickness > 2) thick.push({ x: left, y: top, width: right - left + 1, height: bottom - top + 1, thickness });
            rows.fill(0, top, bottom + 1);
            columns.fill(0, left, right + 1);
        }
        return { different, total, thick };
    }, images);
    console.log(`${(100 * different / total).toFixed(4)}% (${different}/${total} pixels)`);
    console.log(`Thick regions (>2 px): ${thick.length}`);
    for (const { x, y, width, height, thickness } of thick) {
        console.log(`  x=${x} y=${y} width=${width} height=${height} thickness=${thickness}`);
    }
    if (thick.length && !allowThick) process.exitCode = 1;
} finally {
    await browser.close();
}
