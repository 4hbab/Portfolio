"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { usePortfolio } from "@/components/PortfolioProvider";
import { gameCopy } from "@/components/game/config/gameCopy";
import { keyMetrics, languageBreakdown, shortEducation, topTags, totalStars } from "@/components/game/level/derive";
import { CORRIDOR, PROPS, type Station } from "@/components/game/level/level";
import type { RobotDriver } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { HoloPanel } from "@/components/game/world/HoloPanel";
import { palette, sharedMaterials } from "@/components/game/world/materials";
import { paintAbout, paintMetrics, paintSkillTree, paintStats, paintTimeline, paintWelcome, type Painter } from "@/components/game/world/paint";
import { Robot } from "@/components/game/world/Robot";
import { Gear, Hover, Pedestal, Projector, Trophy } from "@/components/game/world/stations/props";

/**
 * Places children in a wall's own space: origin on the wall at panel height,
 * +X along the wall in reading order, +Z out into the corridor.
 */
export function WallMount({ station, children }: { station: Station; children: React.ReactNode }) {
    const side = station.side || -1;
    return (
        <group position={[side * CORRIDOR.panelX, CORRIDOR.panelY, station.z]} rotation={[0, -side * (Math.PI / 2), 0]}>
            {children}
        </group>
    );
}

/** A display with a dark bezel, a light bar beneath and two mounting arms. */
export function WallDisplay({ station, width, height, paint, y = 0 }: { station: Station; width: number; height: number; paint: Painter; y?: number }) {
    return (
        <group position={[0, y, 0]}>
            <mesh material={sharedMaterials.metalDark} position={[0, 0, -0.1]}>
                <boxGeometry args={[width + 0.24, height + 0.24, 0.08]} />
            </mesh>
            <mesh material={sharedMaterials.glowCyan} position={[0, -height / 2 - 0.2, -0.05]}>
                <boxGeometry args={[width * 0.8, 0.035, 0.035]} />
            </mesh>
            {[-1, 1].map((side) => (
                <mesh key={side} material={sharedMaterials.metalLight} position={[side * (width / 2 - 0.3), height / 2 + 0.2, -0.12]}>
                    <boxGeometry args={[0.08, 0.3, 0.08]} />
                </mesh>
            ))}
            <HoloPanel width={width} height={height} paint={paint} stationId={station.id} />
        </group>
    );
}

/** Local offset (along the wall) of a floor prop that sits `dz` from the station. */
function along(station: Station, dz: number) {
    // Wall-space +X runs toward -Z on the left wall and +Z on the right.
    return station.side === 1 ? dz : -dz;
}

export function WelcomeStation({ station }: { station: Station }) {
    const { content } = usePortfolio();
    const paint = useMemo(() => paintWelcome(content.profile.name), [content.profile.name]);
    const button = useRef<THREE.Mesh>(null);
    useFrame((state, delta) => {
        if (!button.current) return;
        const pressed = useGame.getState().dialog === station.id;
        const target = pressed ? 0.94 : 1 + Math.sin(state.clock.elapsedTime * 3) * 0.03;
        button.current.position.y = THREE.MathUtils.damp(button.current.position.y, pressed ? 1.0 : 1.05, 12, delta);
        button.current.scale.setScalar(THREE.MathUtils.damp(button.current.scale.x, target, 10, delta));
    });
    const kiosk = PROPS.kiosk;
    return (
        <>
            <WallMount station={station}>
                <WallDisplay station={station} width={2.9} height={1.75} paint={paint} y={0.15} />
            </WallMount>
            <group position={[station.side * kiosk.x, 0, station.z + kiosk.dz]}>
                <Pedestal width={0.7} height={0.95} depth={0.7} />
                <mesh ref={button} position={[0, 1.05, 0]} material={sharedMaterials.glowMint}>
                    <cylinderGeometry args={[0.24, 0.26, 0.12, 32]} />
                </mesh>
            </group>
        </>
    );
}

const waveDriver: RobotDriver = { mode: "wave", speed: 0, grounded: true, vy: 0, thrust: 0, sinceLanding: 10, look: 0 };

export function AboutStation({ station }: { station: Station }) {
    const { content } = usePortfolio();
    const paint = useMemo(() => paintAbout({
        name: content.profile.name,
        handle: gameCopy.handle,
        headline: gameCopy.headline,
        education: shortEducation(content),
        tags: [...gameCopy.identityTags],
    }), [content]);
    const projector = PROPS.projector;
    return (
        <>
            <WallMount station={station}>
                <WallDisplay station={station} width={4.7} height={2.6} paint={paint} />
            </WallMount>
            <group position={[station.side * projector.x, 0, station.z + projector.dz]} rotation={[0, station.side > 0 ? -0.64 : 0.64, 0]}>
                <Projector height={1.2} />
                <Hover position={[0, 0.25, 0]} amplitude={0.05}>
                    <group scale={0.82}>
                        <Robot driver={waveDriver} hologram />
                    </group>
                </Hover>
            </group>
        </>
    );
}

export function TimelineStation({ station }: { station: Station }) {
    const { content } = usePortfolio();
    const paint = useMemo(() => paintTimeline(content.experience), [content.experience]);
    const trophy = PROPS.trophy;
    return (
        <>
            <WallMount station={station}>
                <WallDisplay station={station} width={6.7} height={2.75} paint={paint} />
                <Gear position={[along(station, -3.7), 1.0, 0.3]} radius={0.3} />
                <Gear position={[along(station, -3.35), 0.55, 0.25]} radius={0.2} speed={-1.3} />
            </WallMount>
            <group position={[station.side * trophy.x, 0, station.z + trophy.dz]}>
                <Pedestal width={0.7} height={0.85} depth={0.7} />
                <Projector position={[0, 0.85, 0]} height={0.4} radius={0.3} color={palette.gold} />
                <Hover position={[0, 1.1, 0]} amplitude={0.05}>
                    <Trophy scale={1.25} />
                </Hover>
            </group>
        </>
    );
}

export function MetricsStation({ station }: { station: Station }) {
    const { content } = usePortfolio();
    const paint = useMemo(() => paintMetrics(keyMetrics(content)), [content]);
    const count = Math.min(content.achievements.length, 4);
    const caseProp = PROPS.trophyCase;
    const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#9fe8ff", transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, depthWrite: false }), []);
    return (
        <>
            <WallMount station={station}>
                <WallDisplay station={station} width={4.4} height={2.6} paint={paint} y={0.2} />
            </WallMount>
            {/* Trophy case: one cup per published achievement. */}
            <group position={[station.side * caseProp.x, 0, station.z]}>
                <mesh material={sharedMaterials.metalDark} position={[0, 0.25, 0]}>
                    <boxGeometry args={[0.7, 0.5, 2]} />
                </mesh>
                <mesh material={glass} position={[0, 0.82, 0]}>
                    <boxGeometry args={[0.66, 0.64, 1.96]} />
                </mesh>
                <mesh material={sharedMaterials.glowViolet} position={[-station.side * 0.36, 0.5, 0]}>
                    <boxGeometry args={[0.02, 0.02, 1.9]} />
                </mesh>
                {Array.from({ length: count }, (_, i) => (
                    <Trophy key={i} spin={false} scale={0.55} position={[0, 0.5, (i - (count - 1) / 2) * 0.45]} rotation={[0, i * 0.7, 0]} />
                ))}
            </group>
        </>
    );
}

export function SkillTreeStation({ station }: { station: Station }) {
    const paint = useMemo(() => paintSkillTree(gameCopy.headline, gameCopy.specializations.map((s) => s.name)), []);
    return (
        <WallMount station={station}>
            <WallDisplay station={station} width={4.6} height={2.7} paint={paint} />
        </WallMount>
    );
}

export function StatsStation({ station }: { station: Station }) {
    const { content } = usePortfolio();
    const paint = useMemo(() => paintStats({
        projects: content.projects.length,
        stars: totalStars(content.projects),
        languages: languageBreakdown(content.projects),
        tags: topTags(content.projects),
    }), [content.projects]);
    return (
        <WallMount station={station}>
            <WallDisplay station={station} width={4.8} height={2.7} paint={paint} />
        </WallMount>
    );
}
