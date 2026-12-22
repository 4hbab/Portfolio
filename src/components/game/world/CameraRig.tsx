"use client";

import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CORRIDOR, focusPose, stationById } from "@/components/game/level/level";
import { fx, player } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";

const desiredPosition = new THREE.Vector3();
const desiredTarget = new THREE.Vector3();
const panelPoint = new THREE.Vector3();
const { damp } = THREE.MathUtils;

/** The dialog is a side drawer on wide screens and a bottom sheet on narrow ones. */
export function dialogLayout(width: number): "side" | "sheet" {
    return width >= 900 ? "side" : "sheet";
}

/**
 * Third-person follow camera. Trails the bot down the corridor, leans toward
 * a display as the bot approaches it, frames the display when it is
 * inspected, and swings round for the title screen and the victory dance.
 */
export function CameraRig() {
    const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
    const size = useThree((state) => state.size);
    const target = useRef(new THREE.Vector3(0, 1.2, -4));
    const lean = useRef(0);

    useFrame((state, rawDelta) => {
        const delta = Math.min(rawDelta, 1 / 20);
        const game = useGame.getState();
        const level = game.level;
        if (!level) return;
        const pos = player.position;
        const t = state.clock.elapsedTime;
        const portrait = size.width < size.height;
        const layout = dialogLayout(size.width);
        let fov = portrait ? 64 : 50;
        let lambda = 3.4;

        const inspected = game.dialog && game.dialog !== "help" ? stationById(level, game.dialog) : undefined;

        if (game.phase === "boot") {
            // Title shot: in front of the bot, which sits to one side of the copy.
            const sway = game.reducedMotion ? 0 : Math.sin(t * 0.25) * 0.35;
            if (portrait) {
                // The copy fills the lower part of the screen; aim low to lift the bot above it.
                // Any further back and the camera would be behind the dock wall.
                desiredPosition.set(pos.x + 0.6 + sway, 1.0, pos.z + 5.2);
                desiredTarget.set(pos.x, -1.1, pos.z);
            } else {
                desiredPosition.set(pos.x + 1.1 + sway, 1.25, pos.z + 3.6);
                desiredTarget.set(pos.x - 1.15, 0.95, pos.z);
            }
            fov = portrait ? 58 : 42;
            lambda = 2;
        } else if (inspected) {
            const pose = focusPose(inspected, layout);
            desiredPosition.set(...pose.position);
            desiredTarget.set(...pose.target);
            fov = portrait ? 62 : 48;
            lambda = 3;
        } else {
            // Follow: behind and above, leaning toward the active display.
            const active = stationById(level, game.activeStation);
            let weight = 0;
            if (active && active.side !== 0) {
                const distance = Math.hypot(active.side * 1.7 - pos.x, active.z - pos.z);
                weight = THREE.MathUtils.smoothstep(active.radius + 0.4 - distance, 0, 1.6);
                panelPoint.set(active.side * CORRIDOR.panelX, active.focusY, active.z);
            }
            lean.current = damp(lean.current, weight, 2.5, delta);
            const w = lean.current;
            const side = active?.side ?? 0;

            const back = portrait ? 6.6 : 5.3;
            const height = portrait ? 2.9 : 2.35;
            // Never behind the dock wall, which would hide the corridor.
            const z = Math.min(pos.z + back - 0.8 * w, level.backZ - 0.3);
            desiredPosition.set(pos.x * 0.55 - side * 0.9 * w, height + pos.y * 0.45, z);
            desiredTarget.set(pos.x * 0.6, 1.25 + pos.y * 0.35, pos.z - 5.5);
            if (w > 0) desiredTarget.lerp(panelPoint, 0.42 * w);
            fov = (portrait ? 64 : 52) - 6 * w;
            if (game.travel) fov += 8;
        }

        if (game.reducedMotion) lambda = Math.max(lambda, 9);
        if (fx.snapCamera) {
            camera.position.copy(desiredPosition);
            target.current.copy(desiredTarget);
            fx.snapCamera = false;
        } else {
            camera.position.x = damp(camera.position.x, desiredPosition.x, lambda, delta);
            camera.position.y = damp(camera.position.y, desiredPosition.y, lambda, delta);
            camera.position.z = damp(camera.position.z, desiredPosition.z, lambda * 1.3, delta);
            target.current.x = damp(target.current.x, desiredTarget.x, lambda * 1.2, delta);
            target.current.y = damp(target.current.y, desiredTarget.y, lambda * 1.2, delta);
            target.current.z = damp(target.current.z, desiredTarget.z, lambda * 1.2, delta);
        }

        // Landing and launch shake, never with reduced motion.
        if (fx.shake > 0.001 && !game.reducedMotion) {
            camera.position.x += (Math.random() - 0.5) * fx.shake;
            camera.position.y += (Math.random() - 0.5) * fx.shake;
        }
        fx.shake = damp(fx.shake, 0, 9, delta);

        camera.lookAt(target.current);
        const nextFov = damp(camera.fov, fov, 3, delta);
        if (Math.abs(nextFov - camera.fov) > 0.01) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
        }
    });

    return null;
}
