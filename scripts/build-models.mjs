/**
 * Builds src/components/game/assets/kit.glb from assets/models/*.sculta.
 *
 *   SCULTA=/path/to/sculta npm run models
 *
 * Sculta (https://github.com/wrong-nebula/sculta) is only needed to change a
 * model: the built kit is committed. Its exports carry CAD metadata, tangents
 * and materials the tour does not use, so only positions, normals and indices
 * are kept, packed to 16-bit positions and 8-bit normals (KHR_mesh_quantization).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const sourceDir = path.join(root, "assets/models");
const output = path.join(root, "src/components/game/assets/kit.glb");
const FLOAT = 5126;
const TYPED = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, [FLOAT]: Float32Array };

function parseGlb(file) {
    const data = readFileSync(file);
    const jsonLength = data.readUInt32LE(12);
    const json = JSON.parse(data.toString("utf8", 20, 20 + jsonLength));
    const bin = data.subarray(28 + jsonLength);
    const read = (index, width) => {
        const accessor = json.accessors[index];
        const view = json.bufferViews[accessor.bufferView];
        const Type = TYPED[accessor.componentType];
        const size = width * Type.BYTES_PER_ELEMENT;
        if (view.byteStride && view.byteStride !== size) throw new Error(`${file}: interleaved data is not supported`);
        const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
        return new Type(Uint8Array.from(bin.subarray(start, start + accessor.count * size)).buffer);
    };
    return json.nodes.filter((node) => node.mesh !== undefined).map((node) => {
        // Sculta shares one mesh between identical parts and moves the copies.
        const { name, translation = [0, 0, 0], rotation, scale, matrix } = node;
        if (rotation || scale || matrix) throw new Error(`${name}: only translated nodes are supported`);
        const primitives = json.meshes[node.mesh].primitives;
        if (primitives.length !== 1) throw new Error(`${name}: expected one primitive, found ${primitives.length}`);
        const [{ attributes, indices }] = primitives;
        const positions = read(attributes.POSITION, 3).map((value, i) => value + translation[i % 3]);
        return { name, positions, normals: read(attributes.NORMAL, 3), indices: read(indices, 1) };
    });
}

function packGlb(parts) {
    const chunks = [];
    let offset = 0;
    const json = {
        asset: { version: "2.0", generator: "scripts/build-models.mjs" },
        extensionsUsed: ["KHR_mesh_quantization"],
        extensionsRequired: ["KHR_mesh_quantization"],
        scene: 0,
        scenes: [{ nodes: parts.map((_, i) => i) }],
        nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [],
    };
    const add = (array, accessor, view) => {
        const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
        json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...view });
        json.accessors.push({ bufferView: json.bufferViews.length - 1, ...accessor });
        const padding = Buffer.alloc((4 - (bytes.length % 4)) % 4);
        chunks.push(bytes, padding);
        offset += bytes.length + padding.length;
        return json.accessors.length - 1;
    };
    for (const { name, positions, normals, indices } of parts) {
        const count = positions.length / 3;
        if (count > 65535) throw new Error(`${name}: ${count} vertices do not fit 16-bit indices`);
        const packed = new Int8Array(count * 4);
        for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) packed[i * 4 + k] = Math.round(normals[i * 3 + k] * 127);
        const axis = (pick) => [0, 1, 2].map((k) => {
            let value = positions[k];
            for (let i = k; i < positions.length; i += 3) value = pick(value, positions[i]);
            return value;
        });
        // The node transform turns the -1..1 integers back into units. One scale
        // for all three axes: an uneven one would also bend the normals.
        const min = axis(Math.min);
        const max = axis(Math.max);
        const centre = min.map((value, k) => (value + max[k]) / 2);
        const half = Math.max(...min.map((value, k) => (max[k] - value) / 2));
        const placed = new Int16Array(count * 4);
        for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) placed[i * 4 + k] = Math.round(((positions[i * 3 + k] - centre[k]) / half) * 32767);
        const reach = min.map((value, k) => Math.round(((max[k] - value) / 2 / half) * 32767));
        json.nodes.push({ name, mesh: json.meshes.length, translation: centre, scale: [half, half, half] });
        json.meshes.push({
            name,
            primitives: [{
                attributes: {
                    POSITION: add(placed, { componentType: 5122, normalized: true, count, type: "VEC3", min: reach.map((value) => -value), max: reach }, { target: 34962, byteStride: 8 }),
                    NORMAL: add(packed, { componentType: 5120, normalized: true, count, type: "VEC3" }, { target: 34962, byteStride: 4 }),
                },
                indices: add(Uint16Array.from(indices), { componentType: 5123, count: indices.length, type: "SCALAR" }, { target: 34963 }),
            }],
        });
    }
    json.buffers.push({ byteLength: offset });
    const text = Buffer.from(JSON.stringify(json));
    const jsonChunk = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, " ")]);
    const header = Buffer.alloc(20);
    header.write("glTF", 0);
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(28 + jsonChunk.length + offset, 8);
    header.writeUInt32LE(jsonChunk.length, 12);
    header.write("JSON", 16);
    const binHeader = Buffer.alloc(8);
    binHeader.writeUInt32LE(offset, 0);
    binHeader.write("BIN\0", 4);
    return Buffer.concat([header, jsonChunk, binHeader, ...chunks]);
}

const temp = mkdtempSync(path.join(tmpdir(), "kit-"));
try {
    const parts = readdirSync(sourceDir).filter((file) => file.endsWith(".sculta")).sort().flatMap((file) => {
        const glb = path.join(temp, `${file}.glb`);
        execFileSync(process.env.SCULTA ?? "sculta", ["eval", "--strict", "--scene", "--out", glb, path.join(sourceDir, file)], { stdio: ["ignore", "ignore", "inherit"] });
        return parseGlb(glb);
    });
    const names = parts.map((part) => part.name);
    const repeated = names.find((name, i) => names.indexOf(name) !== i);
    if (repeated) throw new Error(`Two models define ${repeated}`);
    const kit = packGlb(parts);
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, kit);
    const triangles = parts.reduce((sum, part) => sum + part.indices.length / 3, 0);
    console.log(`${path.relative(root, output)}: ${parts.length} parts, ${triangles} triangles, ${Math.round(kit.length / 1024)} KB`);
} finally {
    rmSync(temp, { recursive: true, force: true });
}
