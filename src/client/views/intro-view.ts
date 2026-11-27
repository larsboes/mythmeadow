export function mountIntroScene(canvas: HTMLCanvasElement, host: HTMLElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return () => {};
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let pointerX = 0;
    let pointerY = 0;
    let active = true;

    host.addEventListener("pointermove", (event) => {
        const rect = host.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    });

    const clouds = Array.from({ length: 5 }, (_, i) => ({
        x: i * 240,
        y: 44 + (i % 3) * 26,
        w: 95 + (i % 2) * 35,
        speed: 0.012 + (i % 3) * 0.006,
    }));

    const fireflies = Array.from({ length: 22 }, (_, i) => ({
        x: (i * 137) % 1040,
        y: 70 + ((i * 89) % 210),
        phase: i * 1.1,
        size: 1.5 + (i % 3) * 0.8,
    }));

    function draw(now: number) {
        if (!active || !ctx) return;
        if (host.closest("[hidden]")) {
            requestAnimationFrame(draw);
            return;
        }
        const w = canvas.width;
        const h = canvas.height;
        const t = motion.matches ? 0 : now;
        const px = motion.matches ? 0 : pointerX * 14;
        const py = motion.matches ? 0 : pointerY * 6;

        // Dawn sky gradient
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#1c3832");
        sky.addColorStop(0.45, "#3a6251");
        sky.addColorStop(0.78, "#93aa7d");
        sky.addColorStop(1, "#e6c98a");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Rising sun halo
        const sunX = w * 0.74 + px * 0.35;
        const sunY = h * 0.62 + py * 0.3;
        const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 175);
        halo.addColorStop(0, "#fff4c9ee");
        halo.addColorStop(0.35, "#f5cc7b66");
        halo.addColorStop(1, "#f5cc7b00");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 175, 0, Math.PI * 2);
        ctx.fill();

        // Drifting clouds
        ctx.fillStyle = "#f9edd036";
        for (const cloud of clouds) {
            const cx = ((cloud.x + t * cloud.speed) % (w + 220)) - 110 + px * 0.4;
            const cy = cloud.y + py * 0.25;
            ctx.beginPath();
            ctx.ellipse(cx, cy, cloud.w * 0.5, 16, 0, 0, Math.PI * 2);
            ctx.ellipse(cx - 24, cy + 5, cloud.w * 0.32, 12, 0, 0, Math.PI * 2);
            ctx.ellipse(cx + 26, cy + 6, cloud.w * 0.35, 12, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Far ridge
        ctx.fillStyle = "#2d5142";
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 40) {
            const ridge = h * 0.62 + Math.sin(x * 0.007 + 0.8) * 26 + Math.cos(x * 0.015) * 10;
            ctx.lineTo(x, ridge + py * 0.45);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        // Mid hill + distant cottage silhouette + chimney smoke
        ctx.fillStyle = "#234335";
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 32) {
            const hill = h * 0.74 + Math.sin(x * 0.009 + 2.4) * 18;
            ctx.lineTo(x, hill + py * 0.75);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        const cotX = w * 0.80 + px * 0.75;
        const cotY = h * 0.71 + py * 0.75;
        ctx.fillStyle = "#1a3127";
        ctx.fillRect(cotX, cotY, 48, 30);
        ctx.beginPath();
        ctx.moveTo(cotX - 6, cotY);
        ctx.lineTo(cotX + 24, cotY - 22);
        ctx.lineTo(cotX + 54, cotY);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(cotX + 34, cotY - 22, 8, 16);
        ctx.fillStyle = "#ffdf95cc";
        ctx.fillRect(cotX + 14, cotY + 10, 12, 11);

        // Chimney smoke puffs
        for (let s = 0; s < 4; s++) {
            const age = ((t * 0.00055 + s * 0.25) % 1);
            const sx = cotX + 38 + Math.sin(age * 6 + s) * 8 + age * 14;
            const sy = cotY - 26 - age * 44;
            ctx.fillStyle = `rgba(246, 232, 198, ${(1 - age) * 0.35})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 4 + age * 8, 0, Math.PI * 2);
            ctx.fill();
        }

        // Foreground meadow + swaying golden grass blades
        ctx.fillStyle = "#193126";
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 28) {
            ctx.lineTo(x, h * 0.86 + Math.sin(x * 0.012) * 8 + py);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#88ab6e77";
        ctx.lineWidth = 1.6;
        for (let g = 0; g < 36; g++) {
            const gx = (g * 31) % w + px;
            const gy = h * 0.91 + (g % 3) * 8 + py;
            const sway = Math.sin(t * 0.002 + g * 0.7) * 5;
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.quadraticCurveTo(gx + sway * 0.5, gy - 10, gx + sway, gy - 18);
            ctx.stroke();
        }

        // Fireflies & drifting blossom petals
        for (const fly of fireflies) {
            const fx = (fly.x + Math.sin(t * 0.0009 + fly.phase) * 26 + px * 0.9 + w) % w;
            const fy = fly.y + Math.cos(t * 0.0012 + fly.phase) * 14 + py * 0.9;
            const pulse = 0.45 + 0.55 * Math.sin(t * 0.003 + fly.phase);
            ctx.fillStyle = `rgba(255, 232, 152, ${pulse * 0.85})`;
            ctx.beginPath();
            ctx.arc(fx, fy, fly.size, 0, Math.PI * 2);
            ctx.fill();
        }

        requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
    return () => { active = false; };
}
