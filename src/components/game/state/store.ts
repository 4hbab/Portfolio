import { create } from "zustand";
import { SECTION_IDS, stationById, type Level, type SectionId } from "@/components/game/level/level";

/**
 * Game state that the HUD renders. Anything that changes every frame (the
 * bot's position, input axes) lives in `runtime.ts` instead, so the frame
 * loop never triggers a React render.
 */

export type Phase = "boot" | "playing" | "inspecting" | "victory";
export type Quality = "high" | "low";
/** A station id, or "help" for the briefing opened from the HUD. */
export type DialogId = string;

export interface GameState {
    level: Level | null;
    phase: Phase;
    section: SectionId;
    visited: SectionId[];
    completed: SectionId[];
    /** Bolts on the counter: pickups plus trivia rewards. */
    bolts: number;
    collected: Record<string, true>;
    /** Bumped on every pickup so the counter can replay its pop. */
    pickupTick: number;
    activeStation: string | null;
    dialog: DialogId | null;
    travel: SectionId | null;
    /** Bumped whenever the bot enters a section, to replay the banner. */
    bannerTick: number;
    triviaAnswers: Record<string, number>;
    sound: boolean;
    quality: Quality;
    reducedMotion: boolean;
    hasMoved: boolean;
    announcement: string;
    /** A short on-screen notice; `id` changes each time so it can replay. */
    toast: { id: number; text: string } | null;

    setLevel: (level: Level) => void;
    start: () => void;
    /** `walked` is false when fast travel brought the bot here: skipped sections stay unticked. */
    enterSection: (section: SectionId, walked?: boolean) => void;
    collect: (id: string) => boolean;
    setActiveStation: (id: string | null) => void;
    openDialog: (id: DialogId) => void;
    closeDialog: () => void;
    travelTo: (section: SectionId) => void;
    arrive: () => void;
    win: () => void;
    answerTrivia: (questionId: string, choice: number, correct: boolean, reward: number) => void;
    setSound: (on: boolean) => void;
    setQuality: (quality: Quality) => void;
    setReducedMotion: (reduced: boolean) => void;
    markMoved: () => void;
    announce: (message: string) => void;
    /** Shows a toast and reads it out. */
    notify: (message: string) => void;
}

const initial = {
    level: null,
    phase: "boot" as Phase,
    section: "about" as SectionId,
    visited: ["about"] as SectionId[],
    completed: [] as SectionId[],
    bolts: 0,
    collected: {},
    pickupTick: 0,
    activeStation: null,
    dialog: null,
    travel: null,
    bannerTick: 0,
    triviaAnswers: {},
    sound: false,
    quality: "high" as Quality,
    reducedMotion: false,
    hasMoved: false,
    announcement: "",
    toast: null,
};

const addUnique = (list: SectionId[], id: SectionId) => (list.includes(id) ? list : [...list, id]);

export const useGame = create<GameState>()((set, get) => ({
    ...initial,

    setLevel: (level) => set((state) => {
        // Content can be republished mid-visit; keep pickups that still exist.
        const ids = new Set(level.bolts.map((bolt) => bolt.id));
        const collected = Object.fromEntries(Object.keys(state.collected).filter((id) => ids.has(id)).map((id) => [id, true as const]));
        return { level, collected };
    }),

    start: () => set({ phase: "playing", bannerTick: get().bannerTick + 1 }),

    enterSection: (section, walked = true) => set((state) => {
        if (state.section === section) return state;
        // Walking on past a section counts as clearing it.
        let completed = state.completed;
        if (walked) {
            const passed = SECTION_IDS.slice(SECTION_IDS.indexOf(state.section), SECTION_IDS.indexOf(section));
            for (const id of passed) completed = addUnique(completed, id);
        }
        return {
            section,
            visited: addUnique(state.visited, section),
            completed,
            bannerTick: state.bannerTick + 1,
        };
    }),

    collect: (id) => {
        if (get().collected[id]) return false;
        set((state) => ({
            collected: { ...state.collected, [id]: true },
            bolts: state.bolts + 1,
            pickupTick: state.pickupTick + 1,
        }));
        return true;
    },

    setActiveStation: (id) => {
        if (get().activeStation !== id) set({ activeStation: id });
    },

    openDialog: (id) => set((state) => {
        const station = stationById(state.level, id);
        return {
            dialog: id,
            phase: state.phase === "victory" ? "victory" : "inspecting",
            travel: null,
            completed: station ? addUnique(state.completed, station.section) : state.completed,
        };
    }),

    closeDialog: () => set((state) => ({
        dialog: null,
        phase: state.phase === "boot" ? "boot" : "playing",
    })),

    travelTo: (section) => set((state) => (state.phase === "boot" ? state : { travel: section, dialog: null, phase: "playing" })),

    arrive: () => set({ travel: null }),

    win: () => set((state) => ({
        phase: "victory",
        dialog: "portal",
        travel: null,
        completed: addUnique(state.completed, "contact"),
        visited: addUnique(state.visited, "contact"),
    })),

    answerTrivia: (questionId, choice, correct, reward) => set((state) => {
        if (questionId in state.triviaAnswers) return state;
        return {
            triviaAnswers: { ...state.triviaAnswers, [questionId]: choice },
            bolts: state.bolts + (correct ? reward : 0),
            pickupTick: correct ? state.pickupTick + 1 : state.pickupTick,
        };
    }),

    setSound: (sound) => set({ sound }),
    setQuality: (quality) => set({ quality }),
    setReducedMotion: (reducedMotion) => set({ reducedMotion }),
    markMoved: () => {
        if (!get().hasMoved) set({ hasMoved: true });
    },
    announce: (announcement) => set({ announcement }),
    notify: (text) => set((state) => ({ announcement: text, toast: { id: (state.toast?.id ?? 0) + 1, text } })),
}));

/** Restores the initial state; used by tests and "play again". */
export function resetGame(keep: Partial<Pick<GameState, "level" | "sound" | "quality" | "reducedMotion">> = {}) {
    const state = useGame.getState();
    useGame.setState({
        ...initial,
        level: keep.level ?? state.level,
        sound: keep.sound ?? state.sound,
        quality: keep.quality ?? state.quality,
        reducedMotion: keep.reducedMotion ?? state.reducedMotion,
    });
}

export function masteryFor(level: Level | null, collected: Record<string, true>, groupId: string): { got: number; total: number } {
    if (!level) return { got: 0, total: 0 };
    let got = 0;
    let total = 0;
    for (const bolt of level.bolts) {
        if (bolt.group !== groupId) continue;
        total += 1;
        if (collected[bolt.id]) got += 1;
    }
    return { got, total };
}
