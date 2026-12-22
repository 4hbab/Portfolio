"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { fx } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { Dust, LightPool, SceneSetup } from "@/components/game/world/Atmosphere";
import { CameraRig } from "@/components/game/world/CameraRig";
import { Corridor } from "@/components/game/world/Corridor";
import { Effects } from "@/components/game/world/Effects";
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

/** Resolution caps for each preset, best first. The governor walks down them. */
const DPR_STEPS = { high: [1.5, 1.25, 1], low: [1, 0.75] } as const;

/** Under this the tour steps down. Below 60 with room to spare, so a 50 Hz screen is not "slow". */
const SLOW_FPS = 47;
/**
 * On low there is only sharpness left to give up, so it takes a worse rate. It
 * is also under 30, which some phones cap pages at to save power.
 */
const SLOW_FPS_LOW = 27;

/** Longest a single frame may count for in a sample, in seconds. */
const MAX_FRAME_SHARE = 0.1;

/**
 * Steps down whenever a 2.5 s sample averages under the line, for as long as the
 * tour runs: first the resolution, which is seamless, then, if that was not
 * enough, to the low preset, which has to recompile the shaders. Never raises it
 * again on its own: flip-flopping would be worse than either setting.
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
        if (phase === "boot") return;
        const share = Math.min(delta, MAX_FRAME_SHARE);
        s.warm += share;
        if (s.warm < 1.5) return;
        s.elapsed += share;
        s.frames += 1;
        if (s.elapsed >= 2.5) {
            const slow = s.frames / s.elapsed < (quality === "low" ? SLOW_FPS_LOW : SLOW_FPS);
            sample.current = { elapsed: 0, frames: 0, warm: slow ? 0 : s.warm };
            if (slow) onSlow();
        }
    });
    return null;
}

export default function GameCanvas({ onReady, onContextLost }: { onReady: () => void; onContextLost: () => void }) {
    // Suspends until the models are in; a failed download reaches SceneBoundary.
    use(kitReady);
    const level = useGame((state) => state.level);
    const quality = useGame((state) => state.quality);
    const high = quality === "high";
    const [step, setStep] = useState({ high: 0, low: 0 });
    const maxDpr = DPR_STEPS[quality][step[quality]];

    const onSlow = useCallback(() => {
        // Skip the caps that are above this screen's own resolution: they change nothing.
        const next = DPR_STEPS[quality].findIndex((dpr, i) => i > step[quality] && dpr < Math.min(maxDpr, window.devicePixelRatio));
        if (next !== -1) {
            setStep({ ...step, [quality]: next });
            return;
        }
        if (quality === "low") return;
        const game = useGame.getState();
        game.setQuality("low");
        game.notify("Graphics lowered to keep the tour smooth");
    }, [quality, step, maxDpr]);

    if (!level) return null;

    return (
        <Canvas
            className="!absolute inset-0"
            dpr={[Math.min(1, maxDpr), maxDpr]}
            gl={{ antialias: true, powerPreference: "high-performance", stencil: false, toneMappingExposure: 1.05 }}
            camera={{ fov: 50, near: 0.1, far: 140, position: [1.2, 1.3, level.spawnZ + 3.6] }}
            // Tone mapping is ACES, the default. Not set here: `Effects` has turned it off by now.
            onCreated={({ gl }) => {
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
