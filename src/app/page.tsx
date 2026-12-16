import type { Metadata } from "next";
import GameApp from "@/components/game/GameApp";
import { classicRedirectScript } from "@/components/game/viewPreference";
import { getBuildSnapshot } from "@/lib/content";
import { siteMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = {
    title: "Sakif Ahbab — Interactive Portfolio",
    description: siteMetadata.description,
};

export default async function Home() {
    const snapshot = await getBuildSnapshot();
    return (
        <>
            {/* Before anything paints: visitors who chose the classic view go straight there. */}
            <script dangerouslySetInnerHTML={{ __html: classicRedirectScript }} />
            <GameApp snapshot={snapshot} />
        </>
    );
}
