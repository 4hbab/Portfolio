"use client";

import type { Level, Station } from "@/components/game/level/level";
import { PortalStation } from "@/components/game/world/stations/PortalStation";
import { ProjectStation } from "@/components/game/world/stations/ProjectStations";
import { RackStation, TriviaStation } from "@/components/game/world/stations/TechStations";
import {
    AboutStation,
    MetricsStation,
    SkillTreeStation,
    StatsStation,
    TimelineStation,
    WelcomeStation,
} from "@/components/game/world/stations/WallStations";

function StationView({ station }: { station: Station }) {
    switch (station.kind) {
        case "welcome":
            return <WelcomeStation station={station} />;
        case "about":
            return <AboutStation station={station} />;
        case "timeline":
            return <TimelineStation station={station} />;
        case "metrics":
            return <MetricsStation station={station} />;
        case "rack":
            return <RackStation station={station} />;
        case "skilltree":
            return <SkillTreeStation station={station} />;
        case "trivia":
            return <TriviaStation station={station} />;
        case "project":
            return <ProjectStation station={station} />;
        case "stats":
            return <StatsStation station={station} />;
        case "portal":
            return null;
    }
}

export function Stations({ level }: { level: Level }) {
    return (
        <>
            {level.stations.map((station) => (
                <StationView key={station.id} station={station} />
            ))}
            <PortalStation level={level} />
        </>
    );
}
