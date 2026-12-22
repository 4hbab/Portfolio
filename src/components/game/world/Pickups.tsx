"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Level } from "@/components/game/level/level";
import { fx } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { DRAW_DISTANCE } from "@/components/game/world/Cull";
import { kitPart } from "@/components/game/world/kit";
import { KitProp } from "@/components/game/world/KitProp";
import { holoTime, palette, shaftMaterial, sharedMaterials } from "@/components/game/world/materials";
import { radialTexture } from "@/components/game/world/textures";

const dummy = new THREE.Object3D();
const BURST_POOL = 10;
const UPDRAFT_RINGS = 3;
const padMaterials = { glow: sharedMaterials.glowGold };

/**
 * The bolts as one instanced mesh, spinning and bobbing. Only those still there
 * and near enough to see are animated, uploaded and drawn.
 */
export function Bolts({ level }: { level: Level }) {
    const mesh = useRef<THREE.InstancedMesh>(null);
    const halo = useRef<THREE.InstancedMesh>(null);
    const geometry = kitPart("bolt", "gold");
    // Instanced, so not the shared one: see `sharedMaterials`.
    const boltMaterial = useMemo(() => sharedMaterials.gold.clone(), []);
    const haloMaterial = useMemo(() => new THREE.MeshBasicMaterial({
        map: radialTexture("rgba(255,201,74,0.55)", "rgba(255,201,74,0)"),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
    }), []);
    /** Time each bolt was picked up, for the pop-and-vanish. */
    const takenAt = useRef(new Map<string, number>());

    useLayoutEffect(() => {
        // Bolts already taken stay gone: no second pop when the content reloads.
        takenAt.current = new Map(Object.keys(useGame.getState().collected).map((id) => [id, -Infinity]));
    }, [level]);

    useFrame((state) => {
        const t = state.clock.elapsedTime;
        const { collected, reducedMotion } = useGame.getState();
        const camera = state.camera;
        const boltMesh = mesh.current;
        const haloMesh = halo.current;
        if (!boltMesh || !haloMesh) return;
        let drawn = 0;
        for (let i = 0; i < level.bolts.length; i++) {
            const bolt = level.bolts[i];
            let scale = 1;
            let lift = 0;
            if (collected[bolt.id]) {
                const at = takenAt.current.get(bolt.id) ?? t;
                if (!takenAt.current.has(bolt.id)) takenAt.current.set(bolt.id, t);
                const k = (t - at) / 0.28;
                scale = k >= 1 ? 0 : 1 + Math.sin(k * Math.PI) * 0.6 - k;
                lift = Math.min(k, 1) * 0.9;
            } else if (takenAt.current.size > 0) {
                // Back in place after "Play again", ready to pop once more.
                takenAt.current.delete(bolt.id);
            }
            const ahead = camera.position.z - bolt.z;
            if (scale <= 0 || (fx.warm && (ahead > DRAW_DISTANCE || ahead < -1))) continue;
            const bob = reducedMotion ? 0 : Math.sin(t * 2.2 + i * 0.7) * 0.07;
            dummy.position.set(bolt.x, bolt.y + bob + lift, bolt.z);
            dummy.rotation.set(0, (reducedMotion ? 0.6 : t * 2.4) + i * 0.9, 0);
            dummy.scale.setScalar(scale);
            dummy.updateMatrix();
            boltMesh.setMatrixAt(drawn, dummy.matrix);

            dummy.quaternion.copy(camera.quaternion);
            dummy.scale.setScalar(scale * 0.85);
            dummy.updateMatrix();
            haloMesh.setMatrixAt(drawn, dummy.matrix);
            drawn += 1;
        }
        for (const instances of [boltMesh, haloMesh]) {
            instances.count = drawn;
            instances.instanceMatrix.clearUpdateRanges();
            instances.instanceMatrix.addUpdateRange(0, drawn * 16);
            if (drawn > 0) instances.instanceMatrix.needsUpdate = true;
        }
    });

    return (
        <>
            <instancedMesh ref={mesh} args={[geometry, boltMaterial, level.bolts.length]} frustumCulled={false} />
            <instancedMesh ref={halo} args={[undefined, haloMaterial, level.bolts.length]} frustumCulled={false}>
                <planeGeometry args={[0.9, 0.9]} />
            </instancedMesh>
        </>
    );
}

/** Pickup sparkles: a small pool of expanding rings and flashes. */
export function PickupBursts() {
    const pool = useRef<THREE.Group>(null);
    const lives = useRef<number[]>(Array(BURST_POOL).fill(1));
    const material = useMemo(() => new THREE.MeshBasicMaterial({
        map: radialTexture("rgba(255,230,160,1)", "rgba(255,201,74,0)"),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        color: palette.gold.clone().multiplyScalar(1.5),
    }), []);
    const ring = useMemo(() => new THREE.MeshBasicMaterial({ color: palette.gold.clone().multiplyScalar(2), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }), []);
    const slots = useMemo(() => Array.from({ length: BURST_POOL }, () => ({ flash: material.clone(), halo: ring.clone() })), [material, ring]);

    useFrame((state, delta) => {
        const group = pool.current;
        if (!group) return;
        while (fx.bursts.length) {
            const burst = fx.bursts.shift();
            if (!burst) break;
            const index = lives.current.indexOf(Math.max(...lives.current));
            lives.current[index] = 0;
            group.children[index].position.set(burst.x, burst.y, burst.z);
        }
        group.children.forEach((child, i) => {
            const life = Math.min(1, lives.current[i] + delta / 0.45);
            lives.current[i] = life;
            // Spent ones are fully transparent: drawing them while the title loads
            // compiles their shader then, not at the first pickup.
            child.visible = life < 1 || !fx.warm;
            if (!child.visible) return;
            child.quaternion.copy(state.camera.quaternion);
            const [flash, halo] = child.children as THREE.Mesh[];
            flash.scale.setScalar(0.6 + life * 0.8);
            (flash.material as THREE.MeshBasicMaterial).opacity = 1 - life;
            halo.scale.setScalar(0.3 + life * 1.4);
            (halo.material as THREE.MeshBasicMaterial).opacity = (1 - life) * 0.9;
        });
    });

    return (
        <group ref={pool}>
            {slots.map((slot, i) => (
                <group key={i} visible={false}>
                    <mesh material={slot.flash}>
                        <planeGeometry args={[0.9, 0.9]} />
                    </mesh>
                    <mesh material={slot.halo}>
                        <ringGeometry args={[0.28, 0.32, 32]} />
                    </mesh>
                </group>
            ))}
        </group>
    );
}

/** Launch pads: arrowed plates with an updraft glow. */
export function JumpPads({ level }: { level: Level }) {
    const beams = useRef<THREE.Group>(null);
    const beam = useMemo(() => shaftMaterial(palette.gold, 0.3), []);
    useFrame(() => {
        if (useGame.getState().reducedMotion) return;
        // Rings riding the updraft, shrinking as they climb.
        beams.current?.children.forEach((pad) => {
            pad.children.slice(-UPDRAFT_RINGS).forEach((ring, i) => {
                const rise = (holoTime.value * 0.7 + i / UPDRAFT_RINGS) % 1;
                ring.position.y = 0.1 + rise * 2;
                ring.scale.setScalar(1 - rise * rise);
            });
        });
    });
    return (
        <group ref={beams}>
            {level.pads.map((pad) => (
                <group key={pad.id} position={[pad.x, 0, pad.z]}>
                    <KitProp prop="pad" materials={padMaterials} />
                    <mesh material={beam} position={[0, 1.2, 0]}>
                        <cylinderGeometry args={[0.62, 0.5, 2.3, 32, 1, true]} />
                    </mesh>
                    {Array.from({ length: UPDRAFT_RINGS }, (_, i) => (
                        <mesh key={i} material={sharedMaterials.glowGold} position={[0, 0.4 + i * 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                            <torusGeometry args={[0.46, 0.012, 6, 40]} />
                        </mesh>
                    ))}
                </group>
            ))}
        </group>
    );
}
