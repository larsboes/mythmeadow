/** Drive a disposable Chromium instance with remote debugging enabled. */
const cdp = process.env.CHROME_DEBUG_URL ?? "http://127.0.0.1:9222";
const bakeOnMainThread = process.env.FABLEFURROW_BENCH_SPRITES === "main";
const countUploads = process.env.FABLEFURROW_BENCH_UPLOADS === "1";
const traceWalk = process.env.FABLEFURROW_BENCH_TRACE === "1";
const game = process.env.FABLEFURROW_URL ?? "http://127.0.0.1:3010";

type Packet = {
    id?: number;
    result?: Record<string, unknown>;
    error?: { message: string };
    method?: string;
    params?: { url?: string };
};

async function browser() {
    const response = await fetch(`${cdp}/json/new?about:blank`, { method: "PUT" });
    if (!response.ok) throw new Error("Start a disposable Chromium instance with a remote-debugging port.");
    const target = await response.json() as { id: string; webSocketDebuggerUrl: string };
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
        socket.onopen = () => resolve();
        socket.onerror = reject;
    });
    let id = 0;
    let room: string | null = null;
    const pending = new Map<number, (packet: Packet) => void>();
    socket.onmessage = (event) => {
        const packet = JSON.parse(event.data) as Packet;
        if (packet.method === "Network.webSocketCreated" && packet.params?.url) {
            const url = new URL(packet.params.url);
            if (url.pathname === "/game") room = url.searchParams.get("code");
        }
        if (packet.id !== undefined) pending.get(packet.id)?.(packet);
    };
    const command = (method: string, params?: object): Promise<Record<string, unknown>> => {
        const request = ++id;
        return new Promise((resolve, reject) => {
            pending.set(request, (packet) => {
                pending.delete(request);
                if (packet.error) reject(new Error(packet.error.message));
                else resolve(packet.result ?? {});
            });
            socket.send(JSON.stringify({ id: request, method, params }));
        });
    };
    async function evaluate<T>(expression: string): Promise<T> {
        const response = await command("Runtime.evaluate", {
            expression, returnByValue: true, awaitPromise: true, userGesture: true,
        }) as { result: { value: T }; exceptionDetails?: unknown };
        if (response.exceptionDetails) throw new Error("Could not evaluate " + expression);
        return response.result.value;
    }
    async function waitFor(condition: string) {
        const limit = performance.now() + 15_000;
        while (performance.now() < limit) {
            if (await evaluate<boolean>(condition).catch(() => false)) return;
            await Bun.sleep(100);
        }
        throw new Error(`Browser never satisfied ${condition}`);
    }
    const click = (selector: string) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await command("Network.enable");
    await command("Page.enable");
    if (traceWalk) {
        await command("Page.addScriptToEvaluateOnNewDocument", { source: `
            (() => {
                let paints = 0;
                const fill = CanvasRenderingContext2D.prototype.fillRect;
                CanvasRenderingContext2D.prototype.fillRect = function (...args) {
                    if (this.canvas.id === "farm-scene" && this.fillStyle === "#9cb498") paints++;
                    return fill.apply(this, args);
                };
                const schedule = window.requestAnimationFrame;
                window.requestAnimationFrame = (callback) => schedule.call(window, (now) => {
                    if (!window.walkCanvasWork) return callback(now);
                    const before = paints, start = performance.now();
                    callback(now);
                    if (paints !== before) window.walkCanvasWork.push(performance.now() - start);
                });
            })();
        ` });
    }
    if (countUploads) {
        await command("Page.addScriptToEvaluateOnNewDocument", { source: `
            (() => {
                const gl = WebGL2RenderingContext.prototype;
                const upload = gl.texSubImage3D;
                gl.texSubImage3D = function (...args) {
                    const result = upload.apply(this, args);
                    if (this.canvas.id === "farm-terrain" && window.fablefurrowUploadSample) {
                        const sample = window.fablefurrowUploadSample;
                        sample.calls++;
                        // Storybook uploads RGBA8. Dimensions distinguish large staging uploads from assets.
                        const bytes = args[5] * args[6] * args[7] * 4;
                        const size = args[5] + 'x' + args[6];
                        sample.bytes += bytes;
                        sample.bytesBySize[size] = (sample.bytesBySize[size] ?? 0) + bytes;
                    }
                    return result;
                };
            })();
        ` });
    }
    if (bakeOnMainThread) {
        await command("Page.addScriptToEvaluateOnNewDocument", { source: `
            window.Worker = new Proxy(window.Worker, {
                construct(target, args, receiver) {
                    if (String(args[0]).includes("avatar-bake.worker")) throw new Error("Benchmark main-thread baking");
                    return Reflect.construct(target, args, receiver);
                }
            });
        ` });
    }
    await command("Performance.enable");
    await command("Emulation.setFocusEmulationEnabled", { enabled: true });
    await command("Network.setCacheDisabled", { cacheDisabled: true });
    await command("Network.emulateNetworkConditions", {
        offline: false, latency: 40, downloadThroughput: 1_250_000, uploadThroughput: 625_000,
    });
    return {
        command, evaluate, waitFor, click,
        room: () => room,
        async close() {
            socket.close();
            await fetch(`${cdp}/json/close/${target.id}`).catch(() => {});
        },
    };
}

const pages: Awaited<ReturnType<typeof browser>>[] = [];
async function benchmark() {
    const owner = await browser();
    pages.push(owner);
    const introReady = "performance.getEntriesByName('fablefurrow:intro-ready').length>0";
    const roomReady = "performance.getEntriesByName('fablefurrow:room-join').length>0";
    const join = async (page: typeof owner, url: string, color: number) => {
        await page.command("Page.navigate", { url });
        await page.waitFor(introReady);
        const cold = await page.evaluate<number>("performance.getEntriesByName('fablefurrow:intro-ready')[0].startTime");
        await page.click("#enter-valley");
        await page.click(`#looks button:nth-child(${color + 1})`);
        await page.waitFor("!document.querySelector('#turntable').hasAttribute('aria-busy')");
        await page.click(color === 0 ? "#fresh-room" : "#create");
        await page.waitFor(roomReady);
        const joined = await page.evaluate<number>("performance.getEntriesByName('fablefurrow:room-join')[0].duration");
        return { introMs: Math.round(cold), joinMs: Math.round(joined) };
    };
    const url = new URL(game);
    if (traceWalk) url.searchParams.set("perf", "1");
    const host = await join(owner, url.href, 0);
    if (traceWalk) {
        await owner.waitFor("document.querySelector('#place-name').textContent==='Home Farm'");
        await owner.evaluate(`(() => {
            window.walkFrames = [];
            window.walkCanvasWork = [];
            let previous;
            requestAnimationFrame(function sample(now) {
                if (previous !== undefined) window.walkFrames.push(now - previous);
                previous = now;
                requestAnimationFrame(sample);
            });
        })()`);
        const key = (type: string) => owner.command("Input.dispatchKeyEvent", {
            type, key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40,
        });
        for (let step = 0; step < 25; step++) {
            if (await owner.evaluate<boolean>("document.querySelector('#place-name').textContent==='Willowbank Trail'")) break;
            await key("keyDown");
            try { await Bun.sleep(60); }
            finally { await key("keyUp"); }
            await Bun.sleep(110);
        }
        await owner.waitFor("document.querySelector('#place-name').textContent==='Willowbank Trail'");
        await owner.click("#open-map");
        await owner.waitFor("document.querySelector('#map-districts li:nth-child(3) button')");
        await owner.click("#map-districts li:nth-child(3) button:first-of-type");
        await owner.waitFor("document.querySelector('#place-name').textContent==='Lantern Reach'");
        await owner.waitFor("performance.getEntriesByName('fablefurrow:district-paint').length >= 2");
        const timings = await owner.evaluate(`(() => {
            const summarize = (samples) => {
                samples.sort((a,b) => a-b);
                const at = (p) => samples.length ? +samples[Math.ceil(samples.length * p) - 1].toFixed(1) : null;
                return { count: samples.length, medianMs: at(.5), p95Ms: at(.95), maxMs: at(1) };
            };
            const measures = (name) => performance.getEntriesByName('fablefurrow:' + name);
            const names = ['key-to-send','send-to-confirm','confirm-to-paint','key-to-movement','movement-preview-correction',
                'scene-frame','district-paint','terrain-slice','terrain-demand'];
            const localPreviews = measures('key-to-movement').filter(entry => entry.detail?.predicted);
            return {
                predictedMovement: summarize(localPreviews.map(entry => entry.duration)),
                displayFrames: summarize(window.walkFrames),
                canvasFrameWork: summarize(window.walkCanvasWork),
                timings: Object.fromEntries(names.map(name => [name, summarize(measures(name).map(entry => entry.duration))])),
                crossings: measures('district-paint').map(entry => ({
                    atMs: +entry.startTime.toFixed(1), durationMs: +entry.duration.toFixed(1),
                })),
                terrain: ['terrain-slice','terrain-demand'].flatMap(name => measures(name)
                    .filter(entry => name === 'terrain-demand' || entry.detail.done)
                    .map(entry => ({ name, atMs: +entry.startTime.toFixed(1), ...entry.detail }))),
            };
        })()`);
        console.log(JSON.stringify({ route: "Home Farm → Willowbank → Lantern Reach", host, timings }, null, 2));
        return;
    }
    const room = owner.room();
    if (!room) throw new Error("No room opened.");
    const invite = new URL(game);
    invite.searchParams.set("room", room);
    for (let i = 0; i < 3; i++) pages.push(await browser());
    const guests = await Promise.all(pages.slice(1).map((page, index) => join(page, invite.href, index + 1)));
    await Promise.all(pages.map(async (page) => {
        await page.click("#open-map");
        await page.waitFor("document.querySelectorAll('#map-districts li').length===4");
        await page.click("#map-districts li:nth-child(2) button:first-of-type");
        await page.waitFor("document.querySelector('#place-name').textContent==='Willowbank Trail'");
        await page.click("#open-map");
        await page.waitFor("document.querySelector('#map-districts li:nth-child(2) span').textContent.split(', ').length===4");
        await page.click("#close-map");
    }));
    const profile = async (cpu: number, renderer: "Canvas" | "GPU terrain" | "GPU sprites" | "Retro") => {
        const retro = renderer === "Retro";
        await Promise.all(pages.map(async (page) => {
            await page.command("Emulation.setCPUThrottlingRate", { rate: cpu });
            await page.command("Emulation.setDeviceMetricsOverride", { width: cpu === 1 ? 1366 : 390, height: 844,
                deviceScaleFactor: cpu === 1 ? 1 : 2, mobile: cpu > 1 });
            const isRetro = await page.evaluate<boolean>("document.querySelector('#view-mode').textContent.includes('Retro')");
            if (retro !== isRetro) await page.click("#view-mode");
            if (!retro) {
                const gpuIsOn = await page.evaluate<boolean>("document.querySelector('#gpu-terrain').getAttribute('aria-pressed')==='true'");
                if (gpuIsOn !== (renderer !== "Canvas")) await page.click("#gpu-terrain");
                if (renderer !== "Canvas") {
                    await page.waitFor("!document.querySelector('#farm-terrain').hidden");
                    const atlasIsOn = await page.evaluate<boolean>("document.querySelector('#gpu-sprites').getAttribute('aria-pressed')==='true'");
                    if (atlasIsOn !== (renderer === "GPU sprites")) await page.click("#gpu-sprites");
                }
            }
        }));
        const samples = await Promise.all(pages.map((page, seat) => page.evaluate<{
            frames: number; median: number; p95: number; over33ms: number;
            uploads?: { calls: number; bytes: number; bytesBySize: Record<string, number> };
        }>(`new Promise(resolve => {
            const duration = 3700, elapsed = performance.now(), deltas = [];
            let since = 0, key;
            if (${countUploads}) window.fablefurrowUploadSample = { calls: 0, bytes: 0, bytesBySize: {} };
            const onKey = (type, name) => window.dispatchEvent(new KeyboardEvent(type, { key: name }));
            const step = now => {
                const next = now - elapsed < 700 ? 's' : Math.floor((now - elapsed) / 600 + ${seat % 2}) % 2 ? 'w' : 's';
                if (next !== key) {
                    if (key) onKey('keyup', key);
                    key = next;
                    onKey('keydown', key);
                }
                if (since) deltas.push(now - since);
                since = now;
                if (now - elapsed > duration) {
                    onKey('keyup', key);
                    deltas.sort((a,b) => a-b);
                    const at = p => Math.round((deltas[Math.floor(deltas.length * p)] || 0) * 10) / 10;
                    const uploads = window.fablefurrowUploadSample;
                    delete window.fablefurrowUploadSample;
                    resolve({ frames: deltas.length, median: at(.50), p95: at(.95),
                        over33ms: deltas.filter(ms => ms > 33.4).length, uploads });
                } else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        })`)));
        if (renderer === "GPU sprites") {
            for (const page of pages) {
                const active = await page.evaluate<boolean>("document.querySelector('#gpu-sprites').getAttribute('aria-pressed')==='true'");
                if (!active) throw new Error("GPU sprite batching fell back during the sample.");
            }
        }
        const metrics = await owner.command("Performance.getMetrics") as { metrics: { name: string; value: number }[] };
        const heap = metrics.metrics.find(({ name }) => name === "JSHeapUsedSize");
        return { cpu, renderer, samples, observedHeapMiB: heap ? Math.round(heap.value / 1048576) : null };
    };
    const results = [];
    for (const cpu of [1, 4]) {
        results.push(await profile(cpu, "Canvas"));
        if (process.env.FABLEFURROW_BENCH_GPU === "1") {
            results.push(await profile(cpu, "GPU terrain"));
            results.push(await profile(cpu, "GPU sprites"));
        }
    }
    results.push(await profile(4, "Retro"));
    console.log(JSON.stringify({ coldNetwork: "10 Mbps down, 40 ms latency", spriteBake: bakeOnMainThread ? "main" : "auto", host, guests, results }, null, 2));
}

try {
    await benchmark();
} finally {
    await Promise.all(pages.map((page) => page.close()));
}

export {};
