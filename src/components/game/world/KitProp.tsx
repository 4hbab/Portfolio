"use client";

import type { ThreeElements } from "@react-three/fiber";
import type * as THREE from "three";
import { KIT, kitParts, type Finish, type Prop } from "@/components/game/world/kit";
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

/**
 * A modelled prop in the shared finishes; pass `materials` to change some of
 * them. Finishes that end up with the same material are drawn as one mesh.
 */
export function KitProp<P extends Prop>({ prop, materials, ...group }: ThreeElements["group"] & { prop: P; materials?: Partial<Record<Finish<P>, THREE.Material>> }) {
    const byMaterial = new Map<THREE.Material, Finish<P>[]>();
    for (const finish of KIT[prop] as readonly Finish<P>[]) {
        const material = materials?.[finish] ?? finishes[String(finish)];
        const shared = byMaterial.get(material);
        if (shared) shared.push(finish);
        else byMaterial.set(material, [finish]);
    }
    return (
        <group {...group}>
            {Array.from(byMaterial, ([material, shared]) => (
                <mesh key={shared.join("+")} geometry={kitParts(prop, shared)} material={material} matrixAutoUpdate={false} />
            ))}
        </group>
    );
}
