import { describe, expect, it } from "vitest";
import { fallbackContent, visibleContent } from "@/content/portfolio";
import { careerStartYear, keyMetrics, languageBreakdown, normalizeSkill, currentExperience, currentRole, skillUsage, topTags } from "./derive";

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

    it("names the current role for signage", () => {
        expect(currentRole(content)).toBe("Software Engineer @ InnoTix AG");
        expect(currentRole({ ...content, experience: [] })).toBeNull();
        const ended = content.experience.map((item) => ({ ...item, period: item.period.replace(/present/i, "Nov 2026") }));
        expect(currentRole({ ...content, experience: ended })).toBeNull();
    });

    it("treats a period with no end as current, however it is worded", () => {
        for (const period of ["Mar 2025 — Present", "2025 – now", "Jan 2026 – Ongoing", "2025 –"]) {
            const experience = content.experience.map((item, i) => ({ ...item, period: i === 0 ? period : "2020 — 2021" }));
            expect(currentExperience({ ...content, experience })?.id).toBe(content.experience[0].id);
        }
    });

    it("limits tags", () => {
        expect(topTags(content.projects, 3)).toHaveLength(3);
    });
});
