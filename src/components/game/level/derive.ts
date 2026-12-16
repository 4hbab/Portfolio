import type { PortfolioContent } from "@/content/portfolio";

/**
 * Figures the displays show, all computed from published content so the
 * corridor can never claim more than the studio says.
 */

type Experience = PortfolioContent["experience"][number];
type Project = PortfolioContent["projects"][number];
type SkillGroup = PortfolioContent["skillGroups"][number];

/** The earliest four-digit year in any experience period. */
export function careerStartYear(experience: Experience[]): number | null {
    let earliest: number | null = null;
    for (const item of experience) {
        for (const match of item.period.matchAll(/\b(19|20)\d{2}\b/g)) {
            const year = Number(match[0]);
            if (earliest === null || year < earliest) earliest = year;
        }
    }
    return earliest;
}

export interface Metric {
    value: string;
    label: string;
}

export function keyMetrics(content: PortfolioContent): Metric[] {
    const metrics: Metric[] = [];
    const since = careerStartYear(content.experience);
    if (since !== null) metrics.push({ value: String(since), label: "Shipping code since" });
    metrics.push({ value: String(content.experience.length), label: content.experience.length === 1 ? "Role" : "Roles" });
    metrics.push({ value: String(content.projects.length), label: "Featured builds" });
    const skills = new Set(content.skillGroups.flatMap((group) => group.skills)).size;
    metrics.push({ value: String(skills), label: "Technologies" });
    if (content.achievements.length) {
        metrics.push({ value: String(content.achievements.length), label: content.achievements.length === 1 ? "Award" : "Awards & wins" });
    }
    return metrics;
}

export interface LanguageShare {
    language: string;
    count: number;
}

export function languageBreakdown(projects: Project[]): LanguageShare[] {
    const counts = new Map<string, number>();
    for (const project of projects) {
        const language = project.language ?? project.tags[0];
        if (!language) continue;
        counts.set(language, (counts.get(language) ?? 0) + 1);
    }
    return [...counts.entries()]
        .map(([language, count]) => ({ language, count }))
        .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));
}

export function totalStars(projects: Project[]): number {
    return projects.reduce((sum, project) => sum + project.stars, 0);
}

export function topTags(projects: Project[], limit = 8): string[] {
    const counts = new Map<string, number>();
    for (const tag of projects.flatMap((project) => project.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limit)
        .map(([tag]) => tag);
}

/** "React.js", "react" and "React" are one skill. */
export function normalizeSkill(skill: string): string {
    return skill.toLowerCase().replace(/\.js$/, "").replace(/[^a-z0-9+#]/g, "");
}

/** Companies whose experience tags use any skill in the group, most recent first. */
export function skillUsage(group: SkillGroup, experience: Experience[]): string[] {
    const skills = new Set(group.skills.map(normalizeSkill));
    const companies: string[] = [];
    for (const item of experience) {
        if (item.tags.some((tag) => skills.has(normalizeSkill(tag))) && !companies.includes(item.company)) {
            companies.push(item.company);
        }
    }
    return companies;
}

/** "B.Sc. in Computer Science and Engineering" → "B.Sc CSE"-style short form for signage. */
export function shortEducation(content: PortfolioContent): string | null {
    const education = content.education[0];
    if (!education) return null;
    const institution = education.institution.match(/\(([^)]+)\)/)?.[1] ?? education.institution;
    const degree = /computer science/i.test(education.degree)
        ? `${education.degree.match(/^[A-Za-z.]+/)?.[0]?.replace(/\.$/, "") ?? "B.Sc"} CSE`
        : education.degree;
    return `${degree} @ ${institution}`;
}
