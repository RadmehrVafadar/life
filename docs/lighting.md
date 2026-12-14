# Lighting

The renderer combines offline light transport with a movable real-time sun and time-dependent street lighting.

## Why

Computing diffuse bounce paths per eye and per frame would compete with headset tracking and stereo rendering.
Baking the slowly varying terms leaves the GPU free to shade the current view.

## How it works

The [Afterlight technical thread](https://x.com/Dimillian/status/2131676822584844724) inspired the split between an offline C++ path tracer and real-time WebGL shading.
The geometry and shaders in this project are original implementations.

The baker exports the survey and selected procedural meshes to Intel Embree.
It traces paths with up to three diffuse bounces.
Two overlapping volumes store irradiance and directional information at eight heights, from 1 to 382 metres.
Each volume has a corresponding ground lightmap.
A separate channel records how much sunlight contributed at bake time.
A ground atlas stores night illumination from surveyed lamp positions and inferred shop windows.

The Gooderham block has a separate visibility pass.
Each vertex on the building, corner and shop meshes gets 80 hemisphere samples and finite-distance visibility tests toward nearby light sources.
The compressed result stores two bytes per vertex before compression.
A changed mesh falls back to the volume until the bake is refreshed.

The sun follows a single representative autumn arc at Toronto's latitude.
The reference direction matches the original late-afternoon bake.
Dragging the sky updates direct light, shadow direction, haze, reflections, glass, window illumination, lamps and exposure.
The shader attenuates the baked sunlight as the sun leaves its original direction.
It approximates the remaining indirect illumination at other hours.
At night, the eight nearest moving cars within 69 metres project headlight pools and brake light onto the asphalt.
These shallow, depth-tested patches use the street texture in world coordinates and fade out near their edges.
They share a single draw call and cannot light walls or pedestrians.

Cinematic mode uses a half-float scene target when available, cached shadow maps, a projected planar reflection, paired depth samples for ambient occlusion, ray-marched light shafts and filmic tone mapping.
Glass samples a local cube captured one face per frame.
The immersive path draws directly in stereo with filtered sunlight, baked contact light, an analytic sky and small pre-rendered reflection cubes at the stops.
Only the current stop's maps are kept in memory.
The first stop has distinct day and night pairs for the scaffolded and exposed turret.
Changing the scaffolding invalidates partially rendered desktop reflections and switches the headset cache to the matching set.
The static irradiance field represents the permanent buildings, so the removable scaffolding does not change the baked diffuse light.
Sky dragging uses the same solar model on every device.

## Tech

Three.js handles the scene graph, camera, WebGL buffers, draw calls and WebXR integration.
Custom GLSL handles the street materials, specular response, lighting and display transform.
Run `node tools/bake.mjs` with `EMBREE_ROOT` pointing to an extracted Embree SDK with `include/embree4` and `lib`.
Windows uses Zig through uvx by default.
On other systems supply a C++20 compiler through `CXX` or install `c++`.
Startup uses the packaged light data and requires no native code in the browser.

## Key files

- [Scene export](../tools/bake.mjs) and [transport](../tools/bake.cpp) produce the compressed lighting.
- [Irradiance](../src/irradiance.ts) and [contact lights](../src/contact.ts) decode and apply the bakes.
- [Daylight](../src/day.ts) controls the solar arc, twilight and night transitions.
- [Surfaces](../src/surfaces.ts), [reflections](../src/reflections.ts) and [film](../src/film.ts) render the scene.
- [Vehicle lights](../src/headlamps.ts) orient the ground lighting using the same positions and brake states as the cars.
- [Probe capture](../tools/probes.mjs) generates the small XR reflection maps from the local tour.

## Decisions and gotchas

The solar model is a time-of-day control, independent of the current date or actual Toronto weather.
The view is tone-mapped to the browser's output range.
Dynamic actors have approximate contact shadows.
The CN Tower lighting uses a chosen palette based on [night skyline photography](https://commons.wikimedia.org/wiki/File:Toronto_Night_Skyline_from_Center_Island.jpg).
The civic letters take their colours from [the Toronto sign](https://commons.wikimedia.org/wiki/File:Toronto_Sign_(48667277893).jpg).

Rebuild the light files after geometry changes.
With Vite running, regenerate all eight pairs of reflection maps with `node tools/probes.mjs http://127.0.0.1:5177` using the actual dev server origin.
The generator excludes moving vehicles and pedestrians to avoid freezing traffic in the glass.

## Related

- [World model](world.md)
- [Materials](materials.md)
- [Navigation and testing](navigation.md)
