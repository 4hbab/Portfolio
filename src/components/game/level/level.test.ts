import { describe, expect, it } from "vitest";
import { fallbackContent, visibleContent } from "@/content/portfolio";
import {
    CORRIDOR,
    MAX_BOOTHS,
    MAX_RACKS,
    SECTION_IDS,
    WINDOW,
    assignLights,
    buildLevel,
    dialogLayout,
    focusPose,
    nearestStation,
    resolveObstacles,
    sectionAt,
    stationAnchor,
    windowSpots,
} from "./level";

const content = visibleContent(fallbackContent);
const level = buildLevel(content);

describe("buildLevel", () => {
    it("lays the five sections end to end, walking toward -Z", () => {
        expect(level.sections.map((s) => s.id)).toEqual([...SECTION_IDS]);
        for (let i = 0; i < level.sections.length; i++) {
            const section = level.sections[i];
            expect(section.start).toBeGreaterThan(section.end);
            if (i > 0) expect(section.start).toBe(level.sections[i - 1].end);
            expect(section.checkpoint).toBeLessThanOrEqual(section.start);
            expect(section.checkpoint).toBeGreaterThan(section.end);
        }
        expect(level.backZ).toBeGreaterThan(level.spawnZ);
        expect(level.endZ).toBeLessThan(level.portalZ);
    });

    it("puts every station inside its own section", () => {
        for (const station of level.stations) {
            expect(sectionAt(level, station.z)).toBe(station.section);
        }
    });

    it("gives one rack per visible skill group and one booth per visible project", () => {
        const racks = level.stations.filter((s) => s.kind === "rack");
        const booths = level.stations.filter((s) => s.kind === "project");
        expect(racks.map((r) => r.refId)).toEqual(content.skillGroups.slice(0, MAX_RACKS).map((g) => g.id));
        expect(booths.map((b) => b.refId)).toEqual(content.projects.slice(0, MAX_BOOTHS).map((p) => p.id));
    });

    it("uses unique ids for stations and bolts", () => {
        const stationIds = level.stations.map((s) => s.id);
        const boltIds = level.bolts.map((b) => b.id);
        expect(new Set(stationIds).size).toBe(stationIds.length);
        expect(new Set(boltIds).size).toBe(boltIds.length);
    });

    it("keeps bolts inside the walkable corridor and reachable", () => {
        for (const bolt of level.bolts) {
            expect(Math.abs(bolt.x)).toBeLessThanOrEqual(CORRIDOR.walkHalf);
            expect(bolt.z).toBeLessThan(level.backZ);
            expect(bolt.z).toBeGreaterThan(level.portalZ);
            expect(bolt.y).toBeGreaterThan(0);
            expect(bolt.y).toBeLessThan(CORRIDOR.height - 0.5);
        }
    });

    it("tags three bolts per rack for the mastery meter", () => {
        for (const group of content.skillGroups.slice(0, MAX_RACKS)) {
            expect(level.bolts.filter((b) => b.group === group.id)).toHaveLength(3);
        }
    });

    it("never lets a bolt or a station anchor sit inside a floor prop", () => {
        for (const obstacle of level.obstacles) {
            for (const bolt of level.bolts.filter((b) => b.y < 1.2)) {
                expect(Math.hypot(bolt.x - obstacle.x, bolt.z - obstacle.z)).toBeGreaterThan(obstacle.r);
            }
            for (const station of level.stations) {
                const anchor = stationAnchor(station);
                expect(Math.hypot(anchor.x - obstacle.x, anchor.z - obstacle.z)).toBeGreaterThan(obstacle.r);
            }
        }
    });

    it("still builds a walkable corridor with no projects, skills or experience", () => {
        const empty = buildLevel({ ...content, projects: [], skillGroups: [], experience: [] });
        expect(empty.sections).toHaveLength(5);
        expect(empty.stations.some((s) => s.kind === "portal")).toBe(true);
        expect(empty.sections.every((s) => s.start > s.end)).toBe(true);
    });
});

describe("nearestStation", () => {
    it("finds the station whose anchor the bot stands on", () => {
        for (const station of level.stations) {
            const anchor = stationAnchor(station);
            expect(nearestStation(level, anchor.x, anchor.z)?.id).toBe(station.id);
        }
    });

    it("returns null in an empty stretch of corridor", () => {
        expect(nearestStation(level, 0, level.spawnZ + 1)).toBeNull();
    });
});

describe("resolveObstacles", () => {
    it("pushes a point out to the obstacle's edge", () => {
        const obstacle = level.obstacles[0];
        const point = resolveObstacles(level, { x: obstacle.x * 0.98, z: obstacle.z }, 0.3);
        expect(Math.hypot(point.x - obstacle.x, point.z - obstacle.z)).toBeCloseTo(obstacle.r + 0.3, 5);
    });
});

describe("focusPose", () => {
    it("lifts the display further the more of the screen a sheet covers", () => {
        for (const station of level.stations) {
            expect(focusPose(station, "sheet", 0.6).target[1]).toBeLessThan(focusPose(station, "sheet", 0.3).target[1]);
            expect(focusPose(station, "side", 0.6)).toEqual(focusPose(station, "side", 0.3));
        }
    });

    it("uses a sheet only on upright phones", () => {
        expect(dialogLayout(390, 664)).toBe("sheet");
        expect(dialogLayout(844, 390)).toBe("side");
        expect(dialogLayout(932, 430)).toBe("side");
        expect(dialogLayout(1280, 720)).toBe("side");
    });

    it("stands the camera inside the corridor, facing the display", () => {
        for (const station of level.stations.filter((s) => s.side !== 0)) {
            for (const layout of ["side", "sheet"] as const) {
                const { position, target } = focusPose(station, layout);
                expect(Math.abs(position[0])).toBeLessThan(CORRIDOR.wallX);
                expect(position[1]).toBeGreaterThan(0);
                expect(position[1]).toBeLessThan(CORRIDOR.height);
                expect(Math.sign(target[0] - position[0])).toBe(station.side);
            }
        }
    });
});

describe("windowSpots", () => {
    it("finds bays, none of them behind a station or outside the corridor", () => {
        const spots = windowSpots(level);
        expect(spots.length).toBeGreaterThan(0);
        for (const spot of spots) {
            expect(spot.z).toBeLessThan(level.backZ);
            expect(spot.z).toBeGreaterThan(level.portalZ);
            for (const station of level.stations.filter((s) => s.side === spot.side)) {
                expect(Math.abs(station.z - spot.z)).toBeGreaterThan(WINDOW.width / 2);
            }
        }
    });
});

describe("assignLights", () => {
    it("leaves a light where it is when only the order changes", () => {
        expect(assignLights([3, 1, 2, 0], [0, 1, 2, 3])).toEqual([3, 1, 2, 0]);
    });

    it("moves only the lights whose station fell out of range", () => {
        expect(assignLights([0, 1, 2, 3], [4, 3, 2, 1])).toEqual([4, 1, 2, 3]);
    });

    it("parks spare lights when there are fewer stations than lights", () => {
        expect(assignLights([-1, -1, -1], [5])).toEqual([5, -1, -1]);
    });
});
