"use client";

import { PortfolioProvider } from "@/components/PortfolioProvider";
import { GameShell } from "@/components/game/GameShell";
import type { PublicContentResponse } from "@/content/portfolio";

/**
 * The 3D tour. Reads the same published content as the classic page, through
 * the same provider, so edits made in the studio show up in both.
 */
export default function GameApp({ snapshot }: { snapshot: PublicContentResponse }) {
    return (
        <PortfolioProvider initialSnapshot={snapshot}>
            <GameShell />
        </PortfolioProvider>
    );
}
