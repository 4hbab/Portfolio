"use client";

import { useMemo, useRef } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { useGame } from "@/components/game/state/store";
import { HoloPanel } from "@/components/game/world/HoloPanel";
import { holoTime, palette, shaftMaterial, sharedMaterials } from "@/components/game/world/materials";
import type { Painter } from "@/components/game/world/paint";

type GroupProps = ThreeElements["group"];

/** A floor projector: base, glowing lens, and a soft beam up to its hologram. */
export function Projector({ height = 1.2, radius = 0.42, color = palette.cyan, ...group }: GroupProps & { height?: number; radius?: number; color?: THREE.Color }) {
    const beam = useMemo(() => shaftMaterial(color, 0.4), [color]);
    const lens = useMemo(() => new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.4), toneMapped: false }), [color]);
    return (
        <group {...group}>
            <mesh material={sharedMaterials.metalLight} position={[0, 0.09, 0]}>
                <cylinderGeometry args={[radius, radius * 1.15, 0.18, 32]} />
            </mesh>
            <mesh material={lens} position={[0, 0.185, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[radius * 0.78, 32]} />
            </mesh>
            <mesh material={beam} position={[0, 0.19 + height / 2, 0]}>
                <cylinderGeometry args={[radius * 1.05, radius * 0.7, height, 32, 1, true]} />
            </mesh>
        </group>
    );
}

/** A spinning gear, the corridor's recurring decoration. */
export function Gear({ radius = 0.32, teeth = 10, speed = 0.8, ...group }: GroupProps & { radius?: number; teeth?: number; speed?: number }) {
    const ref = useRef<THREE.Mesh>(null);
    const geometry = useMemo(() => {
        const shape = new THREE.Shape();
        const inner = radius * 0.78;
        for (let i = 0; i < teeth * 2; i++) {
            const angle0 = (i / (teeth * 2)) * Math.PI * 2;
            const angle1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
            const r = i % 2 === 0 ? radius : inner;
            const p0 = [Math.cos(angle0) * r, Math.sin(angle0) * r];
            if (i === 0) shape.moveTo(p0[0], p0[1]);
            else shape.lineTo(p0[0], p0[1]);
            shape.lineTo(Math.cos(angle1) * r, Math.sin(angle1) * r);
        }
        const hole = new THREE.Path();
        hole.absarc(0, 0, radius * 0.32, 0, Math.PI * 2, true);
        shape.holes.push(hole);
        const geo = new THREE.ExtrudeGeometry(shape, { depth: radius * 0.28, bevelEnabled: true, bevelSize: radius * 0.04, bevelThickness: radius * 0.04, bevelSegments: 1 });
        geo.center();
        return geo;
    }, [radius, teeth]);
    useFrame((_, delta) => {
        if (ref.current && !useGame.getState().reducedMotion) ref.current.rotation.z += delta * speed;
    });
    return (
        <group {...group}>
            <mesh ref={ref} geometry={geometry} material={sharedMaterials.gold} />
        </group>
    );
}

/** A gold cup on a stem, for the trophy pedestal and the trophy case. */
export function Trophy({ spin = true, ...group }: GroupProps & { spin?: boolean }) {
    const ref = useRef<THREE.Group>(null);
    const cup = useMemo(() => {
        const points = [
            [0.0, 0.0], [0.16, 0.0], [0.17, 0.03], [0.06, 0.06], [0.04, 0.2], [0.05, 0.26],
            [0.2, 0.32], [0.23, 0.5], [0.24, 0.62], [0.21, 0.62], [0.2, 0.5], [0.0, 0.42],
        ].map(([x, y]) => new THREE.Vector2(x, y));
        return new THREE.LatheGeometry(points, 32);
    }, []);
    const handle = useMemo(() => new THREE.TorusGeometry(0.08, 0.018, 8, 20, Math.PI), []);
    useFrame((_, delta) => {
        if (spin && ref.current && !useGame.getState().reducedMotion) ref.current.rotation.y += delta * 0.9;
    });
    return (
        <group {...group}>
            <group ref={ref}>
                <mesh geometry={cup} material={sharedMaterials.gold} />
                <mesh geometry={handle} material={sharedMaterials.gold} position={[0.23, 0.48, 0]} rotation={[0, 0, -Math.PI / 2]} />
                <mesh geometry={handle} material={sharedMaterials.gold} position={[-0.23, 0.48, 0]} rotation={[0, 0, Math.PI / 2]} />
            </group>
        </group>
    );
}

/** A plinth with a bevelled top and a light band. */
export function Pedestal({ width = 0.8, height = 0.9, depth = 0.8, ...group }: GroupProps & { width?: number; height?: number; depth?: number }) {
    const body = useMemo(() => new RoundedBoxGeometry(width, height, depth, 3, 0.05), [width, height, depth]);
    return (
        <group {...group}>
            <mesh geometry={body} material={sharedMaterials.whitePlastic} position={[0, height / 2, 0]} />
            <mesh material={sharedMaterials.glowCyan} position={[0, height * 0.7, depth / 2 + 0.002]}>
                <planeGeometry args={[width * 0.7, 0.035]} />
            </mesh>
        </group>
    );
}

/**
 * An arcade cabinet facing +Z in its own space: marquee, screen, control deck
 * with a stick and buttons. The screen is a hologram-shaded canvas.
 */
export function ArcadeCabinet({ screen, marquee, stationId, accent = palette.violet, ...group }: GroupProps & { screen: Painter; marquee: Painter; stationId?: string; accent?: THREE.Color }) {
    const trim = useMemo(() => new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(2.3), toneMapped: false }), [accent]);
    const body = useMemo(() => new RoundedBoxGeometry(1.15, 2.15, 0.9, 3, 0.05), []);
    const buttons: [number, string][] = [[-0.05, "#ff4d6d"], [0.09, "#ffd24a"], [0.23, "#3ddc97"], [0.16, "#2fe4ff"]];
    return (
        <group {...group}>
            <mesh geometry={body} material={sharedMaterials.metalDark} position={[0, 1.075, -0.05]} />
            {/* Side neon trim */}
            {[-1, 1].flatMap((side) =>
                [0.38, -0.46].map((z) => (
                    <mesh key={`${side}${z}`} material={trim} position={[side * 0.585, 1.075, z]}>
                        <boxGeometry args={[0.025, 2.05, 0.035]} />
                    </mesh>
                )),
            )}
            {/* Screen bezel and display */}
            <mesh material={sharedMaterials.screenOff} position={[0, 1.42, 0.41]} rotation={[-0.18, 0, 0]}>
                <boxGeometry args={[0.98, 0.78, 0.04]} />
            </mesh>
            <HoloPanel width={0.9} height={0.68} paint={screen} stationId={stationId} resolution={420} intensity={1.05} position={[0, 1.42, 0.437]} rotation={[-0.18, 0, 0]} />
            {/* Marquee */}
            <HoloPanel width={1.05} height={0.3} paint={marquee} resolution={360} position={[0, 2.0, 0.42]} />
            {/* Control deck */}
            <mesh material={sharedMaterials.metal} position={[0, 0.98, 0.52]} rotation={[0.35, 0, 0]}>
                <boxGeometry args={[1.12, 0.06, 0.42]} />
            </mesh>
            <mesh material={sharedMaterials.metalLight} position={[-0.3, 1.06, 0.55]}>
                <cylinderGeometry args={[0.012, 0.012, 0.12, 8]} />
            </mesh>
            <mesh position={[-0.3, 1.13, 0.55]}>
                <sphereGeometry args={[0.04, 16, 12]} />
                <meshStandardMaterial color="#ff4d6d" roughness={0.3} />
            </mesh>
            {buttons.map(([x, color], i) => (
                <mesh key={i} position={[x, 1.02, i === 3 ? 0.46 : 0.58]} rotation={[0.35, 0, 0]}>
                    <cylinderGeometry args={[0.035, 0.035, 0.03, 16]} />
                    <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} roughness={0.4} />
                </mesh>
            ))}
        </group>
    );
}

/** A hologram that bobs and slowly turns above a projector. */
export function Hover({ amplitude = 0.06, speed = 1.2, turn = 0, children, ...group }: GroupProps & { amplitude?: number; speed?: number; turn?: number }) {
    const ref = useRef<THREE.Group>(null);
    useFrame((_, delta) => {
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
