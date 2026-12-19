"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CORRIDOR, type Level, type StationKind } from "@/components/game/level/level";
import { player } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { holoTime, palette } from "@/components/game/world/materials";
import { radialTexture } from "@/components/game/world/textures";

const BACKGROUND = new THREE.Color("#04070d");

/**
 * Scene-wide setup: background, fog, a generated environment map for the
 * bot's reflections, base lighting, and the shared hologram clock.
 */
export function SceneSetup() {
    const { gl, scene } = useThree();

    useEffect(() => {
        // A procedural room, pre-filtered once; no HDR file to download.
        const pmrem = new THREE.PMREMGenerator(gl);
        const room = new RoomEnvironment();
        const envMap = pmrem.fromScene(room, 0.04).texture;
        scene.environment = envMap;
        scene.environmentIntensity = 0.32;
        scene.background = BACKGROUND;
        scene.fog = new THREE.FogExp2(BACKGROUND, 0.034);
        return () => {
            scene.environment = null;
            scene.fog = null;
            envMap.dispose();
            pmrem.dispose();
            room.traverse((object) => {
                if (object instanceof THREE.Mesh) {
                    object.geometry.dispose();
                    (object.material as THREE.Material).dispose();
                }
            });
        };
    }, [gl, scene]);

    useFrame((_, delta) => {
        holoTime.value += Math.min(delta, 1 / 20);
    });

    return (
        <>
            <ambientLight color="#4f6a9a" intensity={0.5} />
            <hemisphereLight args={["#5b77b8", "#0b0d16", 0.9]} />
            <directionalLight position={[3, 8, 6]} intensity={0.6} color="#cfe6ff" />
        </>
    );
}

const LIGHT_COLOR: Partial<Record<StationKind, THREE.Color>> = {
    welcome: palette.mint,
    about: palette.cyan,
    timeline: palette.cyan,
    metrics: palette.violet,
    rack: palette.violet,
    skilltree: palette.gold,
    trivia: palette.violet,
    project: palette.cyan,
    stats: palette.violet,
    portal: palette.cyan,
};

/**
 * A fixed pool of point lights that sit at the stations nearest the bot. The
 * corridor reads as lit everywhere, but the shader only ever pays for four
 * lights, and the count never changes, so nothing recompiles.
 */
export function LightPool({ level }: { level: Level }) {
    const lights = useRef<(THREE.PointLight | null)[]>([]);
    const fill = useRef<THREE.PointLight>(null);
    const anchors = useMemo(
        () => level.stations.map((station) => ({
            position: new THREE.Vector3(station.side * (CORRIDOR.panelX - 1.4), 2.8, station.z),
            color: LIGHT_COLOR[station.kind] ?? palette.cyan,
        })),
        [level.stations],
    );
    const order = useMemo(() => anchors.map((_, i) => i), [anchors]);

    useFrame((_, delta) => {
        const z = player.position.z;
        order.sort((a, b) => Math.abs(anchors[a].position.z - z) - Math.abs(anchors[b].position.z - z));
        lights.current.forEach((light, slot) => {
            if (!light) return;
            const anchor = anchors[order[slot]];
            if (!anchor) {
                light.intensity = 0;
                return;
            }
            light.position.lerp(anchor.position, 1 - Math.exp(-8 * delta));
            light.color.lerp(anchor.color, 1 - Math.exp(-6 * delta));
        });
        if (fill.current) {
            fill.current.position.set(player.position.x + 1.4, player.position.y + 2.4, player.position.z + 2.4);
        }
    });

    return (
        <>
            {[0, 1, 2, 3].map((slot) => (
                <pointLight
                    key={slot}
                    ref={(light) => {
                        lights.current[slot] = light;
                    }}
                    intensity={16}
                    distance={11}
                    decay={1.6}
                />
            ))}
            <pointLight ref={fill} color="#d9ecff" intensity={5} distance={7} decay={1.8} />
        </>
    );
}

/** Slow-drifting motes catching the light. */
export function Dust({ level, count }: { level: Level; count: number }) {
    const points = useRef<THREE.Points>(null);
    const geometry = useMemo(() => {
        const positions = new Float32Array(count * 3);
        let seed = 11;
        const random = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (random() * 2 - 1) * (CORRIDOR.wallX - 0.4);
            positions[i * 3 + 1] = 0.2 + random() * (CORRIDOR.height - 0.6);
            positions[i * 3 + 2] = level.backZ - random() * (level.backZ - level.endZ);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        return geo;
    }, [count, level.backZ, level.endZ]);
    const material = useMemo(() => new THREE.PointsMaterial({
        size: 0.045,
        map: radialTexture(),
        color: palette.cyan.clone().multiplyScalar(1.3),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
    }), []);

    useFrame(() => {
        if (!points.current || useGame.getState().reducedMotion) return;
        points.current.position.y = Math.sin(holoTime.value * 0.2) * 0.25;
        points.current.position.x = Math.sin(holoTime.value * 0.13) * 0.15;
    });

    return <points ref={points} geometry={geometry} material={material} frustumCulled={false} />;
}
