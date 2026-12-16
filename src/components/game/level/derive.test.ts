import { describe, expect, it } from "vitest";
import { fallbackContent, visibleContent } from "@/content/portfolio";
import { careerStartYear, keyMetrics, languageBreakdown, normalizeSkill, shortEducation, skillUsage, topTags } from "./derive";

const content = visibleContent(fallbackContent);

describe("derived display figures", () => {
    it("finds the earliest year across experience periods", () => {
        expect(careerStartYear(content.experience)).toBe(2022);
        expect(careerStartYear([])).toBeNull();
    });

    it("only reports metrics that the content supports", () => {
        const metrics = keyMetrics(content);
        expect(metrics.find((m) => m.label === "Featured builds")?.value).toBe(String(content.projects.length));
        expect(metrics.find((m) => m.label === "Shipping code since")?.value).toBe("2022");
        expect(keyMetrics({ ...content, achievements: [] }).some((m) => /award/i.test(m.label))).toBe(false);
    });

    it("counts project languages, most common first", () => {
        const breakdown = languageBreakdown(content.projects);
        expect(breakdown.reduce((sum, l) => sum + l.count, 0)).toBe(content.projects.length);
        for (let i = 1; i < breakdown.length; i++) expect(breakdown[i - 1].count).toBeGreaterThanOrEqual(breakdown[i].count);
    });

    it("treats React and React.js as the same skill", () => {
        expect(normalizeSkill("React.js")).toBe(normalizeSkill("React"));
        const frontend = content.skillGroups.find((g) => g.id === "skills-frontend");
        expect(frontend && skillUsage(frontend, content.experience)).toContain("Zolo Inc");
    });

    it("shortens the degree for signage", () => {
        expect(shortEducation(content)).toBe("B.Sc CSE @ IUT");
        expect(shortEducation({ ...content, education: [] })).toBeNull();
    });

    it("limits tags", () => {
        expect(topTags(content.projects, 3)).toHaveLength(3);
    });
});
