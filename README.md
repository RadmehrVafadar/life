# Toronto Street Level

Walk downtown Toronto in a browser, fly above the skyline or step into the city in WebXR.

![Looking west at the Gooderham Building in the late afternoon](docs/images/front.jpg)

## Features

- Explore a 4.5 by 4.4 km survey of downtown, including part of Lake Ontario.
- Choose from 18 viewpoints, find streets and shops, and follow a walking route on the map.
- Follow the bicycle markings along The Esplanade, find the painted beaver outside the Flatiron and listen for the walk signal at Church.
- Drag open sky horizontally to move through sunrise, afternoon, twilight and night.
- Use keyboard, touch or tracked VR controllers to walk and fly at a scale of one metre per world unit.
- See precomputed diffuse light, moving shadows, illuminated shop windows and reflections.

## Quick start

Use Node.js 24 and a browser with WebGL 2.
The map, materials, lighting and reflection captures are included.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite.
Use WASD and drag to look around, F for flight and M for the map.
Try searching for **Eaton Centre Bridge** and choose **Follow route** or **Go here**.
For VR, serve the build over HTTPS and select **Enter VR** in Meta Quest Browser.

The most detailed reconstruction is around the Gooderham Building.
Open **?** and clear **Gooderham scaffolding** to uncover the red brick turret behind the August 2026 restoration work.
Street features combine different reference dates and procedural interpretation.
See [eight directions at Front and Church](docs/images/front-360.jpg), [street details](docs/images/details.jpg) and [the approach to the CN Tower](docs/images/bremner.jpg) captured in the tour.

![Night lighting on Front Street](docs/images/night.jpg)

## Docs

- [Controls, graphics settings and tests](docs/navigation.md)
- [City survey, sources and accuracy](docs/world.md)
- [Lighting and offline bake](docs/lighting.md)
- [Materials and texture prompts](docs/materials.md)

Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/) and data from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
