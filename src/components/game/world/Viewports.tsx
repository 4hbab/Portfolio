"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CORRIDOR, WINDOW, windowSpots, type Level } from "@/components/game/level/level";
import { FOG_DENSITY, holoTime, sharedMaterials } from "@/components/game/world/materials";

/**
 * Space seen through the hull. The shader works from the view direction, not
 * the surface, so stars, nebula and planets sit at infinity and slide past
 * the frames as the bot walks. Every window is an instance of one mesh.
 */
function spaceMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: { time: holoTime, fogDensity: { value: FOG_DENSITY } },
        vertexShader: /* glsl */ `
            varying vec3 vWorld;
            varying float vDepth;
            void main() {
                vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
                vWorld = world.xyz;
                vec4 view = viewMatrix * world;
                vDepth = -view.z;
                gl_Position = projectionMatrix * view;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float time;
            uniform float fogDensity;
            varying vec3 vWorld;
            varying float vDepth;

            float hash(vec2 p) {
                vec3 q = fract(vec3(p.xyx) * 0.1031);
                q += dot(q, q.yzx + 33.33);
                return fract((q.x + q.y) * q.z);
            }
            float noise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
            }
            float cloud(vec2 p) {
                return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15;
            }
            float stars(vec2 p, float density) {
                vec2 cell = floor(p);
                float seed = hash(cell);
                vec2 at = vec2(hash(cell + 17.0), hash(cell + 43.0)) * 0.6 + 0.2;
                float twinkle = 0.75 + 0.25 * sin(time * (0.6 + seed * 2.0) + seed * 40.0);
                float size = 0.05 + 0.09 * hash(cell + 71.0);
                return step(density, seed) * smoothstep(size, 0.0, length(fract(p) - at)) * twinkle;
            }
            // A lit sphere at infinity: colour in rgb, coverage in a.
            vec4 planet(vec3 dir, vec3 centre, float radius, vec3 tint) {
                float across = acos(clamp(dot(dir, centre), -1.0, 1.0)) / radius;
                float cover = 1.0 - smoothstep(0.97, 1.0, across);
                vec3 right = normalize(cross(centre, vec3(0.0, 1.0, 0.0)));
                vec3 up = cross(right, centre);
                vec2 disc = vec2(dot(dir, right), dot(dir, up)) / sin(radius);
                vec3 normal = vec3(disc, sqrt(max(0.0, 1.0 - dot(disc, disc))));
                float light = smoothstep(-0.1, 1.0, dot(normal, normalize(vec3(-0.55, 0.6, 0.55))));
                float bands = 0.7 + 0.3 * noise(vec2(disc.x * 1.5, disc.y * 9.0 + noise(disc * 3.0)));
                float rim = pow(1.0 - normal.z, 3.0);
                vec3 color = tint * bands * light + tint * rim * light * 0.9;
                float halo = smoothstep(1.35, 1.0, across) * (1.0 - cover) * 0.16;
                return vec4(color * cover + tint * halo, cover);
            }

            void main() {
                vec3 dir = normalize(vWorld - cameraPosition);
                vec2 sky = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0)));
                float dust = smoothstep(0.45, 0.8, cloud(sky * vec2(4.0, 6.0)));
                vec3 color = vec3(0.004, 0.008, 0.02);
                color += mix(vec3(0.10, 0.04, 0.26), vec3(0.02, 0.20, 0.30), cloud(sky * 2.0 + 11.0)) * dust * 0.3;
                color += vec3(0.75, 0.9, 1.0) * stars(sky * 26.0, 0.72) * 0.9;
                color += vec3(0.6, 0.75, 1.0) * stars(sky * 60.0, 0.78) * 0.5;
                vec4 left = planet(dir, normalize(vec3(-0.56, 0.10, -0.82)), 0.17, vec3(0.13, 0.42, 0.62));
                vec4 right = planet(dir, normalize(vec3(0.60, 0.13, -0.79)), 0.09, vec3(0.62, 0.34, 0.22));
                color = color * (1.0 - left.a) * (1.0 - right.a) + left.rgb + right.rgb;
                float fog = fogDensity * vDepth;
                gl_FragColor = vec4(color * exp(-fog * fog), 1.0);
                #include <colorspace_fragment>
            }
        `,
        toneMapped: false,
    });
}

function chamferedRect(target: THREE.Path, width: number, height: number, cut: number) {
    const x = width / 2;
    const y = height / 2;
    target.setFromPoints([
        [-x + cut, -y], [x - cut, -y], [x, -y + cut], [x, y - cut], [x - cut, y], [-x + cut, y], [-x, y - cut], [-x, -y + cut],
    ].map(([px, py]) => new THREE.Vector2(px, py)));
    target.closePath();
}

/** Frames with a hole of the window's size, `grow` units wide. */
function frameGeometry(grow: number, depth: number, bevel: number) {
    const shape = new THREE.Shape();
    chamferedRect(shape, WINDOW.width + grow * 2, WINDOW.height + grow * 2, 0.28 + grow * 0.59);
    const hole = new THREE.Path();
    chamferedRect(hole, WINDOW.width, WINDOW.height, 0.28);
    shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
}

export function Viewports({ level }: { level: Level }) {
    const spots = useMemo(() => windowSpots(level), [level]);
    const parts = useMemo(() => {
        const pane = new THREE.Shape();
        chamferedRect(pane, WINDOW.width, WINDOW.height, 0.28);
        return {
            pane: new THREE.ShapeGeometry(pane),
            frame: frameGeometry(0.16, 0.1, 0.03),
            trim: frameGeometry(0.02, 0.13, 0),
            space: spaceMaterial(),
            // Instanced, so not the shared ones: see `sharedMaterials`.
            metal: sharedMaterials.metalLight.clone(),
            glow: sharedMaterials.glowCyanSoft.clone(),
        };
    }, []);
    const group = useRef<THREE.Group>(null);

    useLayoutEffect(() => {
        const dummy = new THREE.Object3D();
        for (const child of group.current?.children ?? []) {
            const mesh = child as THREE.InstancedMesh;
            spots.forEach(({ side, z }, i) => {
                dummy.position.set(side * (CORRIDOR.wallX - 0.03), 2.55, z);
                dummy.rotation.set(0, -side * (Math.PI / 2), 0);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingSphere();
        }
    }, [spots]);

    if (spots.length === 0) return null;
    return (
        <group ref={group}>
            <instancedMesh args={[parts.pane, parts.space, spots.length]} />
            <instancedMesh args={[parts.frame, parts.metal, spots.length]} />
            <instancedMesh args={[parts.trim, parts.glow, spots.length]} />
        </group>
    );
}
