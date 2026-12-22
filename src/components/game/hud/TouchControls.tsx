"use client";

import { useEffect, useRef } from "react";
import { input } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";

const RADIUS = 52;

/**
 * Virtual stick on the left, boost and jump on the right. Pointer events with capture,
 * so a thumb that slides off the stick keeps steering until it lifts.
 */
export function TouchControls() {
    const phase = useGame((s) => s.phase);
    const dialog = useGame((s) => s.dialog);
    const knob = useRef<HTMLSpanElement>(null);
    const origin = useRef<{ x: number; y: number; id: number } | null>(null);

    const hidden = phase === "boot" || Boolean(dialog);

    // Hiding the controls unmounts them before a held stick or jump button
    // can report its release, so let go of everything whenever they hide.
    useEffect(() => {
        const letGo = () => {
            origin.current = null;
            input.joyX = 0;
            input.joyY = 0;
            input.touchJump = false;
            input.touchBoost = false;
        };
        if (hidden) letGo();
        return letGo;
    }, [hidden]);

    if (hidden) return null;

    const move = (x: number, y: number) => {
        if (!origin.current) return;
        let dx = x - origin.current.x;
        let dy = y - origin.current.y;
        const length = Math.hypot(dx, dy);
        if (length > RADIUS) {
            dx = (dx / length) * RADIUS;
            dy = (dy / length) * RADIUS;
        }
        input.joyX = dx / RADIUS;
        input.joyY = -dy / RADIUS;
        if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
        if (Math.abs(input.joyX) + Math.abs(input.joyY) > 0.1) useGame.getState().markMoved();
    };

    const release = (event: { pointerId: number }) => {
        // A second finger lifting must not drop the first one's hold.
        if (origin.current && origin.current.id !== event.pointerId) return;
        origin.current = null;
        input.joyX = 0;
        input.joyY = 0;
        if (knob.current) knob.current.style.transform = "";
    };

    return (
        <div className="touch-controls" aria-hidden onContextMenu={(event) => event.preventDefault()}>
            <div
                className="touch-stick"
                onPointerDown={(event) => {
                    if (origin.current) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    const rect = event.currentTarget.getBoundingClientRect();
                    origin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, id: event.pointerId };
                    move(event.clientX, event.clientY);
                }}
                onPointerMove={(event) => {
                    if (origin.current?.id === event.pointerId) move(event.clientX, event.clientY);
                }}
                onPointerUp={release}
                onPointerCancel={release}
                onLostPointerCapture={release}
            >
                <span ref={knob} className="touch-knob" />
            </div>
            <div className="touch-actions">
                <button
                    type="button"
                    tabIndex={-1}
                    className="touch-boost"
                    onPointerDown={(event) => {
                        event.currentTarget.setPointerCapture(event.pointerId);
                        input.touchBoost = true;
                    }}
                    onPointerUp={() => {
                        input.touchBoost = false;
                    }}
                    onPointerCancel={() => {
                        input.touchBoost = false;
                    }}
                >
                    Boost
                </button>
                <button
                    type="button"
                    tabIndex={-1}
                    className="touch-jump"
                    onPointerDown={(event) => {
                        event.currentTarget.setPointerCapture(event.pointerId);
                        input.jumpQueued = true;
                        input.touchJump = true;
                    }}
                    onPointerUp={() => {
                        input.touchJump = false;
                    }}
                    onPointerCancel={() => {
                        input.touchJump = false;
                    }}
                >
                    Jump
                </button>
            </div>
        </div>
    );
}
