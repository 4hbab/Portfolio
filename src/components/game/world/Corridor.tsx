"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CORRIDOR, ribPositions, type Level } from "@/components/game/level/level";
import { Cull } from "@/components/game/world/Cull";
import { HoloPanel } from "@/components/game/world/HoloPanel";
import { palette, sharedMaterials } from "@/components/game/world/materials";
import { paintDeckMark, paintDockDoor, paintSign } from "@/components/game/world/paint";
import { dashTexture, gratingNormal, gratingTexture, hullGlowTexture, hullNormal, hullTexture } from "@/components/game/world/textures";

/** The octagonal cross-section, floor corners first, going up and over. */
const PROFILE: [number, number][] = [
    [CORRIDOR.floorHalf, 0],
    [CORRIDOR.wallX, CORRIDOR.lowerBevelY],
    [CORRIDOR.wallX, CORRIDOR.upperBevelY],
    [CORRIDOR.floorHalf, CORRIDOR.height],
    [-CORRIDOR.floorHalf, CORRIDOR.height],
    [-CORRIDOR.wallX, CORRIDOR.upperBevelY],
    [-CORRIDOR.wallX, CORRIDOR.lowerBevelY],
    [-CORRIDOR.floorHalf, 0],
];
const CENTRE = new THREE.Vector2(0, CORRIDOR.height / 2);
const TILE = 4;
/** Section signs stay readable from further off than the wall displays. */
const SIGN_FOG = 0.018;
/** Where that thinner fog has all but swallowed a sign. */
const SIGN_DISTANCE = 110;
/** Drawn after the other solid things, so what they cover is never shaded: these fill the screen. */
const BACKDROP = 1;

/** Walls and ceiling as one mesh: a quad strip per profile edge, run along Z. */
function shellGeometry(zFrom: number, zTo: number) {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const length = zFrom - zTo;
    for (let i = 0; i < PROFILE.length - 1; i++) {
        const [ax, ay] = PROFILE[i];
        const [bx, by] = PROFILE[i + 1];
        const edge = Math.hypot(bx - ax, by - ay);
        const mid = new THREE.Vector2((ax + bx) / 2, (ay + by) / 2);
        const normal = CENTRE.clone().sub(mid).normalize();
        const base = positions.length / 3;
        for (const [x, y, u] of [[ax, ay, 0], [bx, by, edge / TILE]] as const) {
            for (const [z, v] of [[zFrom, 0], [zTo, length / TILE]] as const) {
                positions.push(x, y, z);
                normals.push(normal.x, normal.y, 0);
                uvs.push(u, v);
            }
        }
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return geometry;
}

/** Pipes along the upper corners, threaded through the ribs. */
function conduitGeometry(zFrom: number, zTo: number) {
    const length = zFrom - zTo;
    const pipes = [-1, 1].flatMap((side) =>
        ([[3.42, 4.66, 0.075], [3.6, 4.46, 0.05], [3.73, 4.34, 0.035]] as const).map(([x, y, radius]) => {
            const pipe = new THREE.CylinderGeometry(radius, radius, length, 10, 1, true);
            pipe.rotateX(Math.PI / 2);
            pipe.translate(side * x, y, (zFrom + zTo) / 2);
            return pipe;
        }),
    );
    const merged = mergeGeometries(pipes);
    if (!merged) throw new Error("Conduit geometry failed to merge");
    return merged;
}

/** An arch following the profile, `outer` to `inner` units inside the shell. */
function bandShape(outer: number, inner: number) {
    const inset = (amount: number) =>
        PROFILE.map(([x, y]) => {
            if (y === 0) return new THREE.Vector2(Math.sign(x) * (Math.abs(x) - amount), 0);
            const point = new THREE.Vector2(x, y);
            return point.add(CENTRE.clone().sub(point).normalize().multiplyScalar(amount * 1.08));
        });
    const outside = inset(outer);
    const inside = inset(inner).reverse();
    const shape = new THREE.Shape();
    shape.moveTo(outside[0].x, outside[0].y);
    for (const point of outside.slice(1)) shape.lineTo(point.x, point.y);
    for (const point of inside) shape.lineTo(point.x, point.y);
    shape.closePath();
    return shape;
}

function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, matrices: THREE.Matrix4[], colors?: THREE.Color[]) {
    useLayoutEffect(() => {
        const mesh = ref.current;
        if (!mesh) return;
        matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        colors?.forEach((color, i) => mesh.setColorAt(i, color));
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
    }, [ref, matrices, colors]);
}

export function Corridor({ level }: { level: Level }) {
    const zFrom = level.backZ + 0.5;
    const zTo = level.endZ - 0.5;
    const length = zFrom - zTo;

    const shell = useMemo(() => {
        const map = hullTexture().clone();
        map.needsUpdate = true;
        const emissive = hullGlowTexture().clone();
        emissive.needsUpdate = true;
        const material = new THREE.MeshStandardMaterial({
            map,
            normalMap: hullNormal(),
            emissiveMap: emissive,
            emissive: new THREE.Color("#ffffff"),
            emissiveIntensity: 1.6,
            metalness: 0.65,
            roughness: 0.48,
            side: THREE.DoubleSide,
        });
        return { geometry: shellGeometry(zFrom, zTo), material };
    }, [zFrom, zTo]);

    const floor = useMemo(() => {
        const map = gratingTexture().clone();
        map.repeat.set((CORRIDOR.floorHalf * 2) / 3.2, length / 3.2);
        map.needsUpdate = true;
        const normalMap = gratingNormal().clone();
        normalMap.repeat.copy(map.repeat);
        normalMap.needsUpdate = true;
        return new THREE.MeshStandardMaterial({ map, normalMap, metalness: 0.82, roughness: 0.38, color: "#c9d3e3" });
    }, [length]);

    // Light channels along the floor, flowing toward the portal.
    const channel = useMemo(() => {
        const map = dashTexture().clone();
        map.repeat.set(1, length / 2.2);
        map.needsUpdate = true;
        return new THREE.MeshBasicMaterial({ map, color: palette.cyan.clone().multiplyScalar(2.2), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    }, [length]);
    useFrame((_, delta) => {
        if (channel.map) channel.map.offset.y += delta * 0.45;
    });

    // Ribs every bay, heavier bulkheads at section boundaries.
    const ribGeometry = useMemo(() => new THREE.ExtrudeGeometry(bandShape(-0.05, 0.24), { depth: CORRIDOR.ribDepth, bevelEnabled: false }), []);
    const bulkheadGeometry = useMemo(() => new THREE.ExtrudeGeometry(bandShape(-0.05, 0.5), { depth: 0.9, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), []);
    const bulkheadGlowGeometry = useMemo(() => new THREE.ExtrudeGeometry(bandShape(0.5, 0.56), { depth: 0.06, bevelEnabled: false }), []);
    const ribGlowGeometry = useMemo(() => new THREE.BoxGeometry(0.05, 2.4, 0.05), []);
    const ceilingLightGeometry = useMemo(() => new THREE.BoxGeometry(1.3, 0.05, 1.9), []);

    const ribs = useMemo(() => ribPositions(level).map((z) => new THREE.Matrix4().makeTranslation(0, 0, z)), [level]);
    const conduits = useMemo(() => conduitGeometry(zFrom, zTo), [zFrom, zTo]);

    const ribGlow = useMemo(() => {
        const matrices: THREE.Matrix4[] = [];
        const colors: THREE.Color[] = [];
        ribs.forEach((matrix, i) => {
            const z = new THREE.Vector3().setFromMatrixPosition(matrix).z + 0.36;
            for (const side of [-1, 1]) {
                matrices.push(new THREE.Matrix4().makeTranslation(side * (CORRIDOR.wallX - 0.27), 2.55, z));
                colors.push((i + (side > 0 ? 1 : 0)) % 3 === 0 ? palette.violet.clone().multiplyScalar(2.2) : palette.cyan.clone().multiplyScalar(2));
            }
        });
        return { matrices, colors };
    }, [ribs]);

    const ceilingLights = useMemo(() => {
        const list: THREE.Matrix4[] = [];
        for (let z = level.backZ - 3.5; z > level.endZ + 2; z -= CORRIDOR.ribSpacing) {
            list.push(new THREE.Matrix4().makeTranslation(0, CORRIDOR.height - 0.04, z));
        }
        return list;
    }, [level.backZ, level.endZ]);

    const ribRef = useRef<THREE.InstancedMesh>(null);
    const ribGlowRef = useRef<THREE.InstancedMesh>(null);
    const ceilingRef = useRef<THREE.InstancedMesh>(null);
    useInstances(ribRef, ribs);
    useInstances(ribGlowRef, ribGlow.matrices, ribGlow.colors);
    useInstances(ceilingRef, ceilingLights);

    // Instanced, so not the shared one: see `sharedMaterials`.
    const ribMaterial = useMemo(() => sharedMaterials.metal.clone(), []);
    const ceilingMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#bfefff").multiplyScalar(1.35), toneMapped: false }), []);
    const glowInstanceMaterial = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);

    const dockSign = useMemo(() => paintDockDoor(), []);
    const signs = useMemo(() => level.sections.slice(1).map((section) => ({ z: section.start, paint: paintSign(section.number, section.label), deck: paintDeckMark(section.number), id: section.id })), [level.sections]);

    return (
        <group>
            <mesh geometry={shell.geometry} material={shell.material} renderOrder={BACKDROP} />
            <mesh geometry={conduits} material={sharedMaterials.metalLight} />

            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (zFrom + zTo) / 2]} material={floor} renderOrder={BACKDROP}>
                <planeGeometry args={[CORRIDOR.floorHalf * 2, length]} />
            </mesh>
            {[-1, 1].map((side) => (
                <mesh key={side} rotation={[-Math.PI / 2, 0, 0]} position={[side * 2.95, 0.012, (zFrom + zTo) / 2]} material={channel}>
                    <planeGeometry args={[0.09, length]} />
                </mesh>
            ))}

            <instancedMesh ref={ribRef} args={[ribGeometry, ribMaterial, ribs.length]} />
            <instancedMesh ref={ribGlowRef} args={[ribGlowGeometry, glowInstanceMaterial, ribGlow.matrices.length]} />
            <instancedMesh ref={ceilingRef} args={[ceilingLightGeometry, ceilingMaterial, ceilingLights.length]} />

            {signs.map((sign) => (
                <group key={sign.id} position={[0, 0, sign.z - 0.45]}>
                    <Cull z={sign.z} distance={SIGN_DISTANCE}>
                        <HoloPanel width={3.4} height={0.62} paint={sign.paint} position={[0, 4.35, 1.0]} resolution={260} fogDensity={SIGN_FOG} nearFade={7} />
                    </Cull>
                    <mesh geometry={bulkheadGeometry} material={sharedMaterials.metalLight} />
                    <mesh geometry={bulkheadGlowGeometry} material={sharedMaterials.glowViolet} position={[0, 0, 0.92]} />
                    <mesh geometry={bulkheadGlowGeometry} material={sharedMaterials.glowCyan} position={[0, 0, -0.08]} />
                    <Cull z={sign.z - 7.95}>
                        <HoloPanel width={2.8} height={4.2} paint={sign.deck} position={[0, 0.016, -7.5]} rotation={[-Math.PI / 2, 0, 0]} resolution={130} intensity={0.6} />
                    </Cull>
                </group>
            ))}

            {/* The sealed dock behind the start. */}
            <group position={[0, 0, level.backZ]}>
                <mesh position={[0, CORRIDOR.height / 2, 0.02]} material={sharedMaterials.metalDark}>
                    <planeGeometry args={[CORRIDOR.wallX * 2, CORRIDOR.height]} />
                </mesh>
                <mesh position={[0, 1.6, 0.06]} material={sharedMaterials.metal}>
                    <boxGeometry args={[2.6, 3.2, 0.1]} />
                </mesh>
                <mesh position={[0, 1.6, 0.12]} material={sharedMaterials.glowViolet}>
                    <boxGeometry args={[0.04, 3.1, 0.02]} />
                </mesh>
                <HoloPanel width={2.4} height={0.4} paint={dockSign} position={[0, 3.55, 0.14]} rotation={[0, Math.PI, 0]} />
            </group>

            {/* The far wall the portal is set into. */}
            <mesh position={[0, CORRIDOR.height / 2, level.endZ]} material={sharedMaterials.metalDark}>
                <planeGeometry args={[CORRIDOR.wallX * 2, CORRIDOR.height]} />
            </mesh>
        </group>
    );
}
