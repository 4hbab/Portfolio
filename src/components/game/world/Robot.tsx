"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RobotDriver } from "@/components/game/state/runtime";
import { beamMaterial, glow, palette } from "@/components/game/world/materials";

/**
 * BYTE, the player character: an original little service robot. Built from
 * primitives and animated procedurally (walk cycle, hop, hover jets, wave,
 * victory dance), so there is no model file to load.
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

type Part = "shell" | "accent" | "visor" | "metal" | "light" | "eye";
type Triple = [number, number, number];

function transform(position: Triple = [0, 0, 0], rotation: Triple = [0, 0, 0], scale: Triple = [1, 1, 1]) {
    return new THREE.Matrix4().compose(
        new THREE.Vector3(...position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale),
    );
}

/**
 * Everything on one joint that shares a material becomes one mesh: the parts
 * never move relative to each other, and each mesh is a draw call.
 */
function assemble(parts: [Part, THREE.BufferGeometry, THREE.Matrix4?][]) {
    const byPart = new Map<Part, THREE.BufferGeometry[]>();
    for (const [part, source, matrix] of parts) {
        const geometry = source.index ? source.toNonIndexed() : source.clone();
        if (matrix) geometry.applyMatrix4(matrix);
        byPart.set(part, [...(byPart.get(part) ?? []), geometry]);
    }
    return [...byPart].map(([part, geometries]) => {
        const merged = mergeGeometries(geometries);
        if (!merged) throw new Error(`Robot ${part} geometry failed to merge`);
        return { part, geometry: mergeVertices(merged) };
    });
}

function buildRobot() {
    const visor = new THREE.SphereGeometry(0.372, 40, 24, Math.PI / 2 - 1.0, 2.0, Math.PI / 2 - 0.62, 1.16);
    const cap = new THREE.SphereGeometry(0.405, 40, 20, 0, Math.PI * 2, 0, 1.05);
    const flame = new THREE.ConeGeometry(0.05, 0.34, 12, 1, true);
    flame.translate(0, -0.17, 0);
    flame.rotateX(Math.PI);
    const eye = new THREE.CapsuleGeometry(0.042, 0.07, 6, 12);
    const happyEye = new THREE.TorusGeometry(0.05, 0.016, 8, 20, Math.PI);
    const pack = new RoundedBoxGeometry(0.36, 0.36, 0.16, 4, 0.05);
    const nozzle = new THREE.CylinderGeometry(0.045, 0.058, 0.1, 16);
    const ear = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 28);
    const earRing = new THREE.TorusGeometry(0.075, 0.014, 8, 28);
    const skull = transform([0, 0.33, 0], [0, 0, 0], [1.1, 0.92, 1]);
    const onSkull = (position?: Triple, rotation?: Triple) => skull.clone().multiply(transform(position, rotation));
    const onEar = (side: number, position?: Triple, rotation?: Triple) =>
        transform([side * 0.44, 0.33, -0.02], [0, 0, Math.PI / 2]).multiply(transform(position, rotation));

    return {
        leg: assemble([
            ["shell", new THREE.CapsuleGeometry(0.07, 0.1, 6, 12), transform([0, -0.1, 0])],
            ["accent", new RoundedBoxGeometry(0.17, 0.11, 0.24, 3, 0.04), transform([0, -0.25, 0.03])],
        ]),
        arm: assemble([
            ["accent", new THREE.SphereGeometry(0.08, 16, 12)],
            ["shell", new THREE.CapsuleGeometry(0.056, 0.13, 6, 12), transform([0, -0.13, 0])],
            ["shell", new THREE.SphereGeometry(0.078, 16, 12), transform([0, -0.27, 0])],
        ]),
        torso: assemble([
            ["shell", new THREE.SphereGeometry(0.3, 32, 24), transform([0, 0.22, 0], [0, 0, 0], [1, 1.02, 0.86])],
            ["accent", new THREE.TorusGeometry(0.255, 0.045, 12, 40), transform([0, 0.1, 0], [Math.PI / 2, 0, 0], [1, 0.86, 1])],
            ["light", new THREE.CircleGeometry(0.055, 24), transform([0, 0.27, 0.262])],
            ["accent", new THREE.RingGeometry(0.07, 0.085, 32), transform([0, 0.27, 0.261])],
            // Backpack; its two jets are separate because they move.
            ["shell", pack, transform([0, 0.25, -0.25])],
            ["accent", pack, transform([0, 0.31, -0.25], [0, 0, 0], [1.02, 0.25, 1.05])],
            ["metal", nozzle, transform([-0.09, 0.05, -0.27])],
            ["metal", nozzle, transform([0.09, 0.05, -0.27])],
        ]),
        head: assemble([
            ["shell", new THREE.SphereGeometry(0.4, 40, 28), skull],
            ["accent", cap, onSkull([0, 0, 0], [-0.55, 0, 0])],
            ["visor", visor, onSkull([0, -0.01, 0.045])],
            ...[-1, 1].flatMap((side): [Part, THREE.BufferGeometry, THREE.Matrix4][] => [
                ["accent", ear, onEar(side)],
                ["light", earRing, onEar(side, [0, -side * 0.042, 0], [Math.PI / 2, 0, 0])],
            ]),
        ]),
        eyes: assemble([-1, 1].map((side) => ["eye", eye, transform([side * 0.13, 0, 0.4], [0, side * 0.32, 0], [1, 1, 0.45])])),
        happy: assemble([-1, 1].map((side) => ["eye", happyEye, transform([side * 0.13, 0, 0.405], [0, side * 0.32, 0])])),
        stem: assemble([["metal", new THREE.CylinderGeometry(0.012, 0.016, 0.22, 8), transform([0, 0.11, 0])]]),
        tip: new THREE.SphereGeometry(0.052, 16, 12),
        flame,
    };
}

let shared: ReturnType<typeof buildRobot> | null = null;
/** One set of geometry for BYTE and all of the hologram bots. */
function robotGeometries() {
    shared ??= buildRobot();
    return shared;
}

export function Robot({ driver, hologram = false }: { driver: RobotDriver; hologram?: boolean }) {
    const m = useMemo(() => robotMaterials(hologram), [hologram]);
    const g = robotGeometries();

    const body = useRef<THREE.Group>(null);
    const torso = useRef<THREE.Group>(null);
    const head = useRef<THREE.Group>(null);
    const antenna = useRef<THREE.Group>(null);
    const armL = useRef<THREE.Group>(null);
    const armR = useRef<THREE.Group>(null);
    const legL = useRef<THREE.Group>(null);
    const legR = useRef<THREE.Group>(null);
    const eyes = useRef<THREE.Group>(null);
    const happy = useRef<THREE.Group>(null);
    const flameL = useRef<THREE.Mesh>(null);
    const flameR = useRef<THREE.Mesh>(null);
    const jetLight = useRef<THREE.PointLight>(null);
    const tip = useRef<THREE.Mesh>(null);

    const anim = useRef({ phase: 0, walk: 0, air: 0, wave: 0, dance: 0, boost: 0, blinkAt: 2, sway: 0, swayVel: 0, look: 0 });

    useFrame((state, rawDelta) => {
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

    const meshes = (parts: ReturnType<typeof assemble>) => parts.map(({ part, geometry }) => <mesh key={part} geometry={geometry} material={m[part]} />);

    return (
        <group ref={body}>
            <group ref={legL} position={[0.12, 0.34, 0]}>{meshes(g.leg)}</group>
            <group ref={legR} position={[-0.12, 0.34, 0]}>{meshes(g.leg)}</group>

            <group ref={torso} position={[0, 0.36, 0]}>
                {meshes(g.torso)}
                <mesh ref={flameL} geometry={g.flame} material={m.flame} position={[-0.09, 0, -0.27]} />
                <mesh ref={flameR} geometry={g.flame} material={m.flame} position={[0.09, 0, -0.27]} />

                <group ref={armL} position={[0.3, 0.36, 0]}>{meshes(g.arm)}</group>
                <group ref={armR} position={[-0.3, 0.36, 0]}>{meshes(g.arm)}</group>

                <group ref={head} position={[0, 0.5, 0]}>
                    {meshes(g.head)}
                    <group ref={eyes} position={[0, 0.34, 0]}>{meshes(g.eyes)}</group>
                    <group ref={happy} position={[0, 0.32, 0]} visible={false}>{meshes(g.happy)}</group>
                    <group ref={antenna} position={[0, 0.68, -0.06]}>
                        {meshes(g.stem)}
                        <mesh ref={tip} geometry={g.tip} material={m.light} position={[0, 0.24, 0]} />
                    </group>
                </group>
            </group>

            {!hologram && <pointLight ref={jetLight} position={[0, 0.16, -0.35]} color={palette.cyan} intensity={0.4} distance={2.6} decay={2} />}
        </group>
    );
}
