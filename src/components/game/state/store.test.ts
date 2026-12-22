import { beforeEach, describe, expect, it } from "vitest";
import { fallbackContent, visibleContent } from "@/content/portfolio";
import { buildLevel } from "@/components/game/level/level";
import { masteryFor, resetGame, useGame } from "./store";

const level = buildLevel(visibleContent(fallbackContent));

describe("game store", () => {
    beforeEach(() => {
        resetGame({ level });
        useGame.getState().setLevel(level);
    });

    it("starts on the title screen and moves to play", () => {
        expect(useGame.getState().phase).toBe("boot");
        useGame.getState().start();
        expect(useGame.getState().phase).toBe("playing");
    });

    it("counts each bolt once", () => {
        const id = level.bolts[0].id;
        expect(useGame.getState().collect(id)).toBe(true);
        expect(useGame.getState().collect(id)).toBe(false);
        expect(useGame.getState().bolts).toBe(1);
    });

    it("marks sections the bot walks past as cleared", () => {
        useGame.getState().start();
        useGame.getState().enterSection("tech");
        const { visited, completed, section } = useGame.getState();
        expect(section).toBe("tech");
        expect(visited).toContain("tech");
        expect(completed).toEqual(["about", "experience"]);
    });

    it("clears a section when one of its displays is inspected", () => {
        useGame.getState().start();
        useGame.getState().openDialog("about");
        expect(useGame.getState().phase).toBe("inspecting");
        expect(useGame.getState().completed).toContain("about");
        useGame.getState().closeDialog();
        expect(useGame.getState().phase).toBe("playing");
    });

    it("pays a trivia reward once per question", () => {
        const { answerTrivia } = useGame.getState();
        answerTrivia("q1", 0, true, 5);
        answerTrivia("q1", 1, false, 5);
        expect(useGame.getState().bolts).toBe(5);
        expect(useGame.getState().triviaAnswers).toEqual({ q1: 0 });
    });

    it("does not clear sections that fast travel skipped", () => {
        useGame.getState().start();
        useGame.getState().enterSection("projects", false);
        expect(useGame.getState().section).toBe("projects");
        expect(useGame.getState().completed).toEqual([]);
        // Walking on from there clears only what was walked.
        useGame.getState().enterSection("contact");
        expect(useGame.getState().completed).toEqual(["projects"]);
    });

    it("wins at the portal with every walked section cleared", () => {
        useGame.getState().start();
        useGame.getState().enterSection("contact");
        useGame.getState().win();
        const state = useGame.getState();
        expect(state.phase).toBe("victory");
        expect(state.dialog).toBe("portal");
        expect(state.completed).toEqual(["about", "experience", "tech", "projects", "contact"]);
    });

    it("keeps pickups that survive a content republish", () => {
        const kept = level.bolts[0].id;
        useGame.getState().collect(kept);
        useGame.getState().collect("gone");
        useGame.getState().setLevel(level);
        expect(Object.keys(useGame.getState().collected)).toEqual([kept]);
    });

    it("reports per-rack mastery", () => {
        const groupBolts = level.bolts.filter((b) => b.group);
        const group = groupBolts[0].group as string;
        useGame.getState().collect(groupBolts[0].id);
        expect(masteryFor(level, useGame.getState().collected, group)).toEqual({ got: 1, total: 3 });
    });
});
