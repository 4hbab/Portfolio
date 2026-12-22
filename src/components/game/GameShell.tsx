"use client";

import { Component, type MouseEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { usePortfolio } from "@/components/PortfolioProvider";
import { sound } from "@/components/game/audio/sound";
import { hudFont } from "@/components/game/fonts";
import { BootScreen, type Support } from "@/components/game/hud/BootScreen";
import { Hud } from "@/components/game/hud/Hud";
import { InspectDialog } from "@/components/game/hud/InspectDialog";
import { TouchControls } from "@/components/game/hud/TouchControls";
import { buildLevel, stationById } from "@/components/game/level/level";
import { clearInput, resetRuntime } from "@/components/game/state/runtime";
import { resetGame, useGame } from "@/components/game/state/store";
import { useGameInput } from "@/components/game/state/useGameInput";
import { fetchKit } from "@/components/game/world/kitFile";
import { classicHref, QUALITY_KEY, rememberView, SOUND_KEY } from "@/components/game/viewPreference";

// three.js and the scene only ever run in the browser, in their own chunk.
const GameCanvas = dynamic(() => import("@/components/game/world/GameCanvas"), { ssr: false });

/** A scene that fails to load or to create its renderer ends the tour, not the page. */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: unknown) {
        console.error("The 3D tour could not start.", error);
        this.props.onError();
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

let webglSupport: Support | null = null;
/** WebGL runs on the processor here: there is no graphics card, or it is blocked. */
let softwareRendering = false;
/** three.js needs WebGL 2; a WebGL 1 context is not enough. */
function detectWebGL(): Support {
    if (webglSupport) return webglSupport;
    try {
        const canvas = document.createElement("canvas");
        const gl = canvas.getContext("webgl2");
        webglSupport = gl ? "ok" : "none";
        if (gl) {
            const info = gl.getExtension("WEBGL_debug_renderer_info");
            const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
            softwareRendering = /swiftshader|llvmpipe|softpipe|basic render/i.test(renderer);
        }
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
        webglSupport = "none";
    }
    return webglSupport;
}

const noopSubscribe = () => () => {};

function useMedia(query: string, serverValue = false) {
    return useSyncExternalStore(
        (notify) => {
            const list = window.matchMedia(query);
            list.addEventListener("change", notify);
            return () => list.removeEventListener("change", notify);
        },
        () => window.matchMedia(query).matches,
        () => serverValue,
    );
}

/** Screen-reader narration: section changes and what can be done here. */
function Announcer({ touch }: { touch: boolean }) {
    const announcement = useGame((s) => s.announcement);
    const level = useGame((s) => s.level);
    const active = useGame((s) => s.activeStation);
    const station = stationById(level, active);
    return (
        <>
            <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
            <p className="sr-only" aria-live="polite">{station ? `${station.title} nearby. ${touch ? "Tap the prompt" : "Press E"} to ${station.prompt.toLowerCase()}.` : ""}</p>
        </>
    );
}

export function GameShell() {
    const { content } = usePortfolio();
    const level = useMemo(() => buildLevel(content), [content]);
    const support = useSyncExternalStore(noopSubscribe, detectWebGL, () => "checking" as Support);
    const reducedMotion = useMedia("(prefers-reduced-motion: reduce)");
    const touch = useMedia("(pointer: coarse)");
    const [ready, setReady] = useState(false);
    const [lost, setLost] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const placed = useRef(false);

    useGameInput();

    useEffect(() => {
        useGame.getState().setLevel(level);
        if (!placed.current) {
            placed.current = true;
            resetRuntime(level.spawnZ);
        }
    }, [level]);

    useEffect(() => {
        useGame.getState().setReducedMotion(reducedMotion);
    }, [reducedMotion]);

    useEffect(() => {
        if (support === "ok") void fetchKit();
    }, [support]);

    // Sound follows the store synchronously, so the toggle's click is the user
    // gesture the browser needs before audio may start. The choice persists.
    useEffect(() => {
        try {
            if (localStorage.getItem(SOUND_KEY) === "on") useGame.getState().setSound(true);
            const quality = localStorage.getItem(QUALITY_KEY);
            // Starting low beats finding out: switching later recompiles every shader mid-walk.
            if (quality === "low" || (quality === null && softwareRendering)) useGame.getState().setQuality("low");
        } catch {
            // No storage, no memory of the choice; sound stays off.
        }
        const unsubscribe = useGame.subscribe((state, previous) => {
            if (state.sound === previous.sound) return;
            if (state.sound && state.phase !== "boot") sound.enable();
            if (!state.sound) sound.disable();
            try {
                localStorage.setItem(SOUND_KEY, state.sound ? "on" : "off");
            } catch {
                // Ignore: the setting still applies for this visit.
            }
        });
        const onVisibility = () => sound.setHidden(document.hidden);
        document.addEventListener("visibilitychange", onVisibility);
        const unlock = () => sound.unlock();
        window.addEventListener("pointerdown", unlock);
        window.addEventListener("keydown", unlock);
        return () => {
            unsubscribe();
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pointerdown", unlock);
            window.removeEventListener("keydown", unlock);
            sound.disable();
        };
    }, []);

    const start = useCallback(() => {
        const game = useGame.getState();
        if (game.phase !== "boot") return;
        if (game.sound) sound.enable();
        sound.open();
        resetRuntime(game.level?.spawnZ ?? level.spawnZ);
        game.start();
        game.announce("Tour started. Walk forward with W or the arrow keys.");
        rememberView("game");
        root.current?.focus({ preventScroll: true });
    }, [level.spawnZ]);

    const returnFocus = useCallback(() => {
        root.current?.focus({ preventScroll: true });
    }, []);

    // A mouse click leaves focus on the HUD button, where Space would press it
    // again instead of jumping. Keyboard activation (detail 0) keeps its focus.
    const onClick = useCallback((event: MouseEvent) => {
        if (event.detail === 0 || !(event.target instanceof Element)) return;
        if (event.target.closest(".hud button")) root.current?.focus({ preventScroll: true });
    }, []);

    const onReady = useCallback(() => setReady(true), []);
    // With the canvas gone the tour can't go on: back to the title screen,
    // which explains what happened and links to the classic view. Boot phase
    // also closes any dialog, hides the HUD and touch controls, and stops
    // game keys.
    const onContextLost = useCallback(() => {
        setLost(true);
        clearInput();
        sound.disable();
        resetGame();
    }, []);

    return (
        <div ref={root} data-game-root tabIndex={-1} className={`${hudFont.variable} game-root`} onClick={onClick}>
            <a href={classicHref} className="skip-to-content" onClick={() => rememberView("classic")}>
                Skip to classic portfolio view
            </a>
            <div className="game-stage" aria-hidden>
                {support === "ok" && !lost && (
                    <SceneBoundary onError={onContextLost}>
                        <GameCanvas onReady={onReady} onContextLost={onContextLost} />
                    </SceneBoundary>
                )}
            </div>
            <div className="game-overlay" aria-hidden />
            <Hud touch={touch} />
            {touch && <TouchControls />}
            <InspectDialog onClosed={returnFocus} />
            <BootScreen support={support} ready={ready} lost={lost} touch={touch} onStart={start} />
            <Announcer touch={touch} />
            <noscript>
                <div className="boot-noscript">
                    The 3D tour needs JavaScript. <a href={classicHref}>Open the classic portfolio</a>.
                </div>
            </noscript>
        </div>
    );
}
