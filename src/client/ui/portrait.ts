/** Create an accessible decorative canvas thumbnail from a pre-rendered sprite canvas. */
export function spriteThumbnail(
    sprite: HTMLCanvasElement,
    width: number,
    height: number,
): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.setAttribute("aria-hidden", "true");
    canvas.getContext("2d")!.drawImage(sprite, 0, 0, width, height);
    return canvas;
}
