import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

const eslintConfig = [
    // Global ignores must be an object with no other keys. Carrying `ignores`
    // alongside `rules` made this a normal config block instead, so these paths
    // were being linted all along — the Deno functions with a Next.js ruleset.
    // eslint-config-next already globally ignores .next/, out/, and build/.
    { ignores: ["coverage/**", "supabase/functions/**"] },
    ...nextVitals,
    ...nextTypeScript,
    // The 3D scene drives three.js imperatively from the frame loop: it mutates
    // materials, uniforms and textures that hooks created, by design. That is
    // what the immutability rule forbids, and it exists for the React
    // Compiler, which this project does not enable.
    {
        files: ["src/components/game/world/**/*.tsx"],
        rules: { "react-hooks/immutability": "off" },
    },
];

export default eslintConfig;
