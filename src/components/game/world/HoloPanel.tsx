"use client";

import { useEffect, useState } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { useGame } from "@/components/game/state/store";
import { hologramMaterial } from "@/components/game/world/materials";
import { loadPaintFonts, type Painter } from "@/components/game/world/paint";

let fontsReady: Promise<void> | null = null;
/** One font load for every panel; panels paint once now and again when it lands. */
export function paintFontsReady() {
    fontsReady ??= loadPaintFonts();
    return fontsReady;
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
};

/**
 * A flat display whose face is drawn by a canvas painter and shown through
 * the hologram shader (scanlines, sweep, flicker).
 */
export function HoloPanel({ width, height, paint, resolution = 200, stationId, intensity = 1.15, ...mesh }: HoloPanelProps) {
    const [parts] = useState(() => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.min(2048, Math.round(width * resolution));
        canvas.height = Math.min(2048, Math.round(height * resolution));
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        const material = hologramMaterial(texture, intensity);
        const geometry = new THREE.PlaneGeometry(width, height);
        return { canvas, texture, material, geometry };
    });

    useEffect(() => {
        let alive = true;
        const draw = () => {
            const ctx = parts.canvas.getContext("2d");
            if (!ctx || !alive) return;
            ctx.save();
            paint(ctx, parts.canvas.width, parts.canvas.height);
            ctx.restore();
            parts.texture.needsUpdate = true;
        };
        draw();
        void paintFontsReady().then(draw);
        return () => {
            alive = false;
        };
    }, [paint, parts]);

    useEffect(() => () => {
        parts.texture.dispose();
        parts.material.dispose();
        parts.geometry.dispose();
    }, [parts]);

    useFrame((_, delta) => {
        if (!stationId) return;
        const { activeStation, dialog } = useGame.getState();
        const target = activeStation === stationId || dialog === stationId ? 1 : 0;
        const uniform = parts.material.uniforms.highlight;
        uniform.value = THREE.MathUtils.damp(uniform.value, target, 6, delta);
    });

    return <mesh geometry={parts.geometry} material={parts.material} {...mesh} />;
}
