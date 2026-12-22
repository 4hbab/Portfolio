"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { fx } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { Dust, LightPool, SceneSetup } from "@/components/game/world/Atmosphere";
import { CameraRig } from "@/components/game/world/CameraRig";
import { Corridor } from "@/components/game/world/Corridor";
import { panelsPainted } from "@/components/game/world/HoloPanel";
import { loadKit } from "@/components/game/world/kit";
import { Bolts, JumpPads, PickupBursts } from "@/components/game/world/Pickups";
import { Player } from "@/components/game/world/Player";
import { Stations } from "@/components/game/world/Stations";
import { Viewports } from "@/components/game/world/Viewports";

/** Tells the shell the first finished frames are on screen, so the title can unlock. */
function ReadySignal({ onReady }: { onReady: () => void }) {
    const frames = useRef(0);
    const done = useRef(false);
    useEffect(() => () => {
        fx.warm = false;
    }, []);
    useFrame(() => {
        if (done.current || !panelsPainted()) return;
        frames.current += 1;
        if (frames.current > 2) {
            done.current = true;
            fx.warm = true;
            onReady();
        }
    });
    return null;
}

// Starts with this module, alongside the rest of the scene's code.
const kitReady = loadKit();

const FULL_DPR = 1.75;
const REDUCED_DPR = 1.25;

/** Longest a single frame may count for in a sample, in seconds. */
const MAX_FRAME_SHARE = 0.1;

/**
 * Steps down whenever a 2.5 s sample averages under 38 fps, for as long as the
 * tour runs on high: first the resolution, then, if that was not enough, to
 * the low preset. Never raises it again on its own:
 * flip-flopping would be worse than either setting.
 *
 * Each frame counts for at most MAX_FRAME_SHARE, so one stall (a shader
 * compile, a GC pause, the switch to high itself) can't drag a fast device
 * under the line, while a device that is slow on every frame still measures
 * slow: at 2 fps it reads as 10 fps.
 */
function QualityGovernor({ onSlow }: { onSlow: () => void }) {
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
        const { quality, phase } = useGame.getState();
        if (quality === "low" || phase === "boot") return;
        const share = Math.min(delta, MAX_FRAME_SHARE);
        s.warm += share;
        if (s.warm < 1.5) return;
        s.elapsed += share;
        s.frames += 1;
        if (s.elapsed >= 2.5) {
            const slow = s.frames / s.elapsed < 38;
            sample.current = { elapsed: 0, frames: 0, warm: slow ? 0 : s.warm };
            if (slow) onSlow();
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
    // Suspends until the models are in; a failed download reaches SceneBoundary.
    use(kitReady);
    const level = useGame((state) => state.level);
    const quality = useGame((state) => state.quality);
    const high = quality === "high";
    const [maxDpr, setMaxDpr] = useState(FULL_DPR);

    const onSlow = useCallback(() => {
        if (maxDpr > REDUCED_DPR && window.devicePixelRatio > REDUCED_DPR) {
            setMaxDpr(REDUCED_DPR);
            return;
        }
        const game = useGame.getState();
        game.setQuality("low");
        game.notify("Graphics lowered to keep the tour smooth");
    }, [maxDpr]);

    if (!level) return null;

    return (
        <Canvas
            className="!absolute inset-0"
            dpr={high ? [1, maxDpr] : 1}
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
            <LightPool key={quality} level={level} slots={high ? 4 : 2} />
            <Corridor level={level} />
            <Viewports level={level} />
            <Stations level={level} />
            <JumpPads level={level} />
            <Bolts level={level} />
            <PickupBursts />
            <Player />
            <CameraRig />
            <Dust level={level} count={high ? 420 : 140} />
            {high && <Effects />}
            <QualityGovernor onSlow={onSlow} />
            <ReadySignal onReady={onReady} />
        </Canvas>
    );
}
