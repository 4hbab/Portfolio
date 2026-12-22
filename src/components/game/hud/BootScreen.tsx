"use client";

import { useEffect, useRef } from "react";
import { usePortfolio } from "@/components/PortfolioProvider";
import { gameCopy } from "@/components/game/config/gameCopy";
import { currentRole } from "@/components/game/level/derive";
import { useGame } from "@/components/game/state/store";
import { classicHref, rememberView } from "@/components/game/viewPreference";
import { PageIcon, PlayIcon, SoundIcon } from "@/components/game/hud/icons";

export type Support = "checking" | "ok" | "none";

/**
 * The title screen. Server-rendered, so the name and role are in the HTML
 * (and on screen) before any 3D code arrives; Start unlocks once the corridor
 * has drawn its first frames. It is also where the tour ends up if the 3D view
 * can't run or its graphics context is lost: then it offers the classic view.
 */
export function BootScreen({ support, ready, lost, touch, onStart }: { support: Support; ready: boolean; lost: boolean; touch: boolean; onStart: () => void }) {
    const { content } = usePortfolio();
    const phase = useGame((s) => s.phase);
    const soundOn = useGame((s) => s.sound);
    const setSound = useGame((s) => s.setSound);
    const reducedMotion = useGame((s) => s.reducedMotion);
    const startButton = useRef<HTMLButtonElement>(null);
    const classicLink = useRef<HTMLAnchorElement>(null);
    const canStart = support === "ok" && ready && !lost;

    useEffect(() => {
        if (canStart && phase === "boot") startButton.current?.focus({ preventScroll: true });
    }, [canStart, phase]);

    // After a mid-tour loss, focus may still be on a HUD control that is gone.
    useEffect(() => {
        if (lost) classicLink.current?.focus({ preventScroll: true });
    }, [lost]);

    // Enter starts from anywhere on the title screen.
    useEffect(() => {
        if (!canStart || phase !== "boot") return;
        const onKey = (event: KeyboardEvent) => {
            if (event.code !== "Enter" || event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return;
            event.preventDefault();
            onStart();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [canStart, phase, onStart]);

    // So does A or Start on a gamepad, which sends no DOM events.
    useEffect(() => {
        if (!canStart || phase !== "boot") return;
        // A button still down from before must be let go first.
        let armed = false;
        let frame = requestAnimationFrame(function poll() {
            const pads = navigator.getGamepads?.() ?? [];
            const down = Array.from(pads).some((pad) => pad?.buttons[0]?.pressed || pad?.buttons[9]?.pressed);
            if (down && armed) {
                onStart();
                return;
            }
            if (!down) armed = true;
            frame = requestAnimationFrame(poll);
        });
        return () => cancelAnimationFrame(frame);
    }, [canStart, phase, onStart]);

    if (phase !== "boot") return null;

    const role = currentRole(content);
    const unsupported = support === "none" || lost;

    return (
        <section className="boot" aria-labelledby="boot-title">
            <div className="boot-panel">
                <p className="boot-kicker">Interactive portfolio · Deck 00</p>
                <h1 id="boot-title" className="boot-title">{content.profile.name}</h1>
                <p className="boot-handle">
                    {gameCopy.handle}
                    {content.profile.availability && <span className="boot-status">{content.profile.availability}</span>}
                </p>
                <p className="boot-role">
                    {gameCopy.headline}
                    {role && <span> · {role}</span>}
                </p>
                <p className="boot-tagline">{content.profile.tagline}</p>

                {unsupported ? (
                    <div className="boot-warning" role="alert">
                        <p>
                            {lost
                                ? "The 3D view stopped working on this device."
                                : "This browser can’t run the 3D tour (WebGL is unavailable or turned off)."}
                        </p>
                        <a ref={classicLink} href={classicHref} className="boot-start" onClick={() => rememberView("classic")}>
                            <PageIcon className="size-5" /> Open the classic portfolio
                        </a>
                    </div>
                ) : (
                    <>
                        <div className="boot-actions">
                            <button ref={startButton} type="button" className="boot-start" disabled={!canStart} onClick={onStart} aria-describedby="boot-status">
                                <PlayIcon className="size-5" />
                                {canStart ? "Start tour" : "Booting systems…"}
                                {canStart && !touch && <span className="hud-key" aria-hidden>Enter</span>}
                            </button>
                            <a href={classicHref} className="boot-secondary" onClick={() => rememberView("classic")}>
                                <PageIcon className="size-5" /> Classic view
                            </a>
                        </div>
                        <p id="boot-status" className="boot-loading" data-ready={canStart || undefined} aria-live="polite">
                            <span aria-hidden className="boot-loading-bar"><span /></span>
                            {canStart ? "Corridor online. A five-stop walk: about, experience, tech stack, projects, contact." : "Loading the corridor…"}
                        </p>
                        <div className="boot-options">
                            <button type="button" className="boot-toggle" aria-pressed={soundOn} onClick={() => setSound(!soundOn)}>
                                <SoundIcon on={soundOn} className="size-5" />
                                Sound {soundOn ? "on" : "off"}
                            </button>
                            <span className="boot-controls" aria-hidden>
                                {touch
                                    ? "Left stick to move · tap a prompt to inspect"
                                    : <><kbd>WASD</kbd> move · <kbd>Space</kbd> jump · <kbd>E</kbd> inspect</>}
                            </span>
                        </div>
                        {reducedMotion && (
                            <p className="boot-note">Reduced motion is on: camera moves are cut short and nothing shakes. Prefer plain reading? The classic view has everything.</p>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}
