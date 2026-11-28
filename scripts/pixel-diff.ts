/** Compare same-sized PNGs: bun scripts/pixel-diff.ts <main.png> <worker.png> */
import { chromium } from "@playwright/test";

const paths = process.argv.slice(2);
if (paths.length !== 2) throw new Error("Usage: bun scripts/pixel-diff.ts <first.png> <second.png>");
const images = await Promise.all(paths.map(async (path) => Buffer.from(await Bun.file(path).arrayBuffer()).toString("base64")));
const browser = await chromium.launch();
try {
    const page = await browser.newPage();
    const { different, total } = await page.evaluate(async (images) => {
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
        let different = 0;
        for (let i = 0; i < a.length; i += 4) {
            for (let channel = i; channel < i + 4; channel++) {
                if (Math.abs(a[channel]! - b[channel]!) <= 8) continue;
                different++;
                break;
            }
        }
        return { different, total: width * height };
    }, images);
    console.log(`${(100 * different / total).toFixed(4)}% (${different}/${total} pixels)`);
} finally {
    await browser.close();
}
