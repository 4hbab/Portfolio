import { publicPath } from "@/lib/site";
import type { RobotMode } from "@/components/game/state/runtime";

/**
 * Optional art assets. With `enabled: false` the corridor uses the procedural
 * robot; drop a rigged glTF binary in `public/models/` and turn it on to use
 * it instead. See docs/3d-assets.md for the export contract.
 *
 * Constraints from the site's CSP: the file must be same-origin, and it must
 * not need Draco, Meshopt or KTX2 decoders (they compile WebAssembly, which
 * `script-src` does not allow). Plain geometry with WebP textures is fine.
 */
export const ROBOT_MODEL = {
    enabled: false,
    url: publicPath("/models/byte.glb"),
    /** Scale so the model stands about 1.25 units tall. */
    scale: 1,
    /** Extra turn if the model's front is not +Z. */
    rotationY: 0,
    /** Animation clip names in the file, per robot mode. */
    clips: {
        idle: "Idle",
        walk: "Walk",
        boost: "Run",
        wave: "Wave",
        dance: "Dance",
        jump: "Jump",
    } satisfies Record<RobotMode | "jump", string>,
} as const;
