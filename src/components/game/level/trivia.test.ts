import { describe, expect, it } from "vitest";
import { fallbackContent, visibleContent } from "@/content/portfolio";
import { buildTrivia } from "./trivia";

const content = visibleContent(fallbackContent);

describe("buildTrivia", () => {
    const questions = buildTrivia(content);

    it("asks several questions, each with four distinct options and one right answer", () => {
        expect(questions.length).toBeGreaterThanOrEqual(3);
        for (const question of questions) {
            expect(question.options).toHaveLength(4);
            expect(new Set(question.options).size).toBe(4);
            expect(question.answer).toBeGreaterThanOrEqual(0);
            expect(question.answer).toBeLessThan(4);
        }
    });

    it("takes its answers from published content", () => {
        const company = questions.find((q) => q.id === "q-company");
        expect(company?.options[company.answer]).toBe(content.experience[0].company);
        const language = questions.find((q) => q.id === "q-language");
        const project = content.projects.find((p) => p.language);
        expect(language?.options[language.answer]).toBe(project?.language);
    });

    it("is deterministic, so server and client render the same quiz", () => {
        expect(buildTrivia(content)).toEqual(questions);
    });

    it("asks where the owner works only while a role is still open", () => {
        const ended = content.experience.map((item) => ({ ...item, period: "2020 — 2021" }));
        expect(buildTrivia({ ...content, experience: ended }).some((q) => q.id === "q-company")).toBe(false);
    });

    it("degrades to fewer questions when content is sparse", () => {
        const sparse = buildTrivia({ ...content, experience: [], projects: [], skillGroups: [] });
        expect(sparse).toEqual([]);
    });
});
