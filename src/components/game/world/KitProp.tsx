"use client";

import type { ThreeElements } from "@react-three/fiber";
import type * as THREE from "three";
import { KIT, kitPart, type Finish, type Prop } from "@/components/game/world/kit";
import { sharedMaterials } from "@/components/game/world/materials";

const finishes: Record<string, THREE.Material> = {
    dark: sharedMaterials.paintDark,
    light: sharedMaterials.metalLight,
    metal: sharedMaterials.steel,
    cable: sharedMaterials.metal,
    white: sharedMaterials.whitePlastic,
    screen: sharedMaterials.screenOff,
    gold: sharedMaterials.gold,
    glow: sharedMaterials.glowCyan,
    violet: sharedMaterials.glowViolet,
    red: sharedMaterials.buttonRed,
    yellow: sharedMaterials.buttonYellow,
    green: sharedMaterials.buttonGreen,
    cyan: sharedMaterials.buttonCyan,
};

/** A modelled prop in the shared finishes; pass `materials` to change some of them. */
export function KitProp<P extends Prop>({ prop, materials, ...group }: ThreeElements["group"] & { prop: P; materials?: Partial<Record<Finish<P>, THREE.Material>> }) {
    return (
        <group {...group}>
            {(KIT[prop] as readonly Finish<P>[]).map((finish) => (
                <mesh key={String(finish)} geometry={kitPart(prop, finish)} material={materials?.[finish] ?? finishes[String(finish)]} />
            ))}
        </group>
    );
}
