"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { usePortfolio } from "@/components/PortfolioProvider";
import { PROPS, type Station } from "@/components/game/level/level";
import { HoloPanel } from "@/components/game/world/HoloPanel";
import { beamMaterial, palette, sharedMaterials } from "@/components/game/world/materials";
import { paintArcadeScreen, paintCodeScreen, paintMarquee, paintProjectSign } from "@/components/game/world/paint";
import { ArcadeCabinet, Gear, Hover, Pedestal, Projector } from "@/components/game/world/stations/props";
import { WallDisplay, WallMount } from "@/components/game/world/stations/WallStations";

/** Projects alternate between three booth styles so the bay does not repeat. */
export function ProjectStation({ station }: { station: Station }) {
    const { content } = usePortfolio();
    const project = content.projects.find((p) => p.id === station.refId);
    const title = project?.title ?? station.title;
    const language = project?.language ?? project?.tags[0] ?? null;
    const tags = useMemo(() => project?.tags ?? [], [project]);
    const sign = useMemo(() => paintProjectSign(station.index + 1, title, language), [station.index, title, language]);
    const action = project?.liveUrl ? "Play demo · press E" : "View code · press E";
    const variant = station.index % 3;
    const prop = PROPS.booth;
    const side = station.side || -1;

    return (
        <>
            <WallMount station={station}>
                <WallDisplay station={station} width={3.1} height={1.05} paint={sign} y={0.95} />
            </WallMount>
            <group position={[side * prop.x, 0, station.z]} rotation={[0, -side * (Math.PI / 2), 0]}>
                {variant === 0 && <ArcadeBooth stationId={station.id} title={title} tags={tags} action={action} />}
                {variant === 1 && <HoloTableBooth stationId={station.id} title={title} tags={tags} />}
                {variant === 2 && <TerminalBooth stationId={station.id} title={title} tags={tags} />}
                <Gear position={[0.95, 2.2, -0.4]} radius={0.26} speed={station.index % 2 ? -0.7 : 0.7} />
            </group>
        </>
    );
}

function ArcadeBooth({ stationId, title, tags, action }: { stationId: string; title: string; tags: string[]; action: string }) {
    const screen = useMemo(() => paintArcadeScreen(title, tags.slice(0, 3).join(" · "), action), [title, tags, action]);
    const marquee = useMemo(() => paintMarquee(title), [title]);
    return <ArcadeCabinet screen={screen} marquee={marquee} stationId={stationId} />;
}

function HoloTableBooth({ stationId, title, tags }: { stationId: string; title: string; tags: string[] }) {
    const screen = useMemo(() => paintCodeScreen(title, tags), [title, tags]);
    const wire = useMemo(() => new THREE.MeshBasicMaterial({ color: palette.cyan.clone().multiplyScalar(2), wireframe: true, toneMapped: false }), []);
    const fill = useMemo(() => beamMaterial(palette.violet, 0.18), []);
    return (
        <group>
            <mesh material={sharedMaterials.whitePlastic} position={[0, 0.42, 0]}>
                <cylinderGeometry args={[0.62, 0.7, 0.84, 40]} />
            </mesh>
            <mesh material={sharedMaterials.glowCyan} position={[0, 0.85, 0]}>
                <torusGeometry args={[0.6, 0.015, 8, 48]} />
            </mesh>
            <Projector position={[0, 0.84, 0]} height={0.3} radius={0.45} />
            <Hover position={[0, 1.55, 0]} turn={0.5} amplitude={0.05}>
                <mesh material={wire}>
                    <icosahedronGeometry args={[0.36, 1]} />
                </mesh>
                <mesh material={fill}>
                    <icosahedronGeometry args={[0.3, 1]} />
                </mesh>
                <mesh material={sharedMaterials.glowViolet} rotation={[Math.PI / 2.4, 0, 0]}>
                    <torusGeometry args={[0.55, 0.008, 6, 64]} />
                </mesh>
            </Hover>
            <HoloPanel width={1.2} height={0.75} paint={screen} stationId={stationId} resolution={320} position={[0, 1.55, -0.55]} />
        </group>
    );
}

function TerminalBooth({ stationId, title, tags }: { stationId: string; title: string; tags: string[] }) {
    const screen = useMemo(() => paintCodeScreen(title, tags), [title, tags]);
    return (
        <group>
            <Pedestal width={0.9} height={1.0} depth={0.7} />
            <mesh material={sharedMaterials.metal} position={[0, 1.12, -0.05]}>
                <boxGeometry args={[0.12, 0.25, 0.12]} />
            </mesh>
            <group position={[0, 1.55, 0]} rotation={[-0.12, 0, 0]}>
                <mesh material={sharedMaterials.metalDark}>
                    <boxGeometry args={[1.2, 0.8, 0.07]} />
                </mesh>
                <HoloPanel width={1.1} height={0.7} paint={screen} stationId={stationId} resolution={320} position={[0, 0, 0.04]} intensity={1.05} />
            </group>
            <Hover position={[0.0, 2.35, 0]} turn={0.8} amplitude={0.05}>
                {[0, 1, 2].map((i) => (
                    <mesh key={i} material={i === 1 ? sharedMaterials.glowViolet : sharedMaterials.glowCyanSoft} position={[0, i * 0.16, 0]} rotation={[0, i * 0.5, 0]}>
                        <boxGeometry args={[0.24 - i * 0.05, 0.1, 0.24 - i * 0.05]} />
                    </mesh>
                ))}
            </Hover>
        </group>
    );
}
