"use client";

import { useEffect, useState } from "react";
import { useThree, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { useGame } from "@/components/game/state/store";
import { useVisibleFrame } from "@/components/game/world/Cull";
import { hologramMaterial } from "@/components/game/world/materials";
import { loadPaintFonts, type Painter } from "@/components/game/world/paint";

/** How long signage waits for its fonts before drawing with a fallback. */
const FONT_WAIT_MS = 3000;
/** Main-thread time a frame may spend drawing signage. */
const PAINT_BUDGET_MS = 6;

let fontsReady: Promise<void> | null = null;
/** One font load for every panel, given up on after a while. */
function paintFontsReady() {
    fontsReady ??= Promise.race([loadPaintFonts(), new Promise<void>((resolve) => setTimeout(resolve, FONT_WAIT_MS))]);
    return fontsReady;
}

/**
 * Drawing some forty canvases in one go would freeze the title screen, so
 * they queue, in mount order (nearest first), and each frame does a few.
 */
const paintQueue = new Set<() => void>();
let pumping = false;

function pump() {
    const until = performance.now() + PAINT_BUDGET_MS;
    for (const job of paintQueue) {
        paintQueue.delete(job);
        try {
            job();
        } catch (error) {
            // One blank sign is better than a queue, and a title screen, that never finishes.
            console.error("Could not draw a display.", error);
        }
        if (performance.now() >= until) break;
    }
    if (paintQueue.size > 0) requestAnimationFrame(pump);
    else pumping = false;
}

function enqueuePaint(job: () => void) {
    paintQueue.add(job);
    void paintFontsReady().then(() => {
        if (pumping || paintQueue.size === 0) return;
        pumping = true;
        requestAnimationFrame(pump);
    });
}

/** True once every mounted panel is drawn and on the GPU. */
export function panelsPainted() {
    return paintQueue.size === 0;
}

type HoloPanelProps = Omit<ThreeElements["mesh"], "args"> & {
    width: number;
    height: number;
    /** Must be referentially stable (memoise it): a new painter repaints. */
    paint: Painter;
    /** Canvas pixels per world unit. */
    resolution?: number;
    /** Brightens while this station is the active or inspected one. */
    stationId?: string;
    intensity?: number;
    fogDensity?: number;
    nearFade?: number;
};

/**
 * A flat display whose face is drawn by a canvas painter and shown through
 * the hologram shader (scanlines, sweep, flicker).
 */
export function HoloPanel({ width, height, paint, resolution = 200, stationId, intensity, fogDensity, nearFade, ...mesh }: HoloPanelProps) {
    const gl = useThree((state) => state.gl);
    const [parts] = useState(() => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.min(2048, Math.round(width * resolution));
        canvas.height = Math.min(2048, Math.round(height * resolution));
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        const material = hologramMaterial(texture, { intensity, fogDensity, nearFade });
        const geometry = new THREE.PlaneGeometry(width, height);
        return { canvas, texture, material, geometry };
    });

    useEffect(() => {
        const draw = () => {
            const ctx = parts.canvas.getContext("2d");
            if (!ctx) return;
            ctx.save();
            paint(ctx, parts.canvas.width, parts.canvas.height);
            ctx.restore();
            parts.texture.needsUpdate = true;
            // Upload now rather than in the frame that first shows it.
            gl.initTexture(parts.texture);
        };
        enqueuePaint(draw);
        return () => {
            paintQueue.delete(draw);
        };
    }, [paint, parts, gl]);

    useEffect(() => () => {
        parts.texture.dispose();
        parts.material.dispose();
        parts.geometry.dispose();
    }, [parts]);

    useVisibleFrame((_, delta) => {
        if (!stationId) return;
        const { activeStation, dialog } = useGame.getState();
        const target = activeStation === stationId || dialog === stationId ? 1 : 0;
        const uniform = parts.material.uniforms.highlight;
        uniform.value = THREE.MathUtils.damp(uniform.value, target, 6, delta);
    });

    return <mesh geometry={parts.geometry} material={parts.material} {...mesh} />;
}
