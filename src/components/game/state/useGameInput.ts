"use client";

import { useEffect } from "react";
import { clearInput, input } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { sound } from "@/components/game/audio/sound";

const GAME_KEYS = new Set([
    "KeyW", "KeyA", "KeyS", "KeyD",
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    "Space", "ShiftLeft", "ShiftRight",
]);

/** Elements whose own keyboard behaviour must win over the game's. */
function isEditable(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function isActivatable(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && ["BUTTON", "A", "SUMMARY"].includes(target.tagName);
}

/**
 * Keyboard bindings. Movement keys feed `runtime.input`; one-shot actions
 * (inspect, close, help, mute) go to the store. Keys typed into a form field,
 * and Space/Enter on a focused button, are left to the browser.
 */
export function useGameInput() {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (isEditable(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
            const state = useGame.getState();
            if (state.phase === "boot") return;

            const onControl = isActivatable(event.target);
            const dialogOpen = state.dialog !== null;

            if (event.code === "Escape") {
                if (dialogOpen) {
                    event.preventDefault();
                    sound.close();
                    state.closeDialog();
                }
                return;
            }

            if (event.code === "KeyM") {
                state.setSound(!state.sound);
                return;
            }

            if (event.code === "KeyH" || (event.key === "?" && !dialogOpen)) {
                if (!dialogOpen) {
                    sound.open();
                    state.openDialog("help");
                }
                return;
            }

            if (event.code === "KeyE" || (event.code === "Enter" && !onControl)) {
                if (event.repeat) return;
                if (dialogOpen) {
                    sound.close();
                    state.closeDialog();
                } else {
                    input.interactQueued = true;
                }
                event.preventDefault();
                return;
            }

            if (dialogOpen) return;
            if (event.code === "Space" && onControl) return;
            if (!GAME_KEYS.has(event.code)) return;

            event.preventDefault();
            if (event.code === "Space" && !event.repeat) input.jumpQueued = true;
            input.keys.add(event.code);
        };

        const onKeyUp = (event: KeyboardEvent) => {
            input.keys.delete(event.code);
            // macOS sends no keyup for keys released while Command is down.
            if (event.key === "Meta") input.keys.clear();
        };

        // A key released while the window had no focus never sends keyup.
        const onBlur = () => clearInput();

        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("blur", onBlur);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
        };
    }, []);
}
