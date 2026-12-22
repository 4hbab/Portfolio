/**
 * Per-frame state, mutated in place by the frame loop and the input
 * listeners. Kept out of React and out of the store on purpose: writing these
 * sixty times a second must never schedule a render.
 */

/**
 * A mutable point. Not THREE.Vector3: the shell and HUD import this module, and
 * one `three` import here would put the whole library in the first page load.
 */
class Vec3 {
    constructor(public x = 0, public y = 0, public z = 0) {}

    set(x: number, y: number, z: number) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
}

export type RobotMode = "idle" | "walk" | "wave" | "dance" | "boost";

/** What the robot's animation reads each frame. */
export interface RobotDriver {
    mode: RobotMode;
    /** Horizontal speed, units per second. */
    speed: number;
    grounded: boolean;
    /** Vertical velocity, for squash and stretch. */
    vy: number;
    /** 0–1 jet output: hover, boost and pad launches. */
    thrust: number;
    /** Seconds since the last landing, for the landing squash. */
    sinceLanding: number;
    /** Head turn toward something interesting, radians. */
    look: number;
}

export const player = {
    position: new Vec3(0, 0, 2),
    velocity: new Vec3(),
    /** Facing, radians about Y; π faces down the corridor (-Z). */
    yaw: Math.PI,
    hoverTime: 0,
    stepDistance: 0,
    driver: {
        mode: "idle",
        speed: 0,
        grounded: true,
        vy: 0,
        thrust: 0,
        sinceLanding: 10,
        look: 0,
    } as RobotDriver,
};

export const input = {
    keys: new Set<string>(),
    /** Virtual joystick, -1..1; y is forward. */
    joyX: 0,
    joyY: 0,
    /** Held by the touch jump button. */
    touchJump: false,
    /** Held by the touch boost button. */
    touchBoost: false,
    jumpQueued: false,
    interactQueued: false,
};

export function resetRuntime(spawnZ: number) {
    player.position.set(0, 0, spawnZ);
    player.velocity.set(0, 0, 0);
    player.yaw = Math.PI;
    player.hoverTime = 0;
    player.stepDistance = 0;
    Object.assign(player.driver, { mode: "idle", speed: 0, grounded: true, vy: 0, thrust: 0, sinceLanding: 10, look: 0 });
    clearInput();
}

export function clearInput() {
    input.keys.clear();
    input.joyX = 0;
    input.joyY = 0;
    input.touchJump = false;
    input.touchBoost = false;
    input.jumpQueued = false;
    input.interactQueued = false;
}

const FORWARD = ["KeyW", "ArrowUp"];
const BACK = ["KeyS", "ArrowDown"];
const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];

/** Combined movement axes from keyboard and touch, clamped to the unit circle. */
export function readAxes(): { x: number; y: number; boost: boolean; jumpHeld: boolean } {
    const has = (codes: string[]) => codes.some((code) => input.keys.has(code));
    let x = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0) + input.joyX;
    let y = (has(FORWARD) ? 1 : 0) - (has(BACK) ? 1 : 0) + input.joyY;
    const length = Math.hypot(x, y);
    if (length > 1) {
        x /= length;
        y /= length;
    }
    return {
        x,
        y,
        boost: input.keys.has("ShiftLeft") || input.keys.has("ShiftRight") || input.touchBoost,
        jumpHeld: input.keys.has("Space") || input.touchJump,
    };
}

/** One-shot effects the frame loop hands to the renderers. */
export const fx = {
    /** Pickup sparkles waiting to be spawned. */
    bursts: [] as { x: number; y: number; z: number }[],
    /** Camera shake amount, decays on its own. */
    shake: 0,
    /** Cut the camera instead of easing it (teleports, reduced motion). */
    snapCamera: false,
    /** Seconds of confetti left at the portal. */
    confetti: 0,
    /**
     * Set once the first full frames are drawn. Distance culling waits for it,
     * so every shader and texture is on the GPU before Start unlocks.
     */
    warm: false,
    /** Share of the screen's height the open dialog takes, for framing the display above it. */
    sheetCover: 0.66,
};
