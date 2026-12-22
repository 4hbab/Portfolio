"use client";

import { useEffect, useRef } from "react";
import { sound } from "@/components/game/audio/sound";
import { SECTION_IDS, SECTION_LABELS, stationById } from "@/components/game/level/level";
import { fx } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { CloseIcon } from "@/components/game/hud/icons";
import {
    AboutPanel,
    BriefingPanel,
    ContactPanel,
    MetricsPanel,
    ProjectPanel,
    RackPanel,
    SkillTreePanel,
    StatsPanel,
    TimelinePanel,
    TriviaPanel,
} from "@/components/game/hud/panels/Panels";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The readable side of every station. A modal dialog: focus moves in, Tab
 * stays inside, Escape (or E) closes, and focus returns to the game.
 */
export function InspectDialog({ onClosed }: { onClosed: () => void }) {
    const dialogId = useGame((s) => s.dialog);
    const level = useGame((s) => s.level);
    const closeDialog = useGame((s) => s.closeDialog);
    const ref = useRef<HTMLDivElement>(null);
    const station = stationById(level, dialogId);
    const open = dialogId !== null;

    useEffect(() => {
        if (!open) return;
        const node = ref.current;
        node?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Tab" || !node) return;
            // Focus fell out of the dialog (its element was removed): bring it back.
            const outside = !node.contains(document.activeElement);
            const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
            if (items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            if (event.shiftKey && (outside || document.activeElement === first)) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && (outside || document.activeElement === last)) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("keydown", onKey);
            onClosed();
        };
    }, [open, dialogId, onClosed]);

    // The camera frames the display in whatever space the sheet leaves.
    useEffect(() => {
        const node = ref.current;
        if (!open || !node) return;
        const observer = new ResizeObserver(() => {
            fx.sheetCover = node.offsetHeight / window.innerHeight;
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, [open]);

    if (!open) return null;

    const side = station?.side === 1 ? "left" : "right";
    const kicker = station ? `Section ${SECTION_IDS.indexOf(station.section) + 1} · ${SECTION_LABELS[station.section]}` : "Systems";
    const title = station?.title ?? "Controls & settings";

    const close = () => {
        sound.close();
        closeDialog();
    };

    return (
        <div className="dialog-layer" data-side={side}>
            <button type="button" className="dialog-scrim" aria-label="Close" tabIndex={-1} onClick={close} />
            <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className="dialog" data-kind={station?.kind ?? "help"}>
                <header className="dialog-head">
                    <div>
                        <p className="dialog-kicker">{kicker}</p>
                        <h2 id="dialog-title" className="dialog-title" tabIndex={-1}>{title}</h2>
                    </div>
                    <button type="button" className="dialog-close" onClick={close} data-autofocus>
                        <CloseIcon className="size-5" />
                        <span className="sr-only">Close</span>
                        <span className="hud-key" aria-hidden>Esc</span>
                    </button>
                </header>
                <div className="dialog-body">
                    {!station && <BriefingPanel />}
                    {station?.kind === "welcome" && <BriefingPanel />}
                    {station?.kind === "about" && <AboutPanel />}
                    {station?.kind === "timeline" && <TimelinePanel />}
                    {station?.kind === "metrics" && <MetricsPanel />}
                    {station?.kind === "rack" && <RackPanel groupId={station.refId ?? ""} />}
                    {station?.kind === "skilltree" && <SkillTreePanel />}
                    {station?.kind === "trivia" && <TriviaPanel />}
                    {station?.kind === "project" && <ProjectPanel projectId={station.refId ?? ""} number={station.index + 1} />}
                    {station?.kind === "stats" && <StatsPanel />}
                    {station?.kind === "portal" && <ContactPanel />}
                </div>
            </div>
        </div>
    );
}
