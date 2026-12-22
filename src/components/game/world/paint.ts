/**
 * Canvas painters for every in-world display. Signage only: short, large
 * text. The full, readable content opens in the DOM dialog, where it can be
 * selected, translated, zoomed and read by a screen reader.
 */

export type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

export const ink = {
    cyan: "#62f1ff",
    cyanDim: "rgba(98,241,255,0.38)",
    cyanFaint: "rgba(98,241,255,0.12)",
    violet: "#c592ff",
    violetDim: "rgba(197,146,255,0.45)",
    gold: "#ffd46e",
    white: "#ecfdff",
    mint: "#93f3d2",
    panel: "rgba(6,18,36,0.62)",
    panelSolid: "#050b16",
};

let families = { display: "sans-serif", mono: "monospace" };

/** Reads the self-hosted font families next/font assigned to the game root. */
export async function loadPaintFonts(): Promise<void> {
    if (typeof document === "undefined") return;
    const root = document.querySelector<HTMLElement>("[data-game-root]") ?? document.documentElement;
    const style = getComputedStyle(root);
    const display = style.getPropertyValue("--font-chakra").trim();
    const mono = style.getPropertyValue("--font-jetbrains-mono").trim();
    families = {
        display: display ? `${display}, sans-serif` : "sans-serif",
        mono: mono ? `${mono}, monospace` : "monospace",
    };
    try {
        await Promise.all([
            document.fonts.load(`700 64px ${families.display}`),
            document.fonts.load(`600 32px ${families.display}`),
            document.fonts.load(`500 28px ${families.mono}`),
        ]);
    } catch {
        // Fall back to whatever the canvas has; the signage stays legible.
    }
}

function font(weight: number, size: number, mono = false) {
    return `${weight} ${Math.round(size)}px ${mono ? families.mono : families.display}`;
}

/** Shrinks the size until the text fits the width; returns the size used. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = 700, mono = false) {
    let current = size;
    ctx.font = font(weight, current, mono);
    while (ctx.measureText(text).width > maxWidth && current > 10) {
        current -= 2;
        ctx.font = font(weight, current, mono);
    }
    return current;
}

function glowText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, blur = 18) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
    ctx.fillStyle = ink.white;
    ctx.globalAlpha = 0.55;
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > maxWidth && line) {
            lines.push(line);
            line = word;
        } else {
            line = next;
        }
    }
    if (line) lines.push(line);
    return lines;
}

/** A rectangle with chamfered corners, the house shape of the HUD. */
function chamfer(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number) {
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
    ctx.closePath();
}

/** The standard display: translucent ground, bright frame, corner brackets. */
function frame(ctx: CanvasRenderingContext2D, w: number, h: number, accent = ink.cyan, fill = ink.panel) {
    const m = 10;
    ctx.clearRect(0, 0, w, h);
    chamfer(ctx, m, m, w - m * 2, h - m * 2, 34);
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, fill);
    gradient.addColorStop(1, "rgba(10,8,40,0.72)");
    ctx.fillStyle = gradient;
    ctx.fill();

    // Faint grid.
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = ink.cyanFaint;
    ctx.lineWidth = 1;
    for (let x = m; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = m; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    chamfer(ctx, m, m, w - m * 2, h - m * 2, 34);
    ctx.stroke();
    ctx.restore();

    // Corner brackets, offset outward.
    ctx.strokeStyle = ink.violet;
    ctx.lineWidth = 5;
    const b = 46;
    for (const [cx, cy, sx, sy] of [[3, 3, 1, 1], [w - 3, 3, -1, 1], [3, h - 3, 1, -1], [w - 3, h - 3, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + sy * b);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + sx * b, cy);
        ctx.stroke();
    }
}

/** A title plate: chamfered box with glowing caps text. */
function plate(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = ink.violet, maxWidth = 900) {
    const used = fit(ctx, text.toUpperCase(), maxWidth, size);
    const width = ctx.measureText(text.toUpperCase()).width + used * 1.1;
    const height = used * 1.55;
    ctx.save();
    ctx.fillStyle = "rgba(20,8,48,0.75)";
    chamfer(ctx, x, y, width, height, height * 0.28);
    ctx.fill();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    glowText(ctx, text.toUpperCase(), x + used * 0.55, y + height / 2 + 1, color === ink.violet ? "#e7cfff" : color, 12);
    return { width, height };
}

function chips(ctx: CanvasRenderingContext2D, items: string[], x: number, y: number, maxWidth: number, size: number, color = ink.cyan) {
    ctx.font = font(600, size);
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    let cx = x;
    let cy = y;
    const height = size * 1.9;
    for (const item of items) {
        const label = item.toUpperCase();
        const width = ctx.measureText(label).width + size * 1.4;
        if (cx + width > x + maxWidth && cx > x) {
            cx = x;
            cy += height + size * 0.6;
        }
        ctx.save();
        ctx.fillStyle = "rgba(8,40,60,0.7)";
        chamfer(ctx, cx, cy, width, height, height * 0.3);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = ink.white;
        ctx.fillText(label, cx + size * 0.7, cy + height / 2 + 1);
        cx += width + size * 0.6;
    }
    return cy + height;
}

// ── Painters ────────────────────────────────────────────────────────────────

export function paintWelcome(name: string): Painter {
    return (ctx, w, h) => {
        frame(ctx, w, h, ink.mint);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        fit(ctx, "WELCOME ABOARD", w * 0.8, h * 0.11);
        glowText(ctx, "WELCOME ABOARD", w / 2, h * 0.17, ink.mint);
        ctx.font = font(500, h * 0.055, true);
        ctx.fillStyle = ink.cyanDim;
        ctx.fillText(`${name.toUpperCase()} // TOUR DECK 00`, w / 2, h * 0.28);

        // The big button.
        const r = h * 0.2;
        const cx = w / 2;
        const cy = h * 0.58;
        ctx.save();
        ctx.shadowColor = ink.mint;
        ctx.shadowBlur = 40;
        ctx.fillStyle = "rgba(40,140,110,0.55)";
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = ink.mint;
        ctx.stroke();
        ctx.restore();
        ctx.lineWidth = 2;
        ctx.strokeStyle = ink.cyanDim;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
        ctx.stroke();
        fit(ctx, "START", r * 1.5, r * 0.5);
        glowText(ctx, "START", cx, cy - r * 0.12, ink.white, 10);
        ctx.font = font(600, r * 0.22);
        ctx.fillStyle = ink.white;
        ctx.fillText("HERE", cx, cy + r * 0.36);

        ctx.font = font(500, h * 0.05, true);
        ctx.fillStyle = ink.cyan;
        ctx.fillText("PRESS  E  ·  MISSION BRIEFING", w / 2, h * 0.9);
    };
}

export function paintAbout(data: { name: string; handle: string; headline: string; role: string | null; tags: string[] }): Painter {
    return (ctx, w, h) => {
        frame(ctx, w, h);
        plate(ctx, "About me", w * 0.06, h * 0.08, h * 0.085);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        fit(ctx, data.name.toUpperCase(), w * 0.88, h * 0.135);
        glowText(ctx, data.name.toUpperCase(), w * 0.06, h * 0.42, ink.cyan, 20);
        ctx.font = font(500, h * 0.058, true);
        ctx.fillStyle = ink.violet;
        ctx.fillText(data.handle, w * 0.06, h * 0.51);
        fit(ctx, data.headline.toUpperCase(), w * 0.88, h * 0.06, 600);
        ctx.fillStyle = ink.white;
        const line = data.role ? `${data.headline}  |  ${data.role}` : data.headline;
        fit(ctx, line.toUpperCase(), w * 0.88, h * 0.058, 600);
        ctx.fillText(line.toUpperCase(), w * 0.06, h * 0.61);
        chips(ctx, data.tags, w * 0.06, h * 0.67, w * 0.88, h * 0.045);
    };
}

export function paintTimeline(items: { period: string; role: string; company: string }[]): Painter {
    return (ctx, w, h) => {
        frame(ctx, w, h);
        const head = plate(ctx, "Section 2: Experience", w * 0.04, h * 0.07, h * 0.075);
        void head;
        const shown = [...items].slice(0, 6).reverse(); // oldest on the left
        if (shown.length === 0) {
            ctx.font = font(600, h * 0.06);
            ctx.fillStyle = ink.cyanDim;
            ctx.textAlign = "center";
            ctx.fillText("NO ENTRIES PUBLISHED", w / 2, h * 0.55);
            return;
        }
        const left = w * 0.1;
        const right = w * 0.9;
        const y = h * 0.47;
        const step = shown.length > 1 ? (right - left) / (shown.length - 1) : 0;

        // The circuit: a stepped light trace between nodes.
        ctx.save();
        ctx.shadowColor = ink.cyan;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = ink.cyan;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(left - w * 0.05, y);
        shown.forEach((_, i) => {
            const x = shown.length > 1 ? left + step * i : w / 2;
            const lift = i % 2 === 0 ? 0 : -h * 0.05;
            ctx.lineTo(x - step * 0.25, y + lift);
            ctx.lineTo(x, y + lift);
        });
        ctx.lineTo(right + w * 0.05, y);
        ctx.stroke();
        ctx.restore();

        shown.forEach((item, i) => {
            const x = shown.length > 1 ? left + step * i : w / 2;
            const lift = i % 2 === 0 ? 0 : -h * 0.05;
            const latest = i === shown.length - 1;
            const color = latest ? ink.gold : ink.cyan;
            ctx.save();
            ctx.shadowColor = color;
            ctx.shadowBlur = 22;
            ctx.fillStyle = ink.panelSolid;
            ctx.strokeStyle = color;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(x, y + lift, h * 0.035, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y + lift, h * 0.015, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            const column = Math.max(step * 0.95, w * 0.14);
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.font = font(700, h * 0.042);
            ctx.fillStyle = color;
            const period = item.period.replace(/\s*[—–-]\s*/g, " – ").toUpperCase();
            fit(ctx, period, column, h * 0.042);
            ctx.fillText(period, x, y + h * 0.08);
            ctx.font = font(700, h * 0.048);
            ctx.fillStyle = ink.white;
            const roleLines = wrap(ctx, item.role.toUpperCase(), column).slice(0, 2);
            roleLines.forEach((line, k) => ctx.fillText(line, x, y + h * 0.14 + k * h * 0.056));
            ctx.font = font(500, h * 0.038, true);
            ctx.fillStyle = ink.cyanDim;
            const company = `@ ${item.company}`;
            fit(ctx, company, column, h * 0.038, 500, true);
            ctx.fillText(company, x, y + h * 0.15 + roleLines.length * h * 0.056);
        });
    };
}

export function paintMetrics(metrics: { value: string; label: string }[]): Painter {
    return (ctx, w, h) => {
        frame(ctx, w, h, ink.violet);
        plate(ctx, "Key metrics", w * 0.06, h * 0.08, h * 0.08, ink.cyan);
        const shown = metrics.slice(0, 4);
        const cols = 2;
        const tileW = w * 0.41;
        const tileH = h * 0.31;
        shown.forEach((metric, i) => {
            const x = w * 0.06 + (i % cols) * (tileW + w * 0.06);
            const y = h * 0.27 + Math.floor(i / cols) * (tileH + h * 0.04);
            ctx.save();
            ctx.fillStyle = "rgba(10,20,44,0.75)";
            chamfer(ctx, x, y, tileW, tileH, 18);
            ctx.fill();
            ctx.strokeStyle = ink.cyanDim;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
            ctx.textAlign = "left";
            ctx.textBaseline = "alphabetic";
            fit(ctx, metric.value, tileW * 0.85, tileH * 0.55);
            glowText(ctx, metric.value, x + tileW * 0.07, y + tileH * 0.62, i === 0 ? ink.gold : ink.cyan, 16);
            ctx.font = font(600, tileH * 0.15);
            ctx.fillStyle = ink.white;
            fit(ctx, metric.label.toUpperCase(), tileW * 0.86, tileH * 0.15, 600);
            ctx.fillText(metric.label.toUpperCase(), x + tileW * 0.07, y + tileH * 0.86);
        });
    };
}

export function paintRackLabel(name: string, count: number): Painter {
    return (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.fillStyle = "rgba(24,8,52,0.82)";
        chamfer(ctx, 6, 6, w - 12, h - 12, h * 0.25);
        ctx.fill();
        ctx.shadowColor = ink.violet;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = ink.violet;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        fit(ctx, name.toUpperCase(), w * 0.86, h * 0.42);
        glowText(ctx, name.toUpperCase(), w / 2, h * 0.43, "#ecd9ff", 10);
        ctx.font = font(500, h * 0.2, true);
        ctx.fillStyle = ink.cyanDim;
        ctx.fillText(`${count} MODULE${count === 1 ? "" : "S"}`, w / 2, h * 0.76);
    };
}

/** Floating skill badges above a rack: no frame, just chips in the air. */
export function paintSkillCloud(skills: string[]): Painter {
    return (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const size = h * 0.085;
        // Centre each row by measuring it first.
        ctx.font = font(600, size);
        const rows: string[][] = [[]];
        let rowWidth = 0;
        for (const skill of skills) {
            const width = ctx.measureText(skill.toUpperCase()).width + size * 2;
            if (rowWidth + width > w * 0.96 && rows[rows.length - 1].length) {
                rows.push([]);
                rowWidth = 0;
            }
            rows[rows.length - 1].push(skill);
            rowWidth += width;
        }
        const rowHeight = size * 2.5;
        const top = h - rows.length * rowHeight - size * 0.4;
        rows.forEach((row, r) => {
            const widths = row.map((skill) => ctx.measureText(skill.toUpperCase()).width + size * 1.4);
            const total = widths.reduce((a, b) => a + b, 0) + (row.length - 1) * size * 0.6;
            chips(ctx, row, (w - total) / 2, top + r * rowHeight, w, size, r % 2 ? ink.violet : ink.cyan);
        });
    };
}

export function paintSkillTree(root: string, branches: string[]): Painter {
    return (ctx, w, h) => {
        frame(ctx, w, h, ink.violet);
        plate(ctx, "Skill tree", w * 0.07, h * 0.06, h * 0.075, ink.cyan);
        const rootX = w / 2;
        const rootY = h * 0.3;
        const nodeY = h * 0.68;
        const n = Math.max(branches.length, 1);
        const spread = w * 0.82;
        const xs = branches.map((_, i) => w * 0.09 + (spread / n) * (i + 0.5));

        ctx.save();
        ctx.shadowColor = ink.gold;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = "rgba(255,212,110,0.8)";
        ctx.lineWidth = 4;
        for (const x of xs) {
            ctx.beginPath();
            ctx.moveTo(rootX, rootY + h * 0.06);
            ctx.lineTo(rootX, (rootY + nodeY) / 2);
            ctx.lineTo(x, (rootY + nodeY) / 2);
            ctx.lineTo(x, nodeY - h * 0.06);
            ctx.stroke();
        }
        ctx.restore();

        const node = (x: number, y: number, label: string, color: string, size: number, width: number) => {
            ctx.save();
            ctx.fillStyle = "rgba(30,16,4,0.8)";
            const boxW = width;
            const boxH = size * 2.4;
            chamfer(ctx, x - boxW / 2, y - boxH / 2, boxW, boxH, boxH * 0.3);
            ctx.fill();
            ctx.shadowColor = color;
            ctx.shadowBlur = 16;
            ctx.strokeStyle = color;
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.restore();
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = ink.white;
            const lines = (() => {
                ctx.font = font(700, size);
                return wrap(ctx, label.toUpperCase(), boxW * 0.86).slice(0, 2);
            })();
            lines.forEach((line, i) => ctx.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.1));
        };

        node(rootX, rootY, root, ink.gold, h * 0.05, w * 0.42);
        branches.forEach((label, i) => node(xs[i], nodeY, label, i % 2 ? ink.violet : ink.cyan, h * 0.036, (spread / n) * 0.9));
    };
}

export function paintArcadeScreen(title: string, subtitle: string, footer: string, accent = ink.violet): Painter {
    return (ctx, w, h) => {
        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, "#14063a");
        gradient.addColorStop(1, "#04121f");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, h);
        // Starfield.
        for (let i = 0; i < 60; i++) {
            const x = (i * 97.13) % w;
            const y = (i * 53.71) % h;
            ctx.fillStyle = i % 3 ? "rgba(255,255,255,0.5)" : ink.cyanDim;
            ctx.fillRect(x, y, 2, 2);
        }
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        fit(ctx, title.toUpperCase(), w * 0.86, h * 0.16);
        glowText(ctx, title.toUpperCase(), w / 2, h * 0.3, accent, 20);
        ctx.font = font(600, h * 0.075);
        ctx.fillStyle = ink.cyan;
        const lines = wrap(ctx, subtitle.toUpperCase(), w * 0.84).slice(0, 2);
        lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.5 + i * h * 0.09));
        ctx.font = font(500, h * 0.07, true);
        ctx.fillStyle = ink.gold;
        ctx.fillText(footer.toUpperCase(), w / 2, h * 0.82);
    };
}

export function paintProjectSign(number: number, title: string, language: string | null): Painter {
    return (ctx, w, h) => {
        frame(ctx, w, h);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = font(600, h * 0.17);
        ctx.fillStyle = ink.cyan;
        ctx.fillText(`PROJECT ${number}:`, w / 2, h * 0.3);
        fit(ctx, title.toUpperCase(), w * 0.86, h * 0.3);
        glowText(ctx, title.toUpperCase(), w / 2, h * 0.58, ink.white, 14);
        if (language) {
            ctx.font = font(500, h * 0.12, true);
            ctx.fillStyle = ink.violet;
            ctx.fillText(language.toUpperCase(), w / 2, h * 0.81);
        }
    };
}

export function paintCodeScreen(title: string, tags: string[]): Painter {
    return (ctx, w, h) => {
        ctx.fillStyle = "#031019";
        ctx.fillRect(0, 0, w, h);
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const size = h * 0.075;
        ctx.font = font(500, size, true);
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        const lines = [
            `$ git clone ${slug}`,
            `> cd ${slug}`,
            ...tags.slice(0, 4).map((tag) => `  ✓ ${tag}`),
            "> build ok _",
        ];
        lines.forEach((line, i) => {
            ctx.fillStyle = i === 0 ? ink.mint : i === lines.length - 1 ? ink.gold : ink.cyan;
            ctx.fillText(line, w * 0.06, h * 0.08 + i * size * 1.45);
        });
    };
}

export function paintStats(data: { projects: number; stars: number; languages: { language: string; count: number }[]; tags: string[] }): Painter {
    return (ctx, w, h) => {
        frame(ctx, w, h, ink.violet);
        plate(ctx, "Project stats", w * 0.05, h * 0.07, h * 0.075, ink.cyan);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";

        // Two big numbers on the left.
        const big = (value: string, label: string, y: number, color: string) => {
            fit(ctx, value, w * 0.3, h * 0.17);
            glowText(ctx, value, w * 0.06, y, color, 16);
            ctx.font = font(600, h * 0.042);
            ctx.fillStyle = ink.white;
            ctx.fillText(label, w * 0.06, y + h * 0.065);
        };
        big(String(data.projects), "FEATURED BUILDS", h * 0.42, ink.cyan);
        big(String(data.stars), "GITHUB STARS", h * 0.74, ink.gold);

        // Language bars on the right.
        const x0 = w * 0.42;
        const barMax = w * 0.4;
        const max = Math.max(1, ...data.languages.map((l) => l.count));
        ctx.font = font(600, h * 0.04);
        ctx.fillStyle = ink.cyanDim;
        ctx.fillText("LANGUAGES", x0, h * 0.3);
        data.languages.slice(0, 5).forEach((entry, i) => {
            const y = h * 0.36 + i * h * 0.1;
            ctx.fillStyle = "rgba(98,241,255,0.12)";
            ctx.fillRect(x0, y, barMax, h * 0.05);
            ctx.save();
            ctx.shadowColor = i % 2 ? ink.violet : ink.cyan;
            ctx.shadowBlur = 10;
            ctx.fillStyle = i % 2 ? ink.violet : ink.cyan;
            ctx.fillRect(x0, y, (barMax * entry.count) / max, h * 0.05);
            ctx.restore();
            ctx.font = font(600, h * 0.036);
            ctx.fillStyle = ink.white;
            ctx.fillText(`${entry.language.toUpperCase()} · ${entry.count}`, x0, y + h * 0.085);
        });
    };
}

export function paintSign(number: number, label: string): Painter {
    return (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.fillStyle = "rgba(4,14,28,0.85)";
        chamfer(ctx, 6, 6, w - 12, h - 12, h * 0.3);
        ctx.fill();
        ctx.shadowColor = ink.cyan;
        ctx.shadowBlur = 16;
        ctx.strokeStyle = ink.cyan;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const text = `${String(number).padStart(2, "0")} // ${label.toUpperCase()}`;
        fit(ctx, text, w * 0.86, h * 0.48);
        glowText(ctx, text, w / 2, h / 2 + 2, ink.cyan, 14);
    };
}

export function paintPortalSign(): Painter {
    return (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.fillStyle = "rgba(4,14,28,0.85)";
        chamfer(ctx, 6, 6, w - 12, h - 12, h * 0.3);
        ctx.fill();
        ctx.shadowColor = ink.mint;
        ctx.shadowBlur = 20;
        ctx.strokeStyle = ink.mint;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.restore();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        fit(ctx, "CONTACT ME", w * 0.84, h * 0.5);
        glowText(ctx, "CONTACT ME", w / 2, h / 2 + 2, ink.mint, 18);
    };
}

export type ContactGlyph = "github" | "linkedin" | "email" | "resume" | "website" | "other";

/** Round badges that orbit the portal. Drawn shapes, not brand artwork. */
export function paintContactBadge(glyph: ContactGlyph, label: string): Painter {
    return (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const cy = h * 0.42;
        const r = h * 0.34;
        ctx.save();
        ctx.shadowColor = ink.cyan;
        ctx.shadowBlur = 18;
        ctx.fillStyle = "rgba(6,24,44,0.85)";
        ctx.strokeStyle = ink.cyan;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = ink.white;
        ctx.fillStyle = ink.white;
        ctx.lineWidth = 6;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        const s = r * 0.5;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (glyph === "email") {
            ctx.strokeRect(cx - s, cy - s * 0.65, s * 2, s * 1.3);
            ctx.beginPath();
            ctx.moveTo(cx - s, cy - s * 0.65);
            ctx.lineTo(cx, cy + s * 0.1);
            ctx.lineTo(cx + s, cy - s * 0.65);
            ctx.stroke();
        } else if (glyph === "resume") {
            ctx.strokeRect(cx - s * 0.7, cy - s, s * 1.4, s * 2);
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.moveTo(cx - s * 0.4, cy - s * 0.4 + i * s * 0.45);
                ctx.lineTo(cx + s * 0.4, cy - s * 0.4 + i * s * 0.45);
                ctx.stroke();
            }
        } else if (glyph === "github") {
            ctx.font = font(700, s * 1.2, true);
            ctx.fillText("</>", cx, cy + 2);
        } else if (glyph === "linkedin") {
            ctx.font = font(700, s * 1.5);
            ctx.fillText("in", cx, cy + 2);
        } else {
            ctx.beginPath();
            ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
            ctx.moveTo(cx - s * 0.9, cy);
            ctx.lineTo(cx + s * 0.9, cy);
            ctx.stroke();
        }

        ctx.font = font(700, h * 0.12);
        ctx.fillStyle = ink.cyan;
        fit(ctx, label.toUpperCase(), w * 0.96, h * 0.12);
        ctx.fillText(label.toUpperCase(), cx, h * 0.9);
    };
}

export function paintDockDoor(): Painter {
    return (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        fit(ctx, "DOCK 00 · SEALED", w * 0.9, h * 0.4);
        glowText(ctx, "DOCK 00 · SEALED", w / 2, h / 2, ink.violet, 12);
    };
}

export function paintMarquee(text: string, color = ink.violet): Painter {
    return (ctx, w, h) => {
        const gradient = ctx.createLinearGradient(0, 0, w, 0);
        gradient.addColorStop(0, "#1a0636");
        gradient.addColorStop(0.5, "#2a0b52");
        gradient.addColorStop(1, "#1a0636");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, h);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        fit(ctx, text.toUpperCase(), w * 0.88, h * 0.62);
        glowText(ctx, text.toUpperCase(), w / 2, h / 2 + 2, color, 16);
    };
}

/** Section number and arrows painted on the deck, read walking in. */
export function paintDeckMark(number: number): Painter {
    return (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = ink.cyan;
        ctx.lineWidth = w * 0.03;
        for (let i = 0; i < 3; i++) {
            const y = h * (0.1 + i * 0.11);
            ctx.globalAlpha = 0.9 - i * 0.28;
            ctx.beginPath();
            ctx.moveTo(w * 0.32, y + h * 0.1);
            ctx.lineTo(w * 0.5, y);
            ctx.lineTo(w * 0.68, y + h * 0.1);
            ctx.stroke();
        }
        ctx.globalAlpha = 0.75;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = font(700, h * 0.42);
        ctx.fillStyle = ink.cyan;
        ctx.fillText(String(number).padStart(2, "0"), w / 2, h * 0.7);
        ctx.fillRect(w * 0.18, h * 0.93, w * 0.64, h * 0.018);
        ctx.globalAlpha = 1;
    };
}
