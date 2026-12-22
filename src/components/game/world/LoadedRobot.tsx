"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ROBOT_MODEL } from "@/components/game/config/assets";
import type { RobotDriver } from "@/components/game/state/runtime";

/** Plays the file's clips from the same driver the procedural robot reads. */
export default function LoadedRobot({ driver }: { driver: RobotDriver }) {
    const gltf = useLoader(GLTFLoader, ROBOT_MODEL.url);
    const scene = useMemo(() => cloneSkinned(gltf.scene), [gltf.scene]);
    const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
    const actions = useMemo(() => {
        const byName = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
        return Object.fromEntries(Object.entries(ROBOT_MODEL.clips).map(([mode, name]) => [mode, byName.get(name)])) as Record<string, THREE.AnimationAction | undefined>;
    }, [gltf.animations, mixer]);
    const current = useRef<THREE.AnimationAction | undefined>(undefined);

    useEffect(() => () => {
        mixer.stopAllAction();
    }, [mixer]);

    useFrame((_, delta) => {
        const key = driver.grounded ? driver.mode : "jump";
        const next = actions[key] ?? actions[driver.mode] ?? actions.idle;
        if (next && next !== current.current) {
            next.reset().fadeIn(0.2).play();
            current.current?.fadeOut(0.2);
            current.current = next;
        }
        if (next && (key === "walk" || key === "boost")) next.timeScale = THREE.MathUtils.clamp(driver.speed / 4, 0.6, 1.6);
        mixer.update(Math.min(delta, 1 / 20));
    });

    return <primitive object={scene} scale={ROBOT_MODEL.scale} rotation={[0, ROBOT_MODEL.rotationY, 0]} />;
}
