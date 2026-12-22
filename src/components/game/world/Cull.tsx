"use client";

import { useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { fx } from "@/components/game/state/runtime";

/** Past this the fog has swallowed a station almost completely. */
export const DRAW_DISTANCE = 48;
/** The title and inspect cameras can look back a little way. */
const BEHIND = 20;

/**
 * Hides its children while the camera is too far from `z` to see them. The
 * corridor is one straight line, so distance along it is enough, and one
 * flag on a group skips every mesh below it.
 *
 * Never put a light inside: changing the number of visible lights makes
 * three.js recompile every lit material.
 */
export function Cull({ z, children }: { z: number; children: ReactNode }) {
    const group = useRef<Group>(null);
    useFrame(({ camera }) => {
        if (!group.current) return;
        const ahead = camera.position.z - z;
        group.current.visible = !fx.warm || (ahead < DRAW_DISTANCE && ahead > -BEHIND);
    });
    return <group ref={group}>{children}</group>;
}
