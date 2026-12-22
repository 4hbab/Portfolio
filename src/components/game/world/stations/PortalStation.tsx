"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { usePortfolio } from "@/components/PortfolioProvider";
import type { Level } from "@/components/game/level/level";
import { fx, type RobotDriver } from "@/components/game/state/runtime";
import { useGame } from "@/components/game/state/store";
import { Cull } from "@/components/game/world/Cull";
import { HoloPanel } from "@/components/game/world/HoloPanel";
import { holoTime, palette, sharedMaterials } from "@/components/game/world/materials";
import { paintContactBadge, paintPortalSign, type ContactGlyph } from "@/components/game/world/paint";
import { Robot } from "@/components/game/world/Robot";
import { radialTexture } from "@/components/game/world/textures";

const RING_Y = 2.35;

function swirlMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: { time: holoTime, charge: { value: 0 } },
        vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float time;
            uniform float charge;
            varying vec2 vUv;
            void main() {
                vec2 p = vUv * 2.0 - 1.0;
                float r = length(p);
                float a = atan(p.y, p.x);
                float swirl = sin(a * 5.0 + r * 11.0 - time * (2.5 + charge * 4.0)) * 0.5 + 0.5;
                float ripple = sin(a * 3.0 - r * 16.0 + time * 2.0) * 0.5 + 0.5;
                float core = 1.0 - smoothstep(0.0, 1.0, r);
                vec3 cyan = vec3(0.18, 0.89, 1.0);
                vec3 violet = vec3(0.62, 0.38, 1.0);
                vec3 color = mix(violet, cyan, swirl) * (0.35 + 0.65 * ripple) * (0.55 + core * 1.1) * (1.0 + charge * 0.35);
                color += vec3(0.9, 1.0, 1.0) * pow(core, 5.0) * (0.7 + charge * 0.3);
                float alpha = 1.0 - smoothstep(0.86, 1.0, r);
                gl_FragColor = vec4(color * alpha, alpha);
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
    });
}

const cheer: RobotDriver = { mode: "dance", speed: 0, grounded: true, vy: 0, thrust: 0, sinceLanding: 10, look: 0 };

export function PortalStation({ level }: { level: Level }) {
    const { content } = usePortfolio();
    const z = level.portalZ;
    const swirl = useMemo(() => swirlMaterial(), []);
    const sign = useMemo(() => paintPortalSign(), []);
    const ringA = useRef<THREE.Group>(null);
    const ringB = useRef<THREE.Group>(null);
    const chevrons = useRef<THREE.Group>(null);
    const floorRing = useRef<THREE.Mesh>(null);
    const badgeGroup = useRef<THREE.Group>(null);

    const badges = useMemo(() => {
        const list: { glyph: ContactGlyph; label: string }[] = content.links
            .filter((link) => ["github", "linkedin", "email", "website"].includes(link.kind))
            .slice(0, 3)
            .map((link) => ({ glyph: link.kind as ContactGlyph, label: link.label }));
        list.push({ glyph: "resume", label: "Resume" });
        return list.map((badge) => ({ ...badge, paint: paintContactBadge(badge.glyph, badge.label) }));
    }, [content.links]);
    const angles = useMemo(() => {
        const n = badges.length;
        return badges.map((_, i) => THREE.MathUtils.degToRad(n === 1 ? 90 : 160 - (140 * i) / (n - 1)));
    }, [badges]);

    const segment = useMemo(() => new THREE.TorusGeometry(1.86, 0.045, 8, 32, Math.PI / 4), []);
    const chevronGeometry = useMemo(() => new THREE.BoxGeometry(0.34, 0.18, 0.12), []);
    const chevronOff = useMemo(() => new THREE.MeshStandardMaterial({ color: "#20303f", metalness: 0.7, roughness: 0.4 }), []);
    const chevronOn = sharedMaterials.glowMint;

    useFrame((_, delta) => {
        const { phase, reducedMotion } = useGame.getState();
        const won = phase === "victory";
        const speed = reducedMotion ? 0.15 : 1;
        const charge = swirl.uniforms.charge;
        charge.value = THREE.MathUtils.damp(charge.value, won ? 1 : 0, 2, delta);
        if (ringA.current) ringA.current.rotation.z += delta * (0.35 + charge.value * 1.6) * speed;
        if (ringB.current) ringB.current.rotation.z -= delta * (0.22 + charge.value * 1.2) * speed;
        if (chevrons.current) {
            const lit = won ? 8 : Math.floor((holoTime.value * 2) % 9);
            chevrons.current.children.forEach((child, i) => {
                (child as THREE.Mesh).material = i < lit ? chevronOn : chevronOff;
            });
        }
        if (floorRing.current) {
            const pulse = 1 + Math.sin(holoTime.value * 3) * 0.06;
            floorRing.current.scale.setScalar(pulse);
        }
        if (badgeGroup.current) {
            badgeGroup.current.children.forEach((child, i) => {
                const angle = angles[i] + (reducedMotion ? 0 : Math.sin(holoTime.value * 0.6 + i) * 0.06);
                child.position.set(Math.cos(angle) * 2.75, RING_Y + Math.sin(angle) * 2.0, 0.7 + Math.sin(holoTime.value * 1.3 + i) * 0.05);
            });
        }
    });

    return (
        <group position={[0, 0, z]}>
            {/* Outer frame */}
            <mesh material={sharedMaterials.metalLight} position={[0, RING_Y, 0]}>
                <torusGeometry args={[2.08, 0.24, 24, 96]} />
            </mesh>
            <mesh material={sharedMaterials.metalDark} position={[0, RING_Y, -0.15]}>
                <torusGeometry args={[2.34, 0.12, 12, 96]} />
            </mesh>
            {/* Spinning segmented rings */}
            <group ref={ringA} position={[0, RING_Y, 0.12]}>
                {[0, 1, 2, 3].map((i) => (
                    <mesh key={i} geometry={segment} material={sharedMaterials.glowCyan} rotation={[0, 0, (i * Math.PI) / 2]} />
                ))}
            </group>
            <group ref={ringB} position={[0, RING_Y, 0.08]} scale={0.9}>
                {[0, 1, 2, 3].map((i) => (
                    <mesh key={i} geometry={segment} material={sharedMaterials.glowViolet} rotation={[0, 0, (i * Math.PI) / 2 + Math.PI / 4]} />
                ))}
            </group>
            {/* Chevron lights around the frame */}
            <group ref={chevrons} position={[0, RING_Y, 0.22]}>
                {Array.from({ length: 8 }, (_, i) => {
                    const angle = Math.PI / 2 - (i * Math.PI * 2) / 8;
                    return (
                        <mesh key={i} geometry={chevronGeometry} material={chevronOff} position={[Math.cos(angle) * 2.08, Math.sin(angle) * 2.08, 0]} rotation={[0, 0, angle - Math.PI / 2]} />
                    );
                })}
            </group>
            {/* The event horizon */}
            <mesh material={swirl} position={[0, RING_Y, 0.02]}>
                <circleGeometry args={[1.84, 64]} />
            </mesh>

            {/* Landing ring on the floor */}
            <mesh ref={floorRing} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 2.6]} material={sharedMaterials.glowMint}>
                <ringGeometry args={[1.0, 1.1, 64]} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 2.6]}>
                <circleGeometry args={[1.5, 48]} />
                <meshBasicMaterial map={radialTexture("rgba(111,211,180,0.45)", "rgba(111,211,180,0)")} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </mesh>

            {/* The gate itself is the landmark at the end of the corridor and is always drawn. */}
            <Cull z={z}>
                <HoloPanel width={2.5} height={0.5} paint={sign} position={[0, 4.84, 0.3]} resolution={260} />

                <group ref={badgeGroup}>
                    {badges.map((badge) => (
                        <HoloPanel key={badge.label} width={0.72} height={0.84} paint={badge.paint} resolution={260} position={[0, RING_Y, 0.7]} />
                    ))}
                </group>

                {/* Two hologram bots cheering either side of the gate */}
                {[-1, 1].map((side) => (
                    <group key={side} position={[side * 2.55, 0, 1.6]} rotation={[0, -side * 0.5, 0]} scale={0.75}>
                        <Robot driver={cheer} hologram />
                    </group>
                ))}
            </Cull>

            <Confetti />
        </group>
    );
}

/** A burst of sparks from the gate on arrival. */
function Confetti() {
    const count = 220;
    const points = useRef<THREE.Points>(null);
    const state = useMemo(() => {
        const positions = new Float32Array(count * 3);
        const velocities = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const swatches = [palette.cyan, palette.violet, palette.gold, palette.mint];
        for (let i = 0; i < count; i++) {
            const color = swatches[i % swatches.length].clone().multiplyScalar(2.2);
            colors.set([color.r, color.g, color.b], i * 3);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        const material = new THREE.PointsMaterial({
            size: 0.09,
            vertexColors: true,
            map: radialTexture(),
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
        });
        return { geometry, material, positions, velocities, active: false };
    }, []);

    useFrame((_, rawDelta) => {
        const delta = Math.min(rawDelta, 1 / 20);
        const s = state;
        if (fx.confetti > 0 && !s.active) {
            s.active = true;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 2 + Math.random() * 5;
                s.positions.set([Math.cos(angle) * 0.4, RING_Y + Math.sin(angle) * 0.4, 0.5], i * 3);
                s.velocities.set([Math.cos(angle) * speed, Math.sin(angle) * speed + 3, 2 + Math.random() * 4], i * 3);
            }
        }
        if (!s.active) {
            if (points.current) points.current.visible = false;
            return;
        }
        fx.confetti -= delta;
        if (fx.confetti <= 0) {
            s.active = false;
            fx.confetti = 0;
        }
        for (let i = 0; i < count; i++) {
            const k = i * 3;
            s.velocities[k + 1] -= 9 * delta;
            s.velocities[k] *= 0.99;
            s.velocities[k + 2] *= 0.99;
            s.positions[k] += s.velocities[k] * delta;
            s.positions[k + 1] = Math.max(0.05, s.positions[k + 1] + s.velocities[k + 1] * delta);
            s.positions[k + 2] += s.velocities[k + 2] * delta;
        }
        s.geometry.attributes.position.needsUpdate = true;
        if (points.current) points.current.visible = true;
    });

    return <points ref={points} geometry={state.geometry} material={state.material} visible={false} frustumCulled={false} />;
}
