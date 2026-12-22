"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass, VignetteEffect } from "postprocessing";
import * as THREE from "three";

const size = new THREE.Vector2();

/**
 * Bloom and vignette, for high quality only. Mounting this takes over the
 * render loop; unmounting hands it back.
 *
 * Set up in a layout effect on purpose: tone mapping is part of every lit
 * shader, so restoring it a frame late would compile them all twice, just when
 * the governor is lowering quality on a device that is already struggling.
 */
export function Effects() {
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);
    const camera = useThree((state) => state.camera);
    const current = useRef<{ composer: EffectComposer; width: number; height: number; ratio: number } | null>(null);

    useLayoutEffect(() => {
        const { toneMapping, autoClear } = gl;
        gl.toneMapping = THREE.NoToneMapping;
        const composer = new EffectComposer(gl, { multisampling: 4, frameBufferType: THREE.HalfFloatType });
        const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 0.95, luminanceSmoothing: 0.2, intensity: 0.85, radius: 0.72 });
        composer.addPass(new RenderPass(scene, camera));
        composer.addPass(new EffectPass(camera, bloom, new VignetteEffect({ offset: 0.22, darkness: 0.72 })));
        current.current = { composer, width: 0, height: 0, ratio: 0 };
        return () => {
            current.current = null;
            composer.dispose();
            gl.toneMapping = toneMapping;
            gl.autoClear = autoClear;
        };
    }, [gl, scene, camera]);

    useFrame((_, delta) => {
        const c = current.current;
        if (!c) return;
        gl.getSize(size);
        const ratio = gl.getPixelRatio();
        if (size.width !== c.width || size.height !== c.height || ratio !== c.ratio) {
            c.composer.setSize(size.width, size.height);
            Object.assign(c, { width: size.width, height: size.height, ratio });
        }
        c.composer.render(delta);
    }, 1);

    return null;
}
