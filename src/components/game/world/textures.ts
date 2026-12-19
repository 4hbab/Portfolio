import * as THREE from "three";

/**
 * Procedural textures, drawn once on a canvas. The corridor ships no image
 * files: nothing to download, nothing for the CSP to allow, and the look can
 * be tuned here in code.
 */

const cache = new Map<string, THREE.Texture>();

function canvas(width: number, height: number) {
    const element = document.createElement("canvas");
    element.width = width;
    element.height = height;
    const ctx = element.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    return { element, ctx };
}

function finish(key: string, element: HTMLCanvasElement, repeat?: [number, number], srgb = true) {
    const texture = new THREE.CanvasTexture(element);
    if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(repeat[0], repeat[1]);
    }
    texture.anisotropy = 8;
    cache.set(key, texture);
    return texture;
}

/** Seeded so the plating looks the same on every visit. */
function rng(seed: number) {
    let state = seed;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Dark hull plating: seams, rivets and faint wear. One tile = one rib bay. */
export function hullTexture() {
    const key = "hull";
    const hit = cache.get(key);
    if (hit) return hit;
    const size = 512;
    const { element, ctx } = canvas(size, size);
    const random = rng(7);

    ctx.fillStyle = "#151a22";
    ctx.fillRect(0, 0, size, size);

    // Plates of slightly different value.
    const plates: [number, number, number, number][] = [
        [0, 0, 256, 200], [256, 0, 256, 200], [0, 200, 180, 312], [180, 200, 332, 150], [180, 350, 332, 162],
    ];
    for (const [x, y, w, h] of plates) {
        const v = 20 + Math.floor(random() * 9);
        ctx.fillStyle = `rgb(${v},${v + 4},${v + 11})`;
        ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
        // Brushed streaks.
        ctx.globalAlpha = 0.05;
        for (let i = 0; i < 40; i++) {
            ctx.fillStyle = random() > 0.5 ? "#ffffff" : "#000000";
            ctx.fillRect(x + 3, y + 3 + random() * (h - 6), w - 6, 1);
        }
        ctx.globalAlpha = 1;
        // Seam: dark line with a light lip.
        ctx.strokeStyle = "#07090d";
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        ctx.strokeStyle = "rgba(120,140,170,0.12)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
        // Rivets in the corners.
        for (const [rx, ry] of [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 14], [x + w - 14, y + h - 14]]) {
            ctx.fillStyle = "#0a0c10";
            ctx.beginPath();
            ctx.arc(rx, ry + 1, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#3a4250";
            ctx.beginPath();
            ctx.arc(rx, ry, 3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Vent slots on one plate.
    ctx.fillStyle = "#07090c";
    for (let i = 0; i < 9; i++) ctx.fillRect(220, 236 + i * 11, 120, 5);

    return finish(key, element, [1, 1]);
}

/** Emissive companion to the hull: a few tiny status lights per tile. */
export function hullGlowTexture() {
    const key = "hull-glow";
    const hit = cache.get(key);
    if (hit) return hit;
    const size = 512;
    const { element, ctx } = canvas(size, size);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, size, size);
    const lights: [number, number, string][] = [[40, 180, "#29e6ff"], [52, 180, "#29e6ff"], [470, 330, "#a96bff"], [300, 480, "#29e6ff"]];
    for (const [x, y, color] of lights) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 6, 3);
    }
    // A thin light channel along one seam.
    ctx.fillStyle = "#1aa8c8";
    ctx.fillRect(184, 208, 2, 136);
    return finish(key, element, [1, 1]);
}

/** Deck grating: rows of slots with a raised frame. */
export function gratingTexture() {
    const key = "grating";
    const hit = cache.get(key);
    if (hit) return hit;
    const size = 512;
    const { element, ctx } = canvas(size, size);
    ctx.fillStyle = "#1a1f27";
    ctx.fillRect(0, 0, size, size);

    // Two plates per tile, each with slot rows.
    for (const ox of [0, 256]) {
        ctx.fillStyle = "#20262f";
        ctx.fillRect(ox + 6, 6, 244, 500);
        for (let row = 0; row < 26; row++) {
            const y = 22 + row * 18.5;
            ctx.fillStyle = "#06080b";
            ctx.fillRect(ox + 24, y, 208, 9);
            ctx.fillStyle = "rgba(160,180,210,0.10)";
            ctx.fillRect(ox + 24, y + 9, 208, 1.5);
        }
        ctx.strokeStyle = "#0b0e12";
        ctx.lineWidth = 6;
        ctx.strokeRect(ox + 3, 3, 250, 506);
    }
    return finish(key, element, [1, 1]);
}

/** Soft round falloff, for blob shadows, glows and sparks. */
export function radialTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
    const key = `radial:${inner}:${outer}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const size = 128;
    const { element, ctx } = canvas(size, size);
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(1, outer);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return finish(key, element);
}

/** Light strip pattern for the floor channels: dashes with bright heads. */
export function dashTexture() {
    const key = "dash";
    const hit = cache.get(key);
    if (hit) return hit;
    const { element, ctx } = canvas(16, 256);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 16, 256);
    const gradient = ctx.createLinearGradient(0, 0, 0, 140);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(1, "#1a5c70");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 16, 140);
    return finish(key, element, [1, 1]);
}
