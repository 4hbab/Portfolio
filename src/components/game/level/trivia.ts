import type { PortfolioContent } from "@/content/portfolio";
import { currentExperience } from "@/components/game/level/derive";

/**
 * The arcade cabinet's quiz. Questions are generated from published content so
 * the answers stay true when the studio changes; the wrong options are drawn
 * from the same content where possible and from neutral fillers otherwise.
 */

export interface TriviaQuestion {
    id: string;
    prompt: string;
    options: string[];
    answer: number;
    explain: string;
}

export const TRIVIA_REWARD = 5;

const FILLER_COMPANIES = ["Orbital Labs", "Nebula Systems", "Quantum Forge"];
const FILLER_LANGUAGES = ["Rust", "Kotlin", "Elixir", "Haskell"];
const FILLER_SKILLS = ["COBOL", "Fortran", "Perl", "Pascal"];

export function buildTrivia(content: PortfolioContent): TriviaQuestion[] {
    const questions: TriviaQuestion[] = [];
    const name = content.profile.name.split(" ")[0] || content.profile.name;

    const current = currentExperience(content);
    if (current) {
        const companies = unique(content.experience.map((item) => item.company)).filter((company) => company !== current.company);
        questions.push(question(
            "q-company",
            `Where does ${name} currently work as a ${current.role}?`,
            current.company,
            pad(companies, FILLER_COMPANIES, 3),
            `${current.role} at ${current.company}, ${current.period}.`,
        ));
    }

    const project = content.projects.find((item) => item.language);
    if (project?.language) {
        const languages = unique([
            ...content.projects.map((item) => item.language).filter((value): value is string => Boolean(value)),
            ...content.skillGroups.flatMap((group) => group.skills),
        ]).filter((language) => language !== project.language);
        questions.push(question(
            "q-language",
            `Which language is ${project.title} mainly written in?`,
            project.language,
            pad(languages, FILLER_LANGUAGES, 3),
            `${project.title}: ${project.tags.slice(0, 3).join(", ")}.`,
        ));
    }

    const dataGroup = content.skillGroups.find((group) => /data|database/i.test(group.name)) ?? content.skillGroups[1];
    if (dataGroup?.skills.length) {
        const answer = dataGroup.skills[0];
        const others = unique(content.skillGroups.filter((group) => group.id !== dataGroup.id).flatMap((group) => group.skills))
            .filter((skill) => !dataGroup.skills.includes(skill));
        questions.push(question(
            "q-rack",
            `Which of these lives in the “${dataGroup.name}” rack?`,
            answer,
            pad(others, FILLER_SKILLS, 3),
            `${dataGroup.name}: ${dataGroup.skills.join(", ")}.`,
        ));
    }

    const unknown = FILLER_SKILLS.find((skill) => !content.skillGroups.some((group) => group.skills.includes(skill)));
    const known = content.skillGroups.flatMap((group) => group.skills);
    if (unknown && known.length >= 3) {
        questions.push(question(
            "q-odd",
            `Odd one out: which of these is NOT in ${name}’s stack?`,
            unknown,
            pickSpread(unique(known), 3),
            `${unknown} isn’t on any rack in this corridor.`,
        ));
    }

    return questions;
}

function question(id: string, prompt: string, answer: string, wrong: string[], explain: string): TriviaQuestion {
    const options = shuffle([answer, ...wrong.slice(0, 3)], hash(id + answer));
    return { id, prompt, options, answer: options.indexOf(answer), explain };
}

function unique(values: string[]): string[] {
    return [...new Set(values)];
}

/** Takes from `primary` first, then tops up from `filler`. */
function pad(primary: string[], filler: string[], count: number): string[] {
    const out = pickSpread(primary, count);
    for (const value of filler) {
        if (out.length >= count) break;
        if (!out.includes(value)) out.push(value);
    }
    return out;
}

/** Evenly spread picks, so the options are not all from one end of a list. */
function pickSpread(values: string[], count: number): string[] {
    if (values.length <= count) return [...values];
    const step = values.length / count;
    return Array.from({ length: count }, (_, i) => values[Math.floor(i * step)]);
}

/** Deterministic, so server and client agree and tests are stable. */
function shuffle<T>(values: T[], seed: number): T[] {
    const out = [...values];
    let state = seed || 1;
    for (let i = out.length - 1; i > 0; i--) {
        state = (state * 1664525 + 1013904223) >>> 0;
        const j = state % (i + 1);
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function hash(value: string): number {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) {
        h ^= value.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}
