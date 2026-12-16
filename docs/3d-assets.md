# 3D assets for the tour

Everything in the corridor is procedural today: primitive meshes, canvas
textures and shaders. That keeps the download small and works under the
site's strict CSP. To raise the art quality, swap in authored models, starting
with the player character.

## Replacing the robot

1. Export a rigged character as a **binary glTF** (`.glb`) and save it to
   `public/models/byte.glb`.
2. In `src/components/game/config/assets.ts`, set `enabled: true` and map the
   clip names in your file to the robot modes (`idle`, `walk`, `boost`, `wave`,
   `dance`, `jump`).
3. If the model faces the wrong way, set `rotationY`. If it is not about 1.25
   units tall, set `scale`.

If the file is missing or fails to load, the tour falls back to the built-in
robot and logs one error.

## Export contract

| Item | Target |
| --- | --- |
| Format | `.glb`, Y-up, metres, origin between the feet, facing +Z |
| Size | Under 3 MB; under 20k triangles for the hero character |
| Textures | WebP or PNG, 1024² or 2048², PBR metallic-roughness |
| Rig | One armature, at most 4 bone influences per vertex |
| Clips | Idle, Walk, Run, Jump, Wave, Dance (in place, no root motion, looping) |
| Compression | **None.** Draco, Meshopt and KTX2 decode with WebAssembly, which the CSP blocks |

## A pipeline that works

1. **Concept.** Paint or generate front, side and back turnarounds of an
   *original* character: a T-pose or A-pose on a plain background. A sprite
   "from behind, walking" is good for mood, but a 3D model needs orthographic
   views.
2. **Model.** Either sculpt or model it in Blender (best quality), or run the
   turnarounds through an image-to-3D tool and retopologise the result in
   Blender. Keep the shapes simple and readable: big head, glossy plastic
   shell, emissive visor.
3. **Materials.** White shell: base colour around `#f2f4f8`, roughness 0.25.
   Blue panels: `#2f6bff`, roughness 0.3. Visor: an emissive cyan texture. The
   scene's bloom picks up emissive values above 1.
4. **Rig and animate.** Use Blender's Rigify, or upload to an auto-rigger, then
   add the six clips above. Keep them short (0.6–1.2 s loops).
5. **Export.** File › Export › glTF 2.0, format *glTF Binary*, with *Apply
   Modifiers* and *Animation* ticked and compression off. Check the file in
   any glTF viewer before you drop it in.

The same approach works for props (trophies, arcade cabinets, server racks).
Those components are in `src/components/game/world/stations/`.
