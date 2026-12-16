/**
 * Flavour text for the 3D tour that the content schema has no field for. Facts
 * about work, projects and skills always come from the published content
 * (`usePortfolio().content`), so the studio stays the single place to edit
 * them; only the game's own voice lives here.
 */
export const gameCopy = {
    /** The player character. An original design, not a licensed mascot. */
    botName: "BYTE",
    handle: "@4hbab",
    headline: "Backend & Systems Engineer",
    identityTags: ["Scalable APIs", "Database Design", "Systems Architecture", "Clean Architecture", "Coffee Lover"],
    specializations: [
        { name: "RESTful APIs", detail: "Resource-oriented HTTP services with clear contracts, validation and versioning." },
        { name: "Database Optimization", detail: "Schema design, indexing and query tuning across relational and document stores." },
        { name: "Microservices", detail: "Small, containerised services with well-defined boundaries and CI/CD behind them." },
        { name: "Systems Design", detail: "Thinking in failure modes, throughput and data flow before writing the first line." },
    ],
} as const;
