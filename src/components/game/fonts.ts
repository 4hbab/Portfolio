import { Chakra_Petch } from "next/font/google";

/**
 * The HUD face: squared, technical, still very legible at small sizes.
 * Self-hosted by next/font at build time like the site's other faces, so the
 * CSP's `font-src 'self'` holds. Only the tour route loads it.
 */
export const hudFont = Chakra_Petch({
    subsets: ["latin"],
    weight: ["500", "600", "700"],
    variable: "--font-chakra",
    display: "swap",
});
