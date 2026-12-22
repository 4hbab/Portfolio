"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { usePortfolio } from "@/components/PortfolioProvider";
import { PROPS, type Station } from "@/components/game/level/level";
import { masteryFor, useGame } from "@/components/game/state/store";
import { useVisibleFrame } from "@/components/game/world/Cull";
import { HoloPanel } from "@/components/game/world/HoloPanel";
import { KitProp } from "@/components/game/world/KitProp";
import { glow, holoTime, palette } from "@/components/game/world/materials";
import { ink, paintArcadeScreen, paintMarquee, paintRackLabel, paintSkillCloud } from "@/components/game/world/paint";
import { ArcadeCabinet, Gear, Hover, Projector } from "@/components/game/world/stations/props";

/** Blinking status LEDs on a server front, entirely in the fragment shader. */
function ledMaterial(seed: number) {
    return new THREE.ShaderMaterial({
        uniforms: {
            time: holoTime,
            seed: { value: seed },
            colorA: { value: palette.cyan.clone() },
            colorB: { value: palette.violet.clone() },
        },
        vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float time;
            uniform float seed;
            uniform vec3 colorA;
            uniform vec3 colorB;
            varying vec2 vUv;
            float hash(vec2 p) { return fract(sin(dot(p + seed, vec2(127.1, 311.7))) * 43758.5453); }
            void main() {
                vec2 grid = vec2(5.0, 26.0);
                vec2 cell = floor(vUv * grid);
                vec2 f = fract(vUv * grid);
                float rate = 0.6 + hash(cell) * 3.0;
                float on = step(0.5, hash(cell + floor(time * rate)));
                float led = (1.0 - smoothstep(0.18, 0.3, abs(f.x - 0.5))) * (1.0 - smoothstep(0.12, 0.24, abs(f.y - 0.5)));
                float bay = step(0.9, fract(vUv.y * 6.5));
                vec3 base = vec3(0.015, 0.02, 0.035) + bay * vec3(0.05, 0.06, 0.08);
                vec3 color = mix(colorA, colorB, step(0.78, hash(cell * 1.7)));
                gl_FragColor = vec4(base + color * on * led * 2.4, 1.0);
                #include <colorspace_fragment>
            }
        `,
        toneMapped: false,
    });
}

export function RackStation({ station }: { station: Station }) {
    const { content } = usePortfolio();
    const group = content.skillGroups.find((g) => g.id === station.refId);
    const skills = useMemo(() => group?.skills ?? [], [group]);
    const label = useMemo(() => paintRackLabel(group?.name ?? station.title, skills.length), [group?.name, station.title, skills.length]);
    const cloud = useMemo(() => paintSkillCloud(skills), [skills]);
    const leds = useMemo(() => ledMaterial(station.index * 7.31), [station.index]);
    const trim = useMemo(() => glow(palette.violet, 2.2), []);
    const mastered = useMemo(() => palette.gold.clone().multiplyScalar(2.4), []);
    const normal = useMemo(() => palette.violet.clone().multiplyScalar(2.2), []);

    // The rack's trim turns gold once every bolt in front of it is collected.
    const counted = useRef<unknown>(null);
    useVisibleFrame(() => {
        const { level, collected } = useGame.getState();
        // `collected` is replaced on every pickup, so nothing to recount until then.
        if (counted.current === collected) return;
        counted.current = collected;
        const { got, total } = masteryFor(level, collected, station.refId ?? "");
        trim.color.copy(total > 0 && got === total ? mastered : normal);
    });

    const prop = PROPS.rack;
    const side = station.side || -1;
    return (
        <group position={[side * prop.x, 0, station.z]} rotation={[0, -side * (Math.PI / 2), 0]}>
            <KitProp prop="rack" materials={{ trim }} />
            <mesh material={leds} position={[0, 0.99, 0.235]}>
                <planeGeometry args={[0.86, 1.68]} />
            </mesh>
            <HoloPanel width={1.1} height={0.36} paint={label} stationId={station.id} resolution={300} position={[0, 2.22, 0.26]} />
            <Projector position={[0, 2.0, -0.05]} height={0.5} radius={0.32} />
            <Hover position={[0, 3.25, -0.05]} amplitude={0.04}>
                <HoloPanel width={2.9} height={1.45} paint={cloud} stationId={station.id} resolution={230} intensity={1.1} />
            </Hover>
        </group>
    );
}

export function TriviaStation({ station }: { station: Station }) {
    const screen = useMemo(() => paintArcadeScreen("Tech trivia", "Test your knowledge of this corridor", "Insert bolt · press E"), []);
    const marquee = useMemo(() => paintMarquee("Tech trivia", ink.cyan), []);
    const prop = PROPS.cabinet;
    const side = station.side || 1;
    return (
        <group position={[side * prop.x, 0, station.z]} rotation={[0, -side * (Math.PI / 2), 0]}>
            <ArcadeCabinet screen={screen} marquee={marquee} stationId={station.id} accent={palette.cyan} />
            <Gear position={[0.85, 2.35, -0.3]} radius={0.24} />
        </group>
    );
}
