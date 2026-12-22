import * as THREE from "three";
import "@/components/game/world/lightCutoff";
import { beamTexture } from "@/components/game/world/textures";

/** The scene's exponential fog; custom shaders apply the same one by hand. */
export const FOG_DENSITY = 0.034;

/**
 * The palette, in linear-light terms. Glow colours are pushed above 1 on
 * materials with `toneMapped: false` so only they cross the bloom threshold;
 * everything else stays under it and reads as surface, not light.
 */
export const palette = {
    cyan: new THREE.Color("#2fe4ff"),
    violet: new THREE.Color("#a96bff"),
    mint: new THREE.Color("#6fd3b4"),
    gold: new THREE.Color("#ffc94a"),
    blue: new THREE.Color("#1e63ff"),
    white: new THREE.Color("#f3f6fb"),
    hull: new THREE.Color("#161b23"),
};

export function glow(color: THREE.Color, intensity = 2.4) {
    return new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(intensity), toneMapped: false });
}

/** Shared across all hologram materials so one write per frame animates all. */
export const holoTime = { value: 0 };

const holoVertex = /* glsl */ `
    varying vec2 vUv;
    varying float vDepth;
    void main() {
        vUv = uv;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
    }
`;

const holoFragment = /* glsl */ `
    uniform sampler2D map;
    uniform float time;
    uniform float intensity;
    uniform float opacity;
    uniform float highlight;
    uniform float fogDensity;
    uniform float nearFade;
    varying vec2 vUv;
    varying float vDepth;

    void main() {
        vec4 tex = texture2D(map, vUv);
        // Fine scanlines, a slow bright sweep, and a barely-there flicker.
        // The scanlines fade out where they get finer than the pixels, which
        // would turn them into moire.
        float fine = 1.0 - smoothstep(0.8, 2.2, fwidth(vUv.y) * 900.0);
        float scan = 0.9 + 0.1 * fine * sin(vUv.y * 900.0 - time * 4.0);
        float band = fract(vUv.y * 0.5 - time * 0.12);
        float sweep = smoothstep(0.0, 0.04, band) * (1.0 - smoothstep(0.04, 0.09, band));
        float flicker = 0.97 + 0.03 * sin(time * 31.0) * sin(time * 7.3);
        float lift = intensity * (1.0 + highlight * 0.35);
        vec3 color = tex.rgb * lift * scan * flicker + tex.rgb * sweep * 0.6;
        float fog = fogDensity * vDepth;
        float seen = exp(-fog * fog);
        if (nearFade > 0.0) seen *= smoothstep(nearFade * 0.45, nearFade, vDepth);
        gl_FragColor = vec4(color, tex.a * opacity * seen);
        #include <colorspace_fragment>
    }
`;

export interface HologramOptions {
    intensity?: number;
    fogDensity?: number;
    /** Fades out closer than this many units, for signs the camera flies under. */
    nearFade?: number;
}

/** A canvas-textured display with scanlines; brighter while its station is active. */
export function hologramMaterial(map: THREE.Texture, { intensity = 1.15, fogDensity = FOG_DENSITY, nearFade = 0 }: HologramOptions = {}) {
    return new THREE.ShaderMaterial({
        uniforms: {
            map: { value: map },
            time: holoTime,
            intensity: { value: intensity },
            opacity: { value: 1 },
            highlight: { value: 0 },
            fogDensity: { value: fogDensity },
            nearFade: { value: nearFade },
        },
        vertexShader: holoVertex,
        fragmentShader: holoFragment,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
    });
}

/**
 * Additive, view-facing-ish glow used for projector beams and hologram figures.
 * Without `forceSinglePass` three.js draws a double-sided transparent mesh
 * twice and invalidates its material both times, every frame. Added light looks
 * the same in any order, so one pass is enough.
 */
export function beamMaterial(color: THREE.Color, opacity = 0.25) {
    return new THREE.MeshBasicMaterial({
        color: color.clone().multiplyScalar(1.6),
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
    });
}

/** A shaft of light for open cylinders: bright at the base, gone at the top. */
export function shaftMaterial(color: THREE.Color, opacity = 0.35) {
    const material = beamMaterial(color, opacity);
    material.map = beamTexture();
    return material;
}

function buttonMaterial(color: string) {
    return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.35 });
}

/**
 * Never give one of these to an InstancedMesh: clone it. Instancing needs its
 * own shader, and a material shown both ways swaps between the two, rebuilding
 * its shader parameters on every switch in every frame.
 */
export const sharedMaterials = {
    metal: new THREE.MeshStandardMaterial({ color: "#1b212b", metalness: 0.75, roughness: 0.42 }),
    metalDark: new THREE.MeshStandardMaterial({ color: "#0f1319", metalness: 0.7, roughness: 0.55 }),
    metalLight: new THREE.MeshStandardMaterial({ color: "#3a4352", metalness: 0.8, roughness: 0.3 }),
    // Painted rather than bare metal: it answers to the lights instead of only
    // to reflections, so the shape of a prop reads in the dark corridor.
    paint: new THREE.MeshStandardMaterial({ color: "#313c50", metalness: 0.2, roughness: 0.42 }),
    paintDark: new THREE.MeshStandardMaterial({ color: "#1c2433", metalness: 0.2, roughness: 0.5 }),
    gate: new THREE.MeshStandardMaterial({ color: "#8d97a8", metalness: 0.55, roughness: 0.34, emissive: new THREE.Color("#1b4a63"), emissiveIntensity: 0.5 }),
    steel: new THREE.MeshStandardMaterial({ color: "#8d97a8", metalness: 0.9, roughness: 0.3 }),
    whitePlastic: new THREE.MeshPhysicalMaterial({ color: "#e9edf3", roughness: 0.32, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    screenOff: new THREE.MeshStandardMaterial({ color: "#05070b", metalness: 0.4, roughness: 0.15 }),
    gold: new THREE.MeshStandardMaterial({ color: "#ffbf3a", metalness: 1, roughness: 0.22, emissive: new THREE.Color("#7a4a00"), emissiveIntensity: 0.6 }),
    glowCyan: glow(palette.cyan),
    glowViolet: glow(palette.violet),
    glowMint: glow(palette.mint, 2),
    glowGold: glow(palette.gold, 2),
    glowCyanSoft: glow(palette.cyan, 1.2),
    buttonRed: buttonMaterial("#ff4d6d"),
    buttonYellow: buttonMaterial("#ffd24a"),
    buttonGreen: buttonMaterial("#3ddc97"),
    buttonCyan: buttonMaterial("#2fe4ff"),
};
