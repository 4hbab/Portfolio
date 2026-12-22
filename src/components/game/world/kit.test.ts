import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { PROPS } from "@/components/game/level/level";
import { KIT, readKit } from "@/components/game/world/kit";

const file = readFileSync(fileURLToPath(new URL("../assets/kit.glb", import.meta.url)));
const kit = readKit(Uint8Array.from(file).buffer);

function bounds(prop: keyof typeof KIT) {
    const box = new THREE.Box3();
    for (const finish of KIT[prop]) box.union(new THREE.Box3().setFromBufferAttribute(kit.get(`${prop}_${finish}`)!.getAttribute("position") as THREE.BufferAttribute));
    return box;
}

describe("prop kit", () => {
    it("holds exactly the parts the scene asks for", () => {
        const wanted = Object.entries(KIT).flatMap(([prop, finishes]) => finishes.map((finish) => `${prop}_${finish}`));
        expect([...kit.keys()].sort()).toEqual(wanted.sort());
    });

    it("has unit normals and indices in range", () => {
        for (const [name, geometry] of kit) {
            const { position, normal } = geometry.attributes;
            const lengths = Array.from({ length: normal.count }, (_, i) => Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)));
            expect(Math.min(...lengths), name).toBeGreaterThan(0.95);
            expect(Math.max(...lengths), name).toBeLessThan(1.05);
            expect(Math.max(...geometry.index!.array), name).toBeLessThan(position.count);
        }
    });

    it("stands floor props on the floor", () => {
        for (const prop of ["rack", "arcade", "pedestal", "projector", "table", "pad", "case"] as const) expect(Math.abs(bounds(prop).min.y), prop).toBeLessThan(0.03);
    });

    it("keeps props close to the circles the player collides with", () => {
        const reach = (prop: keyof typeof KIT) => Math.max(bounds(prop).max.x, bounds(prop).max.z);
        expect(reach("rack")).toBeLessThan(PROPS.rack.r + 0.15);
        expect(reach("arcade")).toBeLessThan(PROPS.cabinet.r + 0.15);
        expect(reach("table")).toBeLessThan(PROPS.booth.r);
        expect(reach("projector")).toBeLessThan(PROPS.projector.r);
    });

    it("rejects a file that is not a glTF binary", () => {
        expect(() => readKit(new ArrayBuffer(64))).toThrow(/not a glTF/);
    });
});
