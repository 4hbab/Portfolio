import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fetchKit } from "@/components/game/world/kitFile";

/**
 * The prop kit: every modelled asset in the tour, built by `npm run models`
 * from `assets/models/*.sculta`. A prop is one or more parts named
 * `<prop>_<finish>`; each part is one mesh, so one draw call. The file holds
 * shapes only. Materials stay in code, next to the scene's lighting.
 */
export const KIT = {
    leg: ["shell", "metal", "accent"],
    arm: ["shell", "metal", "accent"],
    torso: ["shell", "metal", "accent", "light"],
    head: ["shell", "metal", "accent", "light", "visor"],
    stem: ["metal"],
    bolt: ["gold"],
    gear: ["gold"],
    trophy: ["gold", "dark"],
    rack: ["dark", "light", "metal", "trim", "cable", "violet"],
    arcade: ["dark", "light", "metal", "trim", "screen", "red", "yellow", "green", "cyan"],
    pedestal: ["white", "dark", "glow"],
    projector: ["light", "dark", "lens"],
    table: ["white", "dark", "glow"],
    monitor: ["dark"],
    neck: ["metal", "light"],
    pad: ["light", "dark", "glow"],
    corner: ["light"],
    button: ["metal", "glow"],
    case: ["dark", "light"],
    portal: ["light", "dark"],
    chevron: ["glow"],
} as const;

export type Prop = keyof typeof KIT;
export type Finish<P extends Prop> = (typeof KIT)[P][number];

interface KitJson {
    nodes: { name: string; mesh: number; translation: [number, number, number]; scale: [number, number, number] }[];
    meshes: { primitives: { attributes: { POSITION: number; NORMAL: number }; indices: number }[] }[];
    accessors: { bufferView: number; count: number }[];
    bufferViews: { byteOffset: number }[];
}

/**
 * Reads the one glTF layout `scripts/build-models.mjs` writes. It stands in for
 * three's GLTFLoader, which is several times larger than this needs.
 */
export function readKit(data: ArrayBuffer) {
    const view = new DataView(data);
    if (view.byteLength < 28 || view.getUint32(0, true) !== 0x46546c67) throw new Error("The model kit is not a glTF binary");
    const jsonLength = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonLength))) as KitJson;
    const binary = 28 + jsonLength;
    const locate = (index: number) => {
        const { bufferView, count } = json.accessors[index];
        return { count, offset: binary + json.bufferViews[bufferView].byteOffset };
    };
    return new Map(json.nodes.map((node) => {
        const { attributes, indices } = json.meshes[node.mesh].primitives[0];
        const at = locate(attributes.POSITION);
        const packed = new Int16Array(data, at.offset, at.count * 4);
        const packedNormals = new Int8Array(data, locate(attributes.NORMAL).offset, at.count * 4);
        const positions = new Float32Array(at.count * 3);
        const normals = new Float32Array(at.count * 3);
        for (let i = 0; i < at.count; i++) {
            for (let k = 0; k < 3; k++) {
                positions[i * 3 + k] = (packed[i * 4 + k] / 32767) * node.scale[k] + node.translation[k];
                normals[i * 3 + k] = packedNormals[i * 4 + k] / 127;
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
        const index = locate(indices);
        geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(data, index.offset, index.count), 1));
        return [node.name, geometry] as const;
    }));
}

let kit: ReturnType<typeof readKit> | null = null;
let loading: Promise<void> | null = null;

/** Downloads the kit once. The canvas waits for this, so parts are there for every component in it. */
export function loadKit() {
    loading ??= (async () => {
        kit = readKit(await fetchKit());
    })();
    return loading;
}

/** One part's geometry, shared by everything that shows it. Do not modify it: clone first. */
export function kitPart<P extends Prop>(prop: P, finish: Finish<P>) {
    const geometry = kit?.get(`${prop}_${String(finish)}`);
    if (!geometry) throw new Error(`The model kit has no ${prop}_${String(finish)}`);
    return geometry;
}

const merged = new Map<string, THREE.BufferGeometry>();

/** Several parts of one prop as a single geometry, for finishes that share a material. Shared like `kitPart`. */
export function kitParts<P extends Prop>(prop: P, finishes: readonly Finish<P>[]) {
    if (finishes.length === 1) return kitPart(prop, finishes[0]);
    const key = `${prop}_${finishes.join("+")}`;
    let geometry = merged.get(key);
    if (!geometry) {
        geometry = mergeGeometries(finishes.map((finish) => kitPart(prop, finish)));
        merged.set(key, geometry);
    }
    return geometry;
}
