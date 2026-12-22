"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RobotDriver } from "@/components/game/state/runtime";
import { useVisibleFrame } from "@/components/game/world/Cull";
import { KitProp } from "@/components/game/world/KitProp";
import { beamMaterial, glow, palette } from "@/components/game/world/materials";

/**
 * BYTE, the player character: an original little service robot. One
 * modelled part per joint from the prop kit, animated procedurally (walk
 * cycle, hop, hover jets, wave, victory dance).
 */

const { damp } = THREE.MathUtils;

function robotMaterials(hologram: boolean) {
    if (hologram) {
        const holo = beamMaterial(palette.cyan, 0.42);
        const bright = beamMaterial(palette.cyan, 0.9);
        return { shell: holo, accent: holo, visor: beamMaterial(new THREE.Color("#0a3a66"), 0.5), metal: holo, eye: bright, light: bright, flame: bright };
    }
    return {
        shell: new THREE.MeshPhysicalMaterial({ color: "#f4f7fb", roughness: 0.26, metalness: 0.02, clearcoat: 1, clearcoatRoughness: 0.12 }),
        accent: new THREE.MeshPhysicalMaterial({ color: "#1d5cff", roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 }),
        visor: new THREE.MeshPhysicalMaterial({ color: "#04060c", roughness: 0.06, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.03 }),
        metal: new THREE.MeshStandardMaterial({ color: "#8d97a8", roughness: 0.3, metalness: 0.9 }),
        eye: glow(palette.cyan, 3.2),
        light: glow(palette.cyan, 2.6),
        flame: beamMaterial(palette.cyan, 0.85),
    };
}

function buildEyes(source: THREE.BufferGeometry, y: number, z: number) {
    const pair = [-1, 1].map((side) => source.clone().scale(1, 1, 0.45).rotateY(side * 0.32).translate(side * 0.13, y, z));
    const merged = mergeGeometries(pair);
    if (!merged) throw new Error("Robot eye geometry failed to merge");
    return merged;
}

function buildFace() {
    const flame = new THREE.ConeGeometry(0.05, 0.34, 12, 1, true);
    flame.translate(0, -0.17, 0);
    flame.rotateX(Math.PI);
    return {
        eyes: buildEyes(new THREE.CapsuleGeometry(0.042, 0.07, 6, 12), 0, 0.4),
        happy: buildEyes(new THREE.TorusGeometry(0.05, 0.016, 8, 20, Math.PI), 0, 0.41),
        tip: new THREE.SphereGeometry(0.052, 16, 12),
        flame,
    };
}

let shared: ReturnType<typeof buildFace> | null = null;
/** The small moving parts, once for BYTE and all of the hologram bots. */
function faceGeometries() {
    shared ??= buildFace();
    return shared;
}

export function Robot({ driver, hologram = false }: { driver: RobotDriver; hologram?: boolean }) {
    const m = useMemo(() => robotMaterials(hologram), [hologram]);
    const g = faceGeometries();

    const body = useRef<THREE.Group>(null);
    const torso = useRef<THREE.Group>(null);
    const head = useRef<THREE.Group>(null);
    const antenna = useRef<THREE.Group>(null);
    const armL = useRef<THREE.Group>(null);
    const armR = useRef<THREE.Group>(null);
    const legL = useRef<THREE.Group>(null);
    const legR = useRef<THREE.Group>(null);
    const eyes = useRef<THREE.Mesh>(null);
    const happy = useRef<THREE.Mesh>(null);
    const flameL = useRef<THREE.Mesh>(null);
    const flameR = useRef<THREE.Mesh>(null);
    const jetLight = useRef<THREE.PointLight>(null);
    const tip = useRef<THREE.Mesh>(null);

    const anim = useRef({ phase: 0, walk: 0, air: 0, wave: 0, dance: 0, boost: 0, blinkAt: 2, sway: 0, swayVel: 0, look: 0 });

    useVisibleFrame((state, rawDelta) => {
        const delta = Math.min(rawDelta, 1 / 20);
        const t = state.clock.elapsedTime;
        const a = anim.current;
        const d = driver;

        const walkTarget = d.grounded && (d.mode === "walk" || d.mode === "boost") ? Math.min(d.speed / 3.2, 1) : 0;
        a.walk = damp(a.walk, walkTarget, 10, delta);
        a.air = damp(a.air, d.grounded ? 0 : 1, 14, delta);
        a.wave = damp(a.wave, d.mode === "wave" ? 1 : 0, 6, delta);
        a.dance = damp(a.dance, d.mode === "dance" ? 1 : 0, 5, delta);
        a.boost = damp(a.boost, d.mode === "boost" ? 1 : 0, 6, delta);
        a.phase += delta * (4 + d.speed * 2.6) * (a.walk > 0.02 ? 1 : 0);
        a.look = damp(a.look, d.look, 5, delta);

        const s = Math.sin(a.phase);
        const breathe = Math.sin(t * 2.1) * 0.012;
        const danceHop = Math.abs(Math.sin(t * 6.2)) * 0.2 * a.dance;

        if (body.current) {
            body.current.position.y = Math.abs(s) * 0.07 * a.walk + breathe + danceHop;
            body.current.rotation.y = Math.sin(t * 3.1) * 0.7 * a.dance;
            // Squash and stretch: stretch on the way up, squash on landing.
            const stretch = THREE.MathUtils.clamp(d.vy * 0.018, -0.08, 0.12) * a.air;
            const land = d.sinceLanding < 0.2 ? (1 - d.sinceLanding / 0.2) * 0.16 : 0;
            const sy = 1 + stretch - land;
            const sxz = 1 - stretch * 0.5 + land * 0.6;
            body.current.scale.set(sxz, sy, sxz);
        }
        if (torso.current) {
            torso.current.rotation.x = 0.1 * a.walk + 0.32 * a.boost + Math.sin(t * 6.2) * 0.08 * a.dance;
            torso.current.rotation.z = Math.cos(a.phase) * 0.05 * a.walk;
        }
        if (head.current) {
            head.current.rotation.y = a.look + Math.sin(t * 0.7) * 0.06 * (1 - a.walk);
            head.current.rotation.z = Math.sin(t * 0.9) * 0.04 + 0.18 * a.wave * Math.sin(t * 2) + Math.sin(t * 6.2) * 0.12 * a.dance;
            head.current.rotation.x = -0.12 * a.boost - 0.08 * a.air;
        }

        // Legs swing in opposition; tuck in the air; kick while dancing.
        const legSwing = s * 0.8 * a.walk;
        const kick = Math.sin(t * 6.2) * 0.6 * a.dance;
        if (legL.current) legL.current.rotation.x = legSwing - 0.45 * a.air + kick - 0.5 * a.boost;
        if (legR.current) legR.current.rotation.x = -legSwing + 0.3 * a.air - kick - 0.5 * a.boost;

        // Arms: swing while walking, flare up in the air, wave, pump to the beat.
        const armSwing = s * 0.85 * a.walk;
        const pump = Math.sin(t * 12.4);
        if (armL.current) {
            armL.current.rotation.x = -armSwing + 0.9 * a.boost;
            armL.current.rotation.z = 0.12 + 0.9 * a.air + (1.9 + pump * 0.5) * a.dance;
        }
        if (armR.current) {
            const wave = (2.5 + Math.sin(t * 11) * 0.4) * a.wave;
            armR.current.rotation.x = armSwing + 0.9 * a.boost;
            armR.current.rotation.z = -0.12 - 0.9 * a.air - wave - (1.9 - pump * 0.5) * a.dance;
        }

        // A springy antenna that lags behind motion.
        const swayTarget = -0.35 * a.walk - 0.25 * a.boost + d.vy * 0.025;
        a.swayVel += (swayTarget - a.sway) * 90 * delta;
        a.swayVel *= Math.exp(-7 * delta);
        a.sway += a.swayVel * delta;
        if (antenna.current) {
            antenna.current.rotation.x = a.sway + Math.sin(a.phase * 2) * 0.05 * a.walk;
            antenna.current.rotation.z = Math.sin(t * 6.2) * 0.4 * a.dance;
        }
        if (tip.current) {
            const pulse = 1 + Math.sin(t * 3) * 0.12;
            tip.current.scale.setScalar(pulse);
        }

        // Blinks, and happy arcs while waving or dancing.
        if (t > a.blinkAt + 0.13) a.blinkAt = t + 2.2 + Math.random() * 3.2;
        const blinking = t > a.blinkAt && t < a.blinkAt + 0.13;
        const joyful = Math.max(a.wave, a.dance) > 0.5;
        if (eyes.current) {
            eyes.current.visible = !joyful;
            eyes.current.scale.y = blinking ? 0.12 : 1;
        }
        if (happy.current) happy.current.visible = joyful;

        // Jets: idle pilot flame, roaring while hovering, boosting or launched.
        const thrust = Math.max(d.thrust, a.boost * 0.9);
        const flicker = 0.85 + Math.random() * 0.3;
        const flameScale = (0.18 + thrust * 1.25 + a.walk * 0.12) * flicker;
        if (flameL.current) flameL.current.scale.set(1, flameScale, 1);
        if (flameR.current) flameR.current.scale.set(1, flameScale * (0.9 + Math.random() * 0.2), 1);
        if (jetLight.current) jetLight.current.intensity = 0.4 + thrust * 6 * flicker;
    });

    return (
        <group ref={body}>
            <group ref={legL} position={[0.12, 0.34, 0]}><KitProp prop="leg" materials={m} /></group>
            <group ref={legR} position={[-0.12, 0.34, 0]}><KitProp prop="leg" materials={m} /></group>

            <group ref={torso} position={[0, 0.36, 0]}>
                <KitProp prop="torso" materials={m} />
                <mesh ref={flameL} geometry={g.flame} material={m.flame} position={[-0.09, 0, -0.27]} />
                <mesh ref={flameR} geometry={g.flame} material={m.flame} position={[0.09, 0, -0.27]} />

                <group ref={armL} position={[0.3, 0.36, 0]}><KitProp prop="arm" materials={m} /></group>
                <group ref={armR} position={[-0.3, 0.36, 0]}><KitProp prop="arm" materials={m} /></group>

                <group ref={head} position={[0, 0.5, 0]}>
                    <KitProp prop="head" materials={m} />
                    <mesh ref={eyes} geometry={g.eyes} material={m.eye} position={[0, 0.32, 0]} />
                    <mesh ref={happy} geometry={g.happy} material={m.eye} position={[0, 0.3, 0]} visible={false} />
                    <group ref={antenna} position={[0, 0.68, -0.06]}>
                        <KitProp prop="stem" materials={m} />
                        <mesh ref={tip} geometry={g.tip} material={m.light} position={[0, 0.24, 0]} />
                    </group>
                </group>
            </group>

            {!hologram && <pointLight ref={jetLight} position={[0, 0.16, -0.35]} color={palette.cyan} intensity={0.4} distance={2.6} decay={2} />}
        </group>
    );
}
