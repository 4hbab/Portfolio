import type { PortfolioContent } from "@/content/portfolio";

/**
 * The corridor's layout, derived from the published content. Pure data: the
 * 3D world draws it, the player logic walks it, and the HUD reads its section
 * spans. The bot walks toward -Z, so every section's `start` is greater than
 * its `end`.
 */

export const SECTION_IDS = ["about", "experience", "tech", "projects", "contact"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const SECTION_LABELS: Record<SectionId, string> = {
    about: "About Me",
    experience: "Experience",
    tech: "Tech Stack",
    projects: "Projects",
    contact: "Contact",
};

/** Cross-section of the corridor, in world units (1 unit ≈ 1 metre). */
export const CORRIDOR = {
    /** Inner face of the vertical wall. */
    wallX: 4.2,
    /** Half-width of the flat floor before the lower bevel. */
    floorHalf: 3.2,
    height: 5.2,
    lowerBevelY: 1.0,
    upperBevelY: 4.1,
    /** How far the bot may stray from the centre line. */
    walkHalf: 2.5,
    /** Centre height of wall displays. */
    panelY: 2.55,
    /** Displays hang in front of the ribs, which would otherwise cut through them. */
    panelX: 3.82,
    ribSpacing: 4,
    ribDepth: 0.34,
} as const;

export type StationKind =
    | "welcome"
    | "about"
    | "timeline"
    | "metrics"
    | "rack"
    | "skilltree"
    | "trivia"
    | "project"
    | "stats"
    | "portal";

export interface Station {
    id: string;
    kind: StationKind;
    section: SectionId;
    /** -1 left wall, 1 right wall, 0 centre of the corridor. */
    side: -1 | 0 | 1;
    z: number;
    /** Verb phrase for the HUD prompt, e.g. "Inspect bio". */
    prompt: string;
    /** Dialog title. */
    title: string;
    /** Id of the content item this station shows, where there is one. */
    refId?: string;
    /** Ordinal among stations of the same kind. */
    index: number;
    /** How close the bot must be for the prompt to appear. */
    radius: number;
    /** Camera stand-off from the wall when inspecting. */
    focusDistance: number;
    /** Height the inspect camera aims at. */
    focusY: number;
}

export interface SectionSpan {
    id: SectionId;
    number: number;
    label: string;
    start: number;
    end: number;
    /** Where fast travel sets the bot down. */
    checkpoint: number;
}

export interface BoltSpot {
    id: string;
    x: number;
    y: number;
    z: number;
    /** Skill group the bolt counts toward on the mastery meter. */
    group?: string;
}

export interface JumpPad {
    id: string;
    x: number;
    z: number;
}

/** A floor prop the bot cannot walk through, as a circle on the floor. */
export interface Obstacle {
    x: number;
    z: number;
    r: number;
}

/**
 * Where each station's floor prop stands: distance from the centre line and
 * offset along Z from the station. Shared by the renderers and the collision
 * circles so the two cannot drift apart.
 */
export const PROPS = {
    kiosk: { x: 2.6, dz: 1.7, r: 0.45 },
    projector: { x: 2.7, dz: -3.05, r: 0.5 },
    trophy: { x: 2.7, dz: -3.95, r: 0.45 },
    trophyCase: { x: 2.8, dz: 0, r: 0.42 },
    rack: { x: 2.88, dz: 0, r: 0.5 },
    cabinet: { x: 2.62, dz: 0, r: 0.68 },
    booth: { x: 2.55, dz: 0, r: 0.75 },
} as const;

export interface Level {
    sections: SectionSpan[];
    stations: Station[];
    bolts: BoltSpot[];
    pads: JumpPad[];
    obstacles: Obstacle[];
    spawnZ: number;
    /** The sealed dock door behind the spawn point. */
    backZ: number;
    portalZ: number;
    /** The far wall the portal is set into. */
    endZ: number;
}

/** In-world limits; anything past these is still listed in the dialogs. */
export const MAX_RACKS = 8;
export const MAX_BOOTHS = 6;

const RACK_SPACING = 3.6;
const BOOTH_SPACING = 6.5;
const BOLT_Y = 0.55;

const STATION_DEFAULTS: Record<StationKind, Pick<Station, "radius" | "focusDistance" | "focusY">> = {
    welcome: { radius: 2.3, focusDistance: 3.3, focusY: 2.1 },
    about: { radius: 2.5, focusDistance: 4.1, focusY: 2.4 },
    timeline: { radius: 2.8, focusDistance: 4.9, focusY: 2.45 },
    metrics: { radius: 2.5, focusDistance: 4.2, focusY: 2.45 },
    rack: { radius: 2.0, focusDistance: 3.5, focusY: 2.1 },
    skilltree: { radius: 2.4, focusDistance: 4.2, focusY: 2.5 },
    trivia: { radius: 2.2, focusDistance: 3.1, focusY: 1.7 },
    project: { radius: 2.5, focusDistance: 4.0, focusY: 2.2 },
    stats: { radius: 2.5, focusDistance: 4.3, focusY: 2.45 },
    portal: { radius: 2.8, focusDistance: 6, focusY: 1.8 },
};

export function buildLevel(content: PortfolioContent): Level {
    const sections: SectionSpan[] = [];
    const stations: Station[] = [];
    const bolts: BoltSpot[] = [];
    const pads: JumpPad[] = [];
    const obstacles: Obstacle[] = [];
    const kindCount = new Map<StationKind, number>();

    const station = (s: Omit<Station, "index" | "radius" | "focusDistance" | "focusY">) => {
        const index = kindCount.get(s.kind) ?? 0;
        kindCount.set(s.kind, index + 1);
        stations.push({ ...STATION_DEFAULTS[s.kind], ...s, index });
        const side = s.side;
        const prop = (key: keyof typeof PROPS, dz: number = PROPS[key].dz) => obstacles.push({ x: side * PROPS[key].x, z: s.z + dz, r: PROPS[key].r });
        if (s.kind === "welcome") prop("kiosk");
        if (s.kind === "about") prop("projector");
        if (s.kind === "timeline") prop("trophy");
        if (s.kind === "metrics") {
            prop("trophyCase", -0.55);
            prop("trophyCase", 0.55);
        }
        if (s.kind === "rack") prop("rack");
        if (s.kind === "trivia") prop("cabinet");
        if (s.kind === "project") prop("booth");
    };

    /** Evenly spaced bolts from one floor point to another. */
    const line = (prefix: string, from: [number, number], to: [number, number], count: number, y = BOLT_Y) => {
        for (let i = 0; i < count; i++) {
            const t = count === 1 ? 0 : i / (count - 1);
            bolts.push({ id: `${prefix}${i}`, x: lerp(from[0], to[0], t), y, z: lerp(from[1], to[1], t) });
        }
    };

    /** A hop of bolts: the middle ones need a jump. */
    const arc = (prefix: string, x: number, zFrom: number, zTo: number, count: number, peak = 1.95, base = BOLT_Y) => {
        for (let i = 0; i < count; i++) {
            const t = count === 1 ? 0.5 : i / (count - 1);
            bolts.push({ id: `${prefix}${i}`, x, y: base + Math.sin(t * Math.PI) * (peak - base), z: lerp(zFrom, zTo, t) });
        }
    };

    const spawnZ = 2;
    const backZ = 7.5;

    // 1 · About me ───────────────────────────────────────────────────────────
    station({ id: "welcome", kind: "welcome", section: "about", side: 1, z: -3, prompt: "Read mission briefing", title: "Mission Briefing" });
    station({ id: "about", kind: "about", section: "about", side: -1, z: -9.5, prompt: "Inspect bio", title: "About Me" });
    line("about:a", [0, -0.6], [0, -2.6], 3);
    line("about:b", [-1.1, -5.5], [-1.1, -7.5], 3);
    arc("about:c", 0, -12, -15.5, 5);
    const aboutEnd = -17.5;
    sections.push({ id: "about", number: 1, label: SECTION_LABELS.about, start: backZ, end: aboutEnd, checkpoint: spawnZ });

    // 2 · Experience ─────────────────────────────────────────────────────────
    const expStart = aboutEnd;
    station({ id: "timeline", kind: "timeline", section: "experience", side: -1, z: expStart - 7, prompt: "Inspect career timeline", title: "Experience" });
    station({ id: "metrics", kind: "metrics", section: "experience", side: 1, z: expStart - 14.5, prompt: "Inspect key metrics", title: "Key Metrics" });
    line("exp:a", [1, expStart - 2], [1, expStart - 4.4], 3);
    arc("exp:b", 0.6, expStart - 9.5, expStart - 12.8, 5);
    line("exp:c", [-0.9, expStart - 16.5], [0, expStart - 19], 3);
    const expEnd = expStart - 21;
    sections.push({ id: "experience", number: 2, label: SECTION_LABELS.experience, start: expStart, end: expEnd, checkpoint: expStart - 2 });

    // 3 · Tech stack ─────────────────────────────────────────────────────────
    const techStart = expEnd;
    const groups = content.skillGroups.slice(0, MAX_RACKS);
    const firstRackZ = techStart - 5;
    groups.forEach((group, i) => {
        const z = firstRackZ - i * RACK_SPACING;
        station({ id: `rack:${group.id}`, kind: "rack", section: "tech", side: -1, z, prompt: `Inspect ${group.name}`, title: group.name, refId: group.id });
        for (let k = 0; k < 3; k++) {
            bolts.push({ id: `rack:${group.id}:${k}`, x: -1.35, y: BOLT_Y, z: z + 0.75 - k * 0.75, group: group.id });
        }
    });
    const lastRackZ = groups.length ? firstRackZ - (groups.length - 1) * RACK_SPACING : firstRackZ;
    const treeZ = firstRackZ - RACK_SPACING / 2;
    const triviaZ = Math.min(treeZ - 7.5, lastRackZ + RACK_SPACING / 2);
    station({ id: "skilltree", kind: "skilltree", section: "tech", side: 1, z: treeZ, prompt: "Inspect skill tree", title: "Skill Tree" });
    station({ id: "trivia", kind: "trivia", section: "tech", side: 1, z: triviaZ, prompt: "Play tech trivia", title: "Tech Trivia" });
    arc("tech:a", 1.1, treeZ - 2.2, treeZ - 5.4, 5);
    const techEnd = Math.min(lastRackZ, triviaZ) - 5.5;
    sections.push({ id: "tech", number: 3, label: SECTION_LABELS.tech, start: techStart, end: techEnd, checkpoint: techStart - 2 });

    // 4 · Projects ───────────────────────────────────────────────────────────
    const projStart = techEnd;
    const projects = content.projects.slice(0, MAX_BOOTHS);
    const firstBoothZ = projStart - 6;
    projects.forEach((project, i) => {
        station({
            id: `project:${project.id}`,
            kind: "project",
            section: "projects",
            side: -1,
            z: firstBoothZ - i * BOOTH_SPACING,
            prompt: project.liveUrl ? `Play ${project.title}` : `Launch ${project.title}`,
            title: project.title,
            refId: project.id,
        });
    });
    const lastBoothZ = projects.length ? firstBoothZ - (projects.length - 1) * BOOTH_SPACING : firstBoothZ;
    const statsZ = projects.length > 1 ? (firstBoothZ + lastBoothZ) / 2 - 1.2 : firstBoothZ - 3.5;
    station({ id: "stats", kind: "stats", section: "projects", side: 1, z: statsZ, prompt: "Inspect project stats", title: "Project Stats" });
    line("proj:a", [0, projStart - 1.5], [0, projStart - 3.5], 3);
    // A launch pad with a high run of bolts that only a pad jump reaches.
    const padZ = firstBoothZ - 3.2;
    pads.push({ id: "pad-1", x: 1.3, z: padZ });
    arc("proj:pad", 1.3, padZ - 1.4, padZ - 5.4, 5, 3.9, 2.6);
    const projEnd = Math.min(lastBoothZ, statsZ) - 6.5;
    sections.push({ id: "projects", number: 4, label: SECTION_LABELS.projects, start: projStart, end: projEnd, checkpoint: projStart - 2 });

    // 5 · Contact ────────────────────────────────────────────────────────────
    const contactStart = projEnd;
    const portalZ = contactStart - 10;
    station({ id: "portal", kind: "portal", section: "contact", side: 0, z: portalZ + 2.6, prompt: "Enter the portal", title: "Contact" });
    line("contact:l", [-1.6, contactStart - 1.5], [-0.4, portalZ + 4.6], 4);
    line("contact:r", [1.6, contactStart - 1.5], [0.4, portalZ + 4.6], 4);
    const endZ = portalZ - 1.4;
    sections.push({ id: "contact", number: 5, label: SECTION_LABELS.contact, start: contactStart, end: endZ, checkpoint: contactStart - 2 });

    return { sections, stations, bolts, pads, obstacles, spawnZ, backZ, portalZ, endZ };
}

export function sectionAt(level: Level, z: number): SectionId {
    for (const section of level.sections) {
        if (z <= section.start && z > section.end) return section.id;
    }
    return z > level.sections[0].start ? "about" : "contact";
}

export function stationById(level: Level | null, id: string | null): Station | undefined {
    if (!level || !id) return undefined;
    return level.stations.find((s) => s.id === id);
}

/** The floor point in front of a station that proximity is measured from. */
export function stationAnchor(station: Station): { x: number; z: number } {
    return { x: station.side * 1.7, z: station.z };
}

/** The nearest station within its radius of a floor point, or null. */
export function nearestStation(level: Level, x: number, z: number): Station | null {
    let best: Station | null = null;
    let bestDistance = Infinity;
    for (const station of level.stations) {
        const anchor = stationAnchor(station);
        const distance = Math.hypot(anchor.x - x, anchor.z - z);
        if (distance < station.radius && distance < bestDistance) {
            best = station;
            bestDistance = distance;
        }
    }
    return best;
}

/** Half the stretch of wall each kind of station covers, along Z. */
const WALL_HALF: Record<StationKind, number> = {
    welcome: 1.6,
    about: 2.6,
    timeline: 4.2,
    metrics: 2.4,
    rack: 1.6,
    skilltree: 2.5,
    trivia: 1.0,
    project: 1.8,
    stats: 2.6,
    portal: 0,
};

/** Where the structural ribs stand, leaving out those a bulkhead replaces. */
export function ribPositions(level: Level): number[] {
    const list: number[] = [];
    for (let z = level.backZ - 1.5; z > level.endZ + 1; z -= CORRIDOR.ribSpacing) {
        if (!level.sections.slice(1).some((section) => Math.abs(section.start - z) < 1.2)) list.push(z);
    }
    return list;
}

/** Width of a viewport in the hull; it fits between two ribs. */
export const WINDOW = { width: 2.7, height: 1.7 } as const;

/** Bays with nothing on the wall, where a viewport can look out. */
export function windowSpots(level: Level): { side: -1 | 1; z: number }[] {
    const spots: { side: -1 | 1; z: number }[] = [];
    const half = WINDOW.width / 2 + 0.2;
    const first = level.backZ - 1.5 - CORRIDOR.ribSpacing;
    for (let rib = first; rib > level.portalZ + 1; rib -= CORRIDOR.ribSpacing) {
        const z = rib + (CORRIDOR.ribSpacing + CORRIDOR.ribDepth) / 2;
        if (level.sections.slice(1).some((section) => Math.abs(section.start - z) < half + 0.6)) continue;
        for (const side of [-1, 1] as const) {
            const covered = level.stations.some((s) => s.side === side && Math.abs(s.z - z) < WALL_HALF[s.kind] + half);
            if (!covered) spots.push({ side, z });
        }
    }
    return spots;
}

/**
 * Keeps each light on its anchor while that anchor is still among the
 * `nearest`, and hands freed lights to the newcomers. Assigning by rank
 * instead would swap lights between stations every time the order changed.
 * Mutates and returns `slots`; -1 is unassigned.
 */
export function assignLights(slots: number[], nearest: number[]): number[] {
    const waiting = nearest.filter((anchor) => !slots.includes(anchor));
    for (let i = 0; i < slots.length; i++) {
        if (!nearest.includes(slots[i])) slots[i] = waiting.shift() ?? -1;
    }
    return slots;
}

export type Vec3Tuple = [number, number, number];

export type DialogLayout = "side" | "sheet";

/** The tallest a bottom sheet gets, as a share of the screen (globals.css, `.dialog`). */
export const SHEET_MAX = 0.66;

/** A card at the side on wide or sideways screens, a bottom sheet on upright phones. Matches globals.css. */
export function dialogLayout(width: number, height: number): DialogLayout {
    return width >= 900 || (width >= height && height <= 560) ? "side" : "sheet";
}

/**
 * Where the inspect camera stands and what it looks at. On wide screens the
 * dialog sits on the side away from the display, so the camera aims past the
 * display to push it to the other half of the frame; on narrow screens the
 * dialog is a bottom sheet, so it aims low to lift the display into the space
 * above it: `cover` is the share of the screen the sheet takes.
 */
export function focusPose(station: Station, layout: DialogLayout, cover = SHEET_MAX): { position: Vec3Tuple; target: Vec3Tuple } {
    if (station.side === 0) {
        const portalZ = station.z - 2.6;
        return layout === "side"
            ? { position: [2.6, 2.5, portalZ + 7.4], target: [2.1, 1.9, portalZ] }
            : { position: [1.8, 2.6, portalZ + 8.4], target: [0.4, 2.35 - 2.2 * cover, portalZ] };
    }
    const wall = station.side * CORRIDOR.panelX;
    const position: Vec3Tuple = [wall - station.side * station.focusDistance, 2.6, station.z + 1.4];
    const target: Vec3Tuple = layout === "side"
        ? [wall, station.focusY - 0.1, station.z - 1.45]
        : [wall, station.focusY - 1.6 * cover, station.z];
    return { position, target };
}

/** Pushes a floor point out of any obstacle it overlaps; mutates and returns it. */
export function resolveObstacles(level: Level, point: { x: number; z: number }, radius: number) {
    for (const obstacle of level.obstacles) {
        const dx = point.x - obstacle.x;
        const dz = point.z - obstacle.z;
        const min = obstacle.r + radius;
        const distance = Math.hypot(dx, dz);
        if (distance >= min) continue;
        if (distance < 1e-4) {
            point.x = obstacle.x - Math.sign(obstacle.x || 1) * min;
            continue;
        }
        point.x = obstacle.x + (dx / distance) * min;
        point.z = obstacle.z + (dz / distance) * min;
    }
    return point;
}

function lerp(a: number, b: number, t: number) {
    return a + (b - a) * t;
}
