"use client";

import { useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { useGame } from "@/components/game/state/store";
import { Dust, LightPool, SceneSetup } from "@/components/game/world/Atmosphere";
import { CameraRig } from "@/components/game/world/CameraRig";
import { Corridor } from "@/components/game/world/Corridor";
import { Bolts, JumpPads, PickupBursts } from "@/components/game/world/Pickups";
import { Player } from "@/components/game/world/Player";
import { Stations } from "@/components/game/world/Stations";

/** Tells the shell the first frames are on screen, so the title can unlock. */
function ReadySignal({ onReady }: { onReady: () => void }) {
    const frames = useRef(0);
    const done = useRef(false);
    useFrame(() => {
        if (done.current) return;
        frames.current += 1;
        if (frames.current > 2) {
            done.current = true;
            onReady();
        }
    });
    return null;
}

/** Longest a single frame may count for in a sample, in seconds. */
const MAX_FRAME_SHARE = 0.1;

/**
 * Drops to the low preset whenever a 2.5 s sample averages under 38 fps, for
 * as long as the tour runs on high. Never raises it again on its own:
 * flip-flopping would be worse than either setting.
 *
 * Each frame counts for at most MAX_FRAME_SHARE, so one stall (a shader
 * compile, a GC pause, the switch to high itself) can't drag a fast device
 * under the line, while a device that is slow on every frame still measures
 * slow: at 2 fps it reads as 10 fps.
 */
function QualityGovernor() {
    const sample = useRef({ elapsed: 0, frames: 0, warm: 0 });

    // Start over, warm-up included, when the tab is shown again (frames were
    // paused while it was hidden) and when quality changes (switching to high
    // mounts the effects, and those first frames are slow on any device).
    useEffect(() => {
        const restart = () => {
            sample.current = { elapsed: 0, frames: 0, warm: 0 };
        };
        const onVisibility = () => {
            if (!document.hidden) restart();
        };
        const unsubscribe = useGame.subscribe((state, previous) => {
            if (state.quality !== previous.quality) restart();
        });
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            unsubscribe();
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, []);

    useFrame((_, delta) => {
        const s = sample.current;
        const { quality, phase, setQuality } = useGame.getState();
        if (quality === "low" || phase === "boot") return;
        const share = Math.min(delta, MAX_FRAME_SHARE);
        s.warm += share;
        if (s.warm < 1.5) return;
        s.elapsed += share;
        s.frames += 1;
        if (s.elapsed >= 2.5) {
            if (s.frames / s.elapsed < 38) setQuality("low");
            s.elapsed = 0;
            s.frames = 0;
        }
    });
    return null;
}

function Effects() {
    return (
        <EffectComposer multisampling={4} enableNormalPass={false}>
            <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} intensity={0.85} radius={0.72} />
            <Vignette offset={0.22} darkness={0.72} />
        </EffectComposer>
    );
}

export default function GameCanvas({ onReady, onContextLost }: { onReady: () => void; onContextLost: () => void }) {
    const level = useGame((state) => state.level);
    const quality = useGame((state) => state.quality);
    const high = quality === "high";

    if (!level) return null;

    return (
        <Canvas
            className="!absolute inset-0"
            dpr={high ? [1, 1.75] : 1}
            gl={{ antialias: true, powerPreference: "high-performance", stencil: false }}
            camera={{ fov: 50, near: 0.1, far: 140, position: [1.2, 1.3, level.spawnZ + 3.6] }}
            onCreated={({ gl }) => {
                gl.toneMapping = THREE.ACESFilmicToneMapping;
                gl.toneMappingExposure = 1.05;
                gl.domElement.addEventListener("webglcontextlost", (event) => {
                    event.preventDefault();
                    onContextLost();
                });
            }}
            aria-hidden
        >
            <SceneSetup />
            <LightPool level={level} />
            <Corridor level={level} />
            <Stations level={level} />
            <JumpPads level={level} />
            <Bolts level={level} />
            <PickupBursts />
            <Player />
            <CameraRig />
            <Dust level={level} count={high ? 420 : 140} />
            {high && <Effects />}
            <QualityGovernor />
            <ReadySignal onReady={onReady} />
        </Canvas>
    );
}
