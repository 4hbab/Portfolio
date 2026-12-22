"use client";

import { Component, lazy, Suspense, type ReactNode } from "react";
import { ROBOT_MODEL } from "@/components/game/config/assets";
import type { RobotDriver } from "@/components/game/state/runtime";
import { Robot } from "@/components/game/world/Robot";

/** Falls back to the procedural robot if the model fails to load. */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: unknown) {
        console.error(`Could not load ${ROBOT_MODEL.url}; using the built-in robot.`, error);
    }

    render() {
        return this.state.failed ? this.props.fallback : this.props.children;
    }
}

// Its own chunk: the glTF loader is only worth downloading when a model is on.
const LoadedRobot = lazy(() => import("@/components/game/world/LoadedRobot"));

/** The player character: a loaded model when one is configured, BYTE otherwise. */
export function PlayerCharacter({ driver }: { driver: RobotDriver }) {
    const fallback = <Robot driver={driver} />;
    if (!ROBOT_MODEL.enabled) return fallback;
    return (
        <ModelBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
                <LoadedRobot driver={driver} />
            </Suspense>
        </ModelBoundary>
    );
}
