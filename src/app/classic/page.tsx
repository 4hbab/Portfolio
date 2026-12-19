import type { Metadata } from "next";
import PortfolioApp from "@/components/PortfolioApp";
import { getBuildSnapshot } from "@/lib/content";

export const metadata: Metadata = {
    title: "Sakif Ahbab — Backend Software Engineer",
};

/** The one-page portfolio: the accessible, no-3D way to read everything. */
export default async function Classic() {
    const snapshot = await getBuildSnapshot();
    return <PortfolioApp snapshot={snapshot} />;
}
