import { ShaderChunk } from "three";
import { describe, expect, it } from "vitest";
import "@/components/game/world/lightCutoff";

describe("light cutoff", () => {
    // A three.js upgrade that rewords this shader would undo the patch without an error.
    it("applies to the installed three.js, to the point lights only", () => {
        const guarded = ShaderChunk.lights_fragment_begin.match(/if \( directLight\.visible \) \{ RE_Direct\([^}]*\}/g);
        expect(guarded).toHaveLength(1);
        const [before] = ShaderChunk.lights_fragment_begin.split("if ( directLight.visible )");
        expect(before.match(/for \( int i = 0; i < (\w+)/g)?.at(-1)).toContain("NUM_POINT_LIGHTS");
    });
});
