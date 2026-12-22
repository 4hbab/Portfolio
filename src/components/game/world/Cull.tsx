"use client";

import { createContext, use, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useFrame, type RenderCallback } from "@react-three/fiber";
import { Object3D, type Group } from "three";
import { fx } from "@/components/game/state/runtime";

/** Past this the fog has swallowed a station almost completely. */
export const DRAW_DISTANCE = 48;
/** The title and inspect cameras can look back a little way. */
const BEHIND = 20;

const CulledGroup = createContext<RefObject<Group | null> | null>(null);

/**
 * Hides its children while the camera is too far from `z` to see them. The
 * corridor is one straight line, so distance along it is enough, and one
 * flag on a group skips every mesh below it.
 *
 * Hidden groups cost nothing per frame either: their matrices are left alone,
 * and animations inside should use `useVisibleFrame` so they stop too.
 *
 * Never put a light inside: changing the number of visible lights makes
 * three.js recompile every lit material.
 */
export function Cull({ z, distance = DRAW_DISTANCE, children }: { z: number; distance?: number; children: ReactNode }) {
    const group = useRef<Group>(null);

    useLayoutEffect(() => {
        const object = group.current;
        if (!object) return;
        // three.js walks invisible objects too. The frame loop sets `visible`
        // before the render, so a group is up to date again when it reappears.
        object.updateMatrixWorld = function (force) {
            if (this.visible) Object3D.prototype.updateMatrixWorld.call(this, force);
        };
    }, []);

    useFrame(({ camera }) => {
        if (!group.current) return;
        const ahead = camera.position.z - z;
        group.current.visible = !fx.warm || (ahead < distance && ahead > -BEHIND);
    });

    return (
        <CulledGroup value={group}>
            <group ref={group}>{children}</group>
        </CulledGroup>
    );
}

/** `useFrame`, skipped while the surrounding `Cull` (if there is one) is hidden. */
export function useVisibleFrame(callback: RenderCallback) {
    const group = use(CulledGroup);
    useFrame((state, delta, frame) => {
        if (group?.current?.visible === false) return;
        callback(state, delta, frame);
    });
}
