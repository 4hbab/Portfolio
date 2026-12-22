"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sound } from "@/components/game/audio/sound";
import { CORRIDOR, SECTION_LABELS, nearestStation, resolveObstacles, sectionAt, stationAnchor, type Level } from "@/components/game/level/level";
import { fx, input, player, readAxes } from "@/components/game/state/runtime";
import { masteryFor, useGame } from "@/components/game/state/store";
import { radialTexture } from "@/components/game/world/textures";
import { PlayerCharacter } from "@/components/game/world/RobotModel";

const WALK_SPEED = 4.6;
const BOOST_SPEED = 7.4;
const ACCEL = 9;
const GRAVITY = 26;
const JUMP_VELOCITY = 8.6;
const PAD_VELOCITY = 14.5;
/** While falling with jump held, gravity drops to this share for a moment. */
const HOVER_GRAVITY = 0.16;
const HOVER_SECONDS = 0.95;
const STEP_LENGTH = 0.62;
const PICKUP_RADIUS = 0.8;
const BOT_CENTRE = 0.6;
const BOT_RADIUS = 0.34;
const GAMEPAD_DEADZONE = 0.2;
/** A jump pressed this long before landing still counts. */
const JUMP_BUFFER = 0.13;
/** Keeps the bot's antenna under the ceiling on a pad launch. */
const MAX_HEIGHT = CORRIDOR.height - 1.4;

const { damp } = THREE.MathUtils;

function dampAngle(from: number, to: number, lambda: number, delta: number) {
    const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + diff * (1 - Math.exp(-lambda * delta));
}

/**
 * The bot's controller: reads input, integrates simple platformer physics,
 * and turns position into game events (sections, stations, pickups, pads,
 * the portal). Renders the robot and its blob shadow.
 */
export function Player() {
    const root = useRef<THREE.Group>(null);
    const shadow = useRef<THREE.Mesh>(null);
    const memory = useRef({
        wasGrounded: true,
        stepAlt: false,
        lastPickup: -10,
        combo: 0,
        portalArmed: true,
        /** Seconds a queued jump stays valid. */
        jumpBuffer: 0,
        /** Fast travel moved the bot since the last section check. */
        travelled: false,
        gamepad: [] as boolean[],
    });

    useFrame((state, rawDelta) => {
        const delta = Math.min(rawDelta, 1 / 20);
        const t = state.clock.elapsedTime;
        const game = useGame.getState();
        const level = game.level;
        const mem = memory.current;
        const d = player.driver;
        if (!level) return;

        const pad = pollGamepad(mem.gamepad);
        const axes = readAxes();
        const moveX = THREE.MathUtils.clamp(axes.x + pad.x, -1, 1);
        const moveY = THREE.MathUtils.clamp(axes.y + pad.y, -1, 1);
        const jumpHeld = axes.jumpHeld || pad.jumpHeld;
        const boost = axes.boost || pad.boost;
        if (pad.jumpPressed) input.jumpQueued = true;
        if (game.dialog && (pad.closePressed || pad.interactPressed)) {
            sound.close();
            game.closeDialog();
        } else if (pad.interactPressed) {
            input.interactQueued = true;
        }

        const pos = player.position;
        const vel = player.velocity;
        let targetYaw = player.yaw;
        let mode: typeof d.mode = "idle";
        d.thrust = damp(d.thrust, 0, 4, delta);

        // A buffered jump must not outlive free movement and fire on return.
        if (game.phase !== "playing" || game.travel) mem.jumpBuffer = 0;

        if (game.phase === "boot") {
            // Title screen: face the camera and wave now and then.
            pos.set(0, 0, level.spawnZ);
            vel.set(0, 0, 0);
            targetYaw = 0.35;
            mode = t % 7 < 2.2 ? "wave" : "idle";
            input.jumpQueued = false;
            input.interactQueued = false;
        } else if (game.phase === "victory") {
            vel.x = damp(vel.x, 0, 8, delta);
            vel.z = damp(vel.z, 0, 8, delta);
            vel.y -= GRAVITY * delta;
            targetYaw = 0;
            mode = "dance";
            input.jumpQueued = false;
            input.interactQueued = false;
        } else if (game.phase === "inspecting") {
            vel.x = damp(vel.x, 0, 10, delta);
            vel.z = damp(vel.z, 0, 10, delta);
            // A display can be opened mid-jump; the bot still has to land.
            vel.y -= GRAVITY * delta;
            const station = level.stations.find((s) => s.id === game.dialog);
            if (station) {
                targetYaw = station.side === 0 ? Math.PI : station.side * (Math.PI / 2);
                mode = station.kind === "about" || station.kind === "welcome" ? "wave" : "idle";
            }
            input.jumpQueued = false;
            input.interactQueued = false;
        } else if (game.travel) {
            // Fast travel: jets on, straight down the centre line.
            mem.travelled = true;
            const section = level.sections.find((s) => s.id === game.travel);
            const goal = section ? section.checkpoint : pos.z;
            const remaining = goal - pos.z;
            if (Math.abs(moveX) + Math.abs(moveY) > 0.3) {
                // Steering takes over; don't keep the jets' speed.
                vel.z = THREE.MathUtils.clamp(vel.z, -BOOST_SPEED, BOOST_SPEED);
                game.arrive();
            } else if (game.reducedMotion || Math.abs(remaining) < 0.25) {
                pos.set(0, 0, goal);
                vel.set(0, 0, 0);
                fx.snapCamera = game.reducedMotion;
                game.arrive();
            } else {
                const speed = Math.min(30, Math.max(14, Math.abs(remaining) / 1.1));
                const step = Math.sign(remaining) * Math.min(Math.abs(remaining), speed * delta);
                vel.x = 0;
                vel.z = delta > 0 ? step / delta : 0;
                pos.x = damp(pos.x, 0, 6, delta);
                pos.z += step;
                pos.y = damp(pos.y, 0.35, 6, delta);
                targetYaw = remaining < 0 ? Math.PI : 0;
                mode = "boost";
                d.thrust = 1;
            }
            input.jumpQueued = false;
            input.interactQueued = false;
        } else {
            // Free movement.
            if (Math.abs(moveX) + Math.abs(moveY) > 0.05) game.markMoved();
            const top = boost ? BOOST_SPEED : WALK_SPEED;
            vel.x = damp(vel.x, moveX * top, ACCEL, delta);
            vel.z = damp(vel.z, -moveY * top, ACCEL, delta);

            const grounded = pos.y <= 0.0001 && vel.y <= 0;
            mem.jumpBuffer = input.jumpQueued ? JUMP_BUFFER : mem.jumpBuffer - delta;
            if (mem.jumpBuffer > 0 && grounded) {
                mem.jumpBuffer = 0;
                vel.y = JUMP_VELOCITY;
                player.hoverTime = 0;
                sound.jump();
            }
            input.jumpQueued = false;

            // Hover: holding jump on the way down fires the jets for a moment.
            let gravity = GRAVITY;
            if (!grounded && jumpHeld && vel.y < 0 && player.hoverTime < HOVER_SECONDS) {
                player.hoverTime += delta;
                gravity = GRAVITY * HOVER_GRAVITY;
                d.thrust = Math.max(d.thrust, 0.8);
            }
            vel.y -= gravity * delta;

            // Launch pads.
            if (grounded) {
                for (const jumpPad of level.pads) {
                    if (Math.hypot(pos.x - jumpPad.x, pos.z - jumpPad.z) < 0.85) {
                        vel.y = PAD_VELOCITY;
                        player.hoverTime = 0;
                        d.thrust = 1;
                        fx.shake = Math.max(fx.shake, 0.18);
                        sound.launch();
                    }
                }
            }

            const speed = Math.hypot(vel.x, vel.z);
            if (speed > 0.4) targetYaw = Math.atan2(vel.x, vel.z);
            mode = speed > 0.3 ? (boost ? "boost" : "walk") : "idle";
            if (boost && speed > 0.3) d.thrust = Math.max(d.thrust, 0.55);

            // Interact with whatever is in range.
            if (input.interactQueued) {
                input.interactQueued = false;
                if (game.activeStation === "portal") {
                    game.win();
                    sound.victory();
                    fx.confetti = 3;
                    mem.portalArmed = false;
                } else if (game.activeStation) {
                    sound.open();
                    game.openDialog(game.activeStation);
                }
            }
        }

        // Integrate and clamp to the corridor.
        if (game.phase !== "boot" && !game.travel) {
            pos.x += vel.x * delta;
            pos.y += vel.y * delta;
            pos.z += vel.z * delta;
        }
        if (pos.y < 1.6) resolveObstacles(level, pos, BOT_RADIUS);
        pos.x = THREE.MathUtils.clamp(pos.x, -CORRIDOR.walkHalf, CORRIDOR.walkHalf);
        pos.z = THREE.MathUtils.clamp(pos.z, level.portalZ + 1.4, level.backZ - 1.3);
        if (pos.y > MAX_HEIGHT) {
            pos.y = MAX_HEIGHT;
            vel.y = Math.min(vel.y, 0);
        }
        const grounded = pos.y <= 0;
        if (grounded && !game.travel) {
            pos.y = 0;
            if (vel.y < 0) {
                if (!mem.wasGrounded) {
                    d.sinceLanding = 0;
                    if (vel.y < -9) fx.shake = Math.max(fx.shake, 0.12);
                    sound.land();
                }
                vel.y = 0;
            }
        }
        mem.wasGrounded = grounded || Boolean(game.travel);
        d.sinceLanding += delta;

        // Footsteps and the motor whirr.
        const horizontal = Math.hypot(vel.x, vel.z);
        if (grounded && game.phase === "playing" && !game.travel) {
            player.stepDistance += horizontal * delta;
            if (player.stepDistance > STEP_LENGTH) {
                player.stepDistance = 0;
                mem.stepAlt = !mem.stepAlt;
                sound.step(mem.stepAlt);
            }
        }
        sound.servo(game.phase === "playing" ? horizontal / BOOST_SPEED + d.thrust * 0.6 : 0);

        player.yaw = dampAngle(player.yaw, targetYaw, game.phase === "boot" ? 3 : 12, delta);
        d.mode = mode;
        d.speed = horizontal;
        d.grounded = grounded && !game.travel;
        d.vy = vel.y;

        // World events, only while actually playing.
        if (game.phase === "playing") {
            // In transit nothing is entered or picked up: only the stop counts.
            if (!game.travel) {
                const section = sectionAt(level, pos.z);
                if (section !== game.section) {
                    game.enterSection(section, !mem.travelled);
                    game.announce(`Entered ${SECTION_LABELS[section]}.`);
                }
                mem.travelled = false;
            }

            const near = game.travel ? null : nearestStation(level, pos.x, pos.z);
            if (near?.id === "portal") {
                if (mem.portalArmed) {
                    game.win();
                    sound.victory();
                    fx.confetti = 3;
                    mem.portalArmed = false;
                }
            } else {
                mem.portalArmed = true;
            }
            game.setActiveStation(near?.id ?? null);

            // Head turns toward the active display.
            if (near) {
                const anchor = stationAnchor(near);
                const toward = Math.atan2(near.side * CORRIDOR.panelX - pos.x, anchor.z - pos.z);
                d.look = THREE.MathUtils.clamp(Math.atan2(Math.sin(toward - player.yaw), Math.cos(toward - player.yaw)), -0.7, 0.7);
            } else {
                d.look = 0;
            }

            if (!game.travel) collectBolts(level, mem, t);
        } else if (game.phase !== "inspecting") {
            game.setActiveStation(null);
            d.look = 0;
        } else {
            d.look = 0;
        }

        if (root.current) {
            root.current.position.copy(pos);
            root.current.rotation.y = player.yaw;
        }
        if (shadow.current) {
            const lift = Math.min(pos.y, 4);
            const scale = 1 - lift * 0.14;
            shadow.current.position.set(pos.x, 0.012, pos.z);
            shadow.current.scale.setScalar(Math.max(0.35, scale));
            (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.max(0.25, scale);
        }
    });

    return (
        <>
            <group ref={root}>
                <PlayerCharacter driver={player.driver} />
            </group>
            <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
                <planeGeometry args={[1.1, 1.1]} />
                <meshBasicMaterial map={radialTexture("rgba(0,0,0,0.9)", "rgba(0,0,0,0)")} transparent depthWrite={false} opacity={0.55} />
            </mesh>
        </>
    );
}

function collectBolts(level: Level, mem: { lastPickup: number; combo: number }, t: number) {
    const game = useGame.getState();
    const pos = player.position;
    for (const bolt of level.bolts) {
        if (game.collected[bolt.id]) continue;
        const dx = bolt.x - pos.x;
        const dy = bolt.y - (pos.y + BOT_CENTRE);
        const dz = bolt.z - pos.z;
        if (dx * dx + dy * dy + dz * dz > PICKUP_RADIUS * PICKUP_RADIUS) continue;
        if (!game.collect(bolt.id)) continue;
        mem.combo = t - mem.lastPickup < 0.7 ? mem.combo + 1 : 0;
        mem.lastPickup = t;
        sound.bolt(mem.combo);
        fx.bursts.push({ x: bolt.x, y: bolt.y, z: bolt.z });
        celebrate(level, bolt.group);
    }
}

/** Marks the milestones a pickup can complete: a rack, or the whole corridor. */
function celebrate(level: Level, group: string | undefined) {
    const { collected, notify } = useGame.getState();
    if (level.bolts.every((bolt) => collected[bolt.id])) {
        notify(`All ${level.bolts.length} bolts collected`);
        sound.victory();
        return;
    }
    if (!group) return;
    const { got, total } = masteryFor(level, collected, group);
    if (got < total) return;
    const rack = level.stations.find((station) => station.kind === "rack" && station.refId === group);
    notify(`${rack?.title ?? "Rack"} fully powered`);
    sound.correct();
}

/** Standard-mapping gamepad: left stick moves, A jumps, X inspects, B closes, RB or RT boosts. */
function pollGamepad(previous: boolean[]) {
    const out = { x: 0, y: 0, boost: false, jumpHeld: false, jumpPressed: false, interactPressed: false, closePressed: false };
    if (typeof navigator === "undefined" || !navigator.getGamepads) return out;
    const pad = Array.from(navigator.getGamepads()).find((candidate) => candidate?.connected);
    if (!pad) return out;
    const [ax = 0, ay = 0] = pad.axes;
    const tilt = Math.hypot(ax, ay);
    if (tilt > GAMEPAD_DEADZONE) {
        // Rescaled so speed starts from zero at the deadzone's edge.
        const scale = Math.min(1, (tilt - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE)) / tilt;
        out.x = ax * scale;
        out.y = -ay * scale;
    }
    const pressed = (index: number) => Boolean(pad.buttons[index]?.pressed);
    const edge = (index: number) => pressed(index) && !previous[index];
    out.boost = pressed(5) || pressed(7);
    out.jumpHeld = pressed(0);
    out.jumpPressed = edge(0);
    out.interactPressed = edge(2);
    out.closePressed = edge(1);
    for (const index of [0, 1, 2]) previous[index] = pressed(index);
    return out;
}
