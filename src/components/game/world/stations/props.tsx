"use client";

import { useMemo, useRef } from "react";
import type { ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { useGame } from "@/components/game/state/store";
import { useVisibleFrame } from "@/components/game/world/Cull";
import { HoloPanel } from "@/components/game/world/HoloPanel";
import { KitProp } from "@/components/game/world/KitProp";
import { glow, holoTime, palette, shaftMaterial, sharedMaterials } from "@/components/game/world/materials";
import type { Painter } from "@/components/game/world/paint";

type GroupProps = ThreeElements["group"];

/** A floor projector: base, glowing lens, and a soft beam up to its hologram. */
export function Projector({ height = 1.2, radius = 0.42, color = palette.cyan, ...group }: GroupProps & { height?: number; radius?: number; color?: THREE.Color }) {
    const beam = useMemo(() => shaftMaterial(color, 0.4), [color]);
    const lens = useMemo(() => glow(color), [color]);
    return (
        <group {...group}>
            <KitProp prop="projector" materials={{ lens }} scale={[radius / 0.42, 1, radius / 0.42]} />
            <mesh material={beam} position={[0, 0.19 + height / 2, 0]}>
                <cylinderGeometry args={[radius * 1.05, radius * 0.7, height, 32, 1, true]} />
            </mesh>
        </group>
    );
}

/** A spinning gear, the corridor's recurring decoration. */
export function Gear({ radius = 0.32, speed = 0.8, ...group }: GroupProps & { radius?: number; speed?: number }) {
    const ref = useRef<THREE.Group>(null);
    useVisibleFrame((_, delta) => {
        if (ref.current && !useGame.getState().reducedMotion) ref.current.rotation.z += delta * speed;
    });
    return (
        <group {...group}>
            <group ref={ref} scale={radius}>
                <KitProp prop="gear" />
            </group>
        </group>
    );
}

/** A gold cup on a stem, for the trophy pedestal and the trophy case. */
export function Trophy({ spin = true, ...group }: GroupProps & { spin?: boolean }) {
    const ref = useRef<THREE.Group>(null);
    useVisibleFrame((_, delta) => {
        if (spin && ref.current && !useGame.getState().reducedMotion) ref.current.rotation.y += delta * 0.9;
    });
    return (
        <group {...group}>
            <group ref={ref}>
                <KitProp prop="trophy" />
            </group>
        </group>
    );
}

/** A plinth with inset panels and a light band, modelled 0.8 wide and 0.9 tall. */
export function Pedestal({ width = 0.8, height = 0.9, depth = 0.8, ...group }: GroupProps & { width?: number; height?: number; depth?: number }) {
    return (
        <group {...group}>
            <KitProp prop="pedestal" scale={[width / 0.8, height / 0.9, depth / 0.8]} />
        </group>
    );
}

/**
 * An arcade cabinet facing +Z in its own space: marquee, screen, control deck
 * with a stick and buttons. The screen is a hologram-shaded canvas.
 */
export function ArcadeCabinet({ screen, marquee, stationId, accent = palette.violet, ...group }: GroupProps & { screen: Painter; marquee: Painter; stationId?: string; accent?: THREE.Color }) {
    const materials = useMemo(() => ({ trim: glow(accent, 2.3), metal: sharedMaterials.paint }), [accent]);
    return (
        <group {...group}>
            <KitProp prop="arcade" materials={materials} />
            <HoloPanel width={0.9} height={0.68} paint={screen} stationId={stationId} resolution={420} intensity={1.05} position={[0, 1.42, 0.444]} rotation={[-0.18, 0, 0]} />
            <HoloPanel width={1.02} height={0.29} paint={marquee} resolution={360} position={[0, 1.995, 0.56]} />
        </group>
    );
}

/** A hologram that bobs and slowly turns above a projector. */
export function Hover({ amplitude = 0.06, speed = 1.2, turn = 0, children, ...group }: GroupProps & { amplitude?: number; speed?: number; turn?: number }) {
    const ref = useRef<THREE.Group>(null);
    useVisibleFrame((_, delta) => {
        if (!ref.current || useGame.getState().reducedMotion) return;
        ref.current.position.y = Math.sin(holoTime.value * speed) * amplitude;
        ref.current.rotation.y += delta * turn;
    });
    return (
        <group {...group}>
            <group ref={ref}>{children}</group>
        </group>
    );
}
