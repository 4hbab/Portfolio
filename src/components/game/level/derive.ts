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

/** A period with no end: "Mar 2025 — Present", "2025 – now", "Jan 2026 – ongoing", "2025 –". */
const OPEN_PERIOD = /\b(present|current|now|ongoing|today)\b|[-–—]\s*$/i;

/**
 * The role still held: the first experience whose period has no end, in the
 * studio's order (so with two open roles, the one listed first wins). Null
 * once every period has ended. The signage and the quiz both use this, so
 * they can never disagree about where the owner works now.
 */
export function currentExperience(content: PortfolioContent): Experience | null {
    return content.experience.find((item) => OPEN_PERIOD.test(item.period)) ?? null;
}

/** "Software Engineer @ WellDev", for signage. The title is shown as published. */
export function currentRole(content: PortfolioContent): string | null {
    const current = currentExperience(content);
    return current ? `${current.role} @ ${current.company}` : null;
}
