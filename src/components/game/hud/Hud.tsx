"use client";

import { useMemo } from "react";
import { usePortfolio } from "@/components/PortfolioProvider";
import { sound } from "@/components/game/audio/sound";
import { MAX_RACKS, SECTION_IDS, SECTION_LABELS, stationById } from "@/components/game/level/level";
import { input } from "@/components/game/state/runtime";
import { masteryFor, useGame } from "@/components/game/state/store";
import { classicHref, rememberView } from "@/components/game/viewPreference";
import { BoltIcon, CheckIcon, HelpIcon, PageIcon, SoundIcon, StarIcon } from "@/components/game/hud/icons";

/** Top-of-screen progress: one node per section, each a fast-travel button. */
function ProgressTrack() {
    const section = useGame((s) => s.section);
    const completed = useGame((s) => s.completed);
    const visited = useGame((s) => s.visited);
    const travelTo = useGame((s) => s.travelTo);

    return (
        <nav aria-label="Corridor sections" className="hud-track">
            <ol>
                {SECTION_IDS.map((id, i) => {
                    const done = completed.includes(id);
                    const current = section === id;
                    const status = current ? "current section" : done ? "cleared" : visited.includes(id) ? "visited" : "not yet visited";
                    return (
                        <li key={id} className="hud-track-item" data-state={current ? "current" : done ? "done" : "todo"}>
                            {i > 0 && <span className="hud-track-link" aria-hidden />}
                            <button
                                type="button"
                                className="hud-track-node"
                                aria-current={current ? "step" : undefined}
                                aria-label={`${SECTION_LABELS[id]}: ${status}. Travel here.`}
                                onClick={() => {
                                    // In flight, the section being left is still "current": allow turning back.
                                    if (current && !useGame.getState().travel) return;
                                    sound.travel();
                                    travelTo(id);
                                }}
                            >
                                <span className="hud-track-dot" aria-hidden>
                                    {current ? <StarIcon className="size-3.5" /> : done ? <CheckIcon className="size-3.5" /> : null}
                                </span>
                                <span className="hud-track-label">{SECTION_LABELS[id]}</span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

function BoltCounter() {
    const bolts = useGame((s) => s.bolts);
    const tick = useGame((s) => s.pickupTick);
    const total = useGame((s) => s.level?.bolts.length ?? 0);
    return (
        <div className="hud-bolts" role="img" aria-label={`${bolts} bolts collected of ${total} in the corridor`}>
            <BoltIcon className="size-7 text-neon-gold" />
            <span key={tick} className="hud-bolts-count" data-pop={tick > 0 || undefined}>
                {String(bolts).padStart(3, "0")}
            </span>
            <span className="hud-bolts-total">/{total}</span>
        </div>
    );
}

function SystemButtons() {
    const soundOn = useGame((s) => s.sound);
    const setSound = useGame((s) => s.setSound);
    const openDialog = useGame((s) => s.openDialog);
    return (
        <div className="flex items-center gap-1.5">
            <span className="hud-brand" aria-hidden>
                SA<span className="text-neon-cyan">{"//"}</span>
            </span>
            <button type="button" className="hud-icon-button" aria-pressed={soundOn} aria-label={soundOn ? "Mute sound (M)" : "Turn sound on (M)"} onClick={() => setSound(!soundOn)}>
                <SoundIcon on={soundOn} className="size-5" />
            </button>
            <button
                type="button"
                className="hud-icon-button"
                aria-label="Controls and settings (H)"
                onClick={() => {
                    sound.open();
                    openDialog("help");
                }}
            >
                <HelpIcon className="size-5" />
            </button>
            <a href={classicHref} className="hud-icon-button hud-classic" onClick={() => rememberView("classic")}>
                <PageIcon className="size-5" />
                <span className="hidden lg:inline">Classic view</span>
                <span className="sr-only lg:hidden">Switch to the classic portfolio view</span>
            </a>
        </div>
    );
}

function SectionBanner() {
    const tick = useGame((s) => s.bannerTick);
    const section = useGame((s) => s.section);
    const number = SECTION_IDS.indexOf(section) + 1;
    if (tick === 0) return null;
    return (
        <div key={tick} className="hud-banner" aria-hidden>
            <span className="hud-banner-kicker">Section {String(number).padStart(2, "0")}</span>
            <span className="hud-banner-title">{SECTION_LABELS[section]}</span>
        </div>
    );
}

/** Milestones and notices. The Announcer reads the same text out. */
function Toast() {
    const toast = useGame((s) => s.toast);
    if (!toast) return null;
    return <p key={toast.id} className="hud-toast" aria-hidden>{toast.text}</p>;
}

/** The contextual action, also a button for mouse and touch. */
function ActionPrompt({ touch }: { touch: boolean }) {
    const active = useGame((s) => s.activeStation);
    const level = useGame((s) => s.level);
    const phase = useGame((s) => s.phase);
    const station = stationById(level, active);
    if (!station || phase !== "playing") return null;
    return (
        <button
            type="button"
            className="hud-prompt"
            onClick={() => {
                input.interactQueued = true;
            }}
        >
            <span className="hud-key" aria-hidden>{touch ? "TAP" : "E"}</span>
            <span>{station.prompt}</span>
        </button>
    );
}

function ControlsHint() {
    const moved = useGame((s) => s.hasMoved);
    return (
        <div className="hud-hint" data-collapsed={moved || undefined} aria-hidden>
            {moved ? (
                <span><kbd>H</kbd> Controls</span>
            ) : (
                <>
                    <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move</span>
                    <span><kbd>Space</kbd> Jump · hold to hover</span>
                    <span><kbd>Shift</kbd> Boost</span>
                    <span><kbd>E</kbd> Inspect</span>
                </>
            )}
        </div>
    );
}

function MasteryMeter() {
    const { content } = usePortfolio();
    const section = useGame((s) => s.section);
    const level = useGame((s) => s.level);
    const collected = useGame((s) => s.collected);
    const inspecting = useGame((s) => s.dialog !== null);
    const groups = useMemo(() => content.skillGroups.slice(0, MAX_RACKS), [content.skillGroups]);
    if (section !== "tech" || inspecting || groups.length === 0) return null;
    const rows = groups.map((group) => ({ group, ...masteryFor(level, collected, group.id) }));
    const got = rows.reduce((sum, row) => sum + row.got, 0);
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const percent = total ? Math.round((got / total) * 100) : 0;
    return (
        <aside className="hud-mastery" aria-label={`Skill mastery ${percent} percent`}>
            <p className="hud-mastery-title">
                Skill mastery <span>{percent}%</span>
            </p>
            {/* Stands in for the list where the screen is too small for it. */}
            <span className="hud-mastery-bar hud-mastery-total" aria-hidden>
                <span style={{ transform: `scaleX(${percent / 100})` }} />
            </span>
            <ul>
                {rows.map(({ group, got: g, total: t }) => (
                    <li key={group.id} data-full={t > 0 && g === t ? "" : undefined}>
                        <span className="hud-mastery-name">{group.name}</span>
                        <span className="hud-mastery-bar" aria-hidden>
                            <span style={{ transform: `scaleX(${t ? g / t : 0})` }} />
                        </span>
                    </li>
                ))}
            </ul>
        </aside>
    );
}

export function Hud({ touch }: { touch: boolean }) {
    const phase = useGame((s) => s.phase);
    const dialogOpen = useGame((s) => s.dialog !== null);
    if (phase === "boot") return null;
    return (
        <div className="hud" inert={dialogOpen}>
            <header className="hud-top">
                <SystemButtons />
                <ProgressTrack />
                <BoltCounter />
            </header>
            <SectionBanner />
            <Toast />
            <MasteryMeter />
            <div className="hud-bottom">
                {!touch && <ControlsHint />}
                <ActionPrompt touch={touch} />
            </div>
        </div>
    );
}
