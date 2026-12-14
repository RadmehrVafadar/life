# Materials

Street surfaces use a mix of generated texture atlases, geometry, decals and shader detail.

## Why

A single repeating storefront or pavement texture becomes obvious at walking speed.
Varying the finish at the scale of a brick, a wall and a block lets the viewer see differences from both street level and the air.

## How it works

The seven original ImageGen texture sheets below provide the starting materials.
The prompt files preserve the input used for each sheet.

| Atlas | Input | Use |
| --- | --- | --- |
| [Street](../public/textures/street.webp) | [Prompt](prompts/street.txt) | Roads, concrete, brick and stone |
| [Facades](../public/textures/facades.webp) | [Prompt](prompts/facades.txt) | Commercial and historic elevations |
| [Condos](../public/textures/condos.webp) | [Prompt](prompts/condos.txt) | Residential windows and balconies |
| [Shops](../public/textures/shops.webp) | [Prompt](prompts/shops.txt) | General ground-floor glazing |
| [Windows](../public/textures/windows.webp) | [Prompt](prompts/windows.txt) | Additional window and interior variations |
| [Retail](../public/textures/retail.webp) | [Prompt](prompts/retail.txt) | Room views behind selected shop windows |
| [Foliage](../public/textures/foliage.webp) | [Prompt](prompts/foliage.txt) | Tree crowns and leaves |

The sky uses [Evening Road 01 Pure Sky](https://polyhaven.com/a/evening_road_01_puresky) by Sergej Majboroda and Jarod Guest, released under [CC0](https://polyhaven.com/license).
The shader changes its colour with sun elevation and adds the sun disc.
A 1024 by 512 copy supplies the environment prefilter while the visible sky retains the full image.

## Tech

The material shader uses sRGB albedo, explicit UV gradients, a roughness-dependent specular lobe and Fresnel reflections.
The asphalt gradient is reconstructed in ground coordinates to keep the texture stable as the head rotates.
The brick shader layers vertical streaks and dirt over the courses.
The harbour water uses filtered, rotating samples from a periodic wave slope field.
Road and sidewalk wear includes repair patches, leaves, oil, grit and cracks.

Two 2048 by 2048 WebP sheets supply the small text and printed graphics on street furniture.
The [sign sheet](../public/textures/signs.webp) includes street names, posted limits, cycling plates and bin graphics.
Each [wayfinding panel](../public/textures/to360.webp) uses its own crop of the local street, park and water geometry.
The drawings are interpretations of the street graphics.
The walk symbols, countdown digits and bicycle signals use LED masks in the fragment shader, avoiding a new texture upload on each tick.
Nearby trees use branching trunks, bark grain and clusters of leaf geometry.
The pedestrian models vary their faces, clothing, gait and carried items across shared rigs.

## Key files

- [Street surfaces](../src/surfaces.ts) implement shading and atlas selection.
- [Wave slopes](../src/water.ts) supply lake normals.
- [Gooderham materials](../src/flatiron/materials.ts) add local weathering.
- [Pavement](../src/pavement.ts) places decals from [the generated atlas](../public/textures/pavement.webp).
- [The decal generator](../tools/geo-pavement.mjs) rebuilds the atlas with `node tools/geo-pavement.mjs`.
- [Street panel generator](../tools/panels.mjs) redraws the signs and maps with `node tools/panels.mjs`.
- [Signal masks](../src/crossing.ts) animate the hand, walk symbol, timer and bicycle lenses.
- [Trees](../src/trees.ts) and [pedestrians](../src/peopleModel.ts) generate local geometry and surface variation.

## Decisions and gotchas

A real business name does not imply an exact reproduction of its sign or interior.
The original texture sheets describe types of surfaces, independent of any particular Toronto address.
Keep atlas borders clear of adjacent cells, especially at distant mip levels.
Regenerate the reflection maps after changing prominent materials.

## Related

- [World model](world.md)
- [Lighting](lighting.md)
- [Navigation and testing](navigation.md)
