# Toronto Street Level

A first-person tour of downtown Toronto that runs on flat displays and in WebXR.
World scale and headset tracking must stay consistent when switching between walking and flying.
The stack uses TypeScript, Three.js, GLSL, Vite, Python, C++ and Embree.

## Commands

```bash
npm ci                                 # Install the locked packages
npm run dev                            # Start the local tour
npm run lint                           # Lint the app and tests
npm test                               # Run all Node tests
node --test tests/time.test.ts         # Run a single test file
npm run build                          # Type-check and build the static site
npm run test:e2e                       # Exercise the production build with Playwright
uv run tools/geo.py                    # Refresh municipal map layers
uv run tools/geoshops.py               # Rebuild business names after the map
node tools/geo-pavement.mjs            # Generate the pavement atlas
node tools/bake.mjs                    # Regenerate diffuse transport with EMBREE_ROOT set
node tools/probes.mjs http://127.0.0.1:5177  # Capture stop reflections from a running dev server
```

## Repo map

```
index.html           Screen controls, map and attribution
src/                 Tour, city builders, lighting and movement
src/flatiron/        Gooderham façade construction and materials
public/data/         Packed municipal geometry, businesses and source list
public/lighting/     Compressed irradiance and vertex light data
public/reflections/  Day and night stop panoramas rendered from the model
public/textures/     Static WebP atlases
tools/               Offline preprocessing and light baker
tests/               Node tests and Playwright tours
docs/                Concept notes and material provenance
```

## Conventions

- **Use metres with X east and Z south.** A sign error mirrors the survey or reverses headset movement.
- **Keep procedural geometry deterministic.** The contact bake identifies batches by their local vertices.
- **Use the same omissions in the baker and the city.** Duplicated survey solids can seal arches or shadow a replacement building.
- **Keep the stereo pass direct.** The browser owns the immersive framebuffer and the pose of each eye.
- **Run the build before the browser tests.** They serve the files in `dist`.

## Docs

- Before changing source data, street geometry or businesses, read [World model](docs/world.md).
- Before generating textures, read [Materials](docs/materials.md).
- Before editing light transport or shaders, read [Lighting](docs/lighting.md).
- Before editing movement, controls or performance budgets, read [Navigation and testing](docs/navigation.md).
