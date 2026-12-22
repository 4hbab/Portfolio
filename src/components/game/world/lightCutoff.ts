import { ShaderChunk } from "three";

/** The end of three.js's per-pixel loop over point lights. */
const POINT_LIGHT = /(getPointLightInfo\( pointLight, geometryPosition, directLight \);[\s\S]*?)(RE_Direct\( directLight,[^;]*;)/;

/**
 * Makes lit pixels skip the point lights that do not reach them. three.js runs
 * its full lighting maths for every light on every pixel, though past a light's
 * `distance` the answer is always zero, and most of the corridor is out of reach
 * of most of the pool. The image is the same; only the wasted work goes.
 *
 * Runs once, before any material compiles.
 */
export function skipUnreachedLights(chunk: string) {
    return chunk.replace(POINT_LIGHT, "$1if ( directLight.visible ) { $2 }");
}

ShaderChunk.lights_fragment_begin = skipUnreachedLights(ShaderChunk.lights_fragment_begin);
