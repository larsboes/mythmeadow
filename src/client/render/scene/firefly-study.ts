import { ellipse, HEIGHT, WIDTH } from "./projection";

const count = 9;

function sampleFireflies(now: number, particles: Float32Array) {
    for (let index = 0; index < count; index++) {
        const offset = index * 4;
        particles[offset] = 220 + index * 82 + Math.sin(now / 1200 + index * 1.9) * 28;
        particles[offset + 1] = 210 + (index % 3) * 85 + Math.cos(now / 900 + index * 2.3) * 18;
        particles[offset + 2] = 7 * (.55 + .45 * Math.sin(now / 320 + index * 1.7));
    }
}

export function createFireflyStudy(scene: HTMLCanvasElement) {
    const mode = new URLSearchParams(location.search).get("fireflies");
    if (mode !== "canvas" && mode !== "webgpu") return;
    function makeCanvas() {
        const canvas = document.createElement("canvas");
        canvas.className = "firefly-study";
        canvas.setAttribute("aria-hidden", "true");
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        canvas.hidden = true;
        return canvas;
    }

    const referenceCanvas = makeCanvas();
    const reference = referenceCanvas.getContext("2d")!;
    referenceCanvas.dataset.fireflies = "canvas";
    scene.after(referenceCanvas);

    const particles = new Float32Array(count * 4);
    let activeCanvas = referenceCanvas;
    let gpu: {
        canvas: HTMLCanvasElement;
        pass: Awaited<ReturnType<typeof import("./firefly-webgpu").createFireflyPass>>;
    } | undefined;

    function paintReference() {
        reference.clearRect(0, 0, WIDTH, HEIGHT);
        for (let offset = 0; offset < particles.length; offset += 4) {
            const x = particles[offset]!, y = particles[offset + 1]!, radius = particles[offset + 2]!;
            ellipse(reference, x, y, radius, radius, "#ffe88a38");
            ellipse(reference, x, y, 2.4, 2.4, "#fff6beee");
        }
    }

    function fallback() {
        const previous = gpu;
        gpu = undefined;
        previous?.pass.dispose();
        if (activeCanvas !== referenceCanvas) {
            if (!activeCanvas.hidden) paintReference();
            referenceCanvas.hidden = activeCanvas.hidden;
            activeCanvas.replaceWith(referenceCanvas);
            activeCanvas = referenceCanvas;
        }
    }

    if (mode === "webgpu" && navigator.gpu) {
        const gpuCanvas = makeCanvas();
        gpuCanvas.dataset.fireflies = "webgpu";
        void import("./firefly-webgpu")
            .then(({ createFireflyPass }) => createFireflyPass(gpuCanvas, count))
            .then((pass) => {
                gpu = { canvas: gpuCanvas, pass };
                void pass.lost.then(() => { if (gpu?.pass === pass) fallback(); });
            })
            .catch(fallback);
    }

    return {
        hide() { activeCanvas.hidden = true; },
        draw(now: number) {
            sampleFireflies(now, particles);
            if (gpu) {
                try {
                    gpu.pass.draw(now, particles);
                    if (activeCanvas !== gpu.canvas) {
                        activeCanvas.replaceWith(gpu.canvas);
                        activeCanvas = gpu.canvas;
                    }
                    activeCanvas.hidden = false;
                    return;
                } catch {
                    fallback();
                }
            }
            paintReference();
            referenceCanvas.hidden = false;
        },
    };
}
