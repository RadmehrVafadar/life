# Navigation and testing

The same downtown route supports mouse, touch and tracked VR controllers.

## Why

Room-scale movement and artificial travel must agree about the scale of a step and the position of the viewer.
Floor tracking is especially important when turning after a few physical steps.

## How it works

In Meta Quest Browser, open the HTTPS deployment, sign in with its owner's account if prompted and select **Enter VR**.
Physical steps and head movement come from the local floor reference space.
The left stick moves relative to the direction of the headset.
Hold the left grip to move faster.
Push the right stick horizontally to snap turn by 30 degrees.
Press A to fly or land and use the right stick vertically to climb or descend.
Press B to go to the next stop.

Point either controller at open sky, hold the trigger, sweep sideways and release at the desired hour.
An in-scene clock appears during the gesture.
The same gesture on a mouse or touchscreen starts over visible sky.
Dragging across a building turns the view.

| Desktop action | Input |
| --- | --- |
| Move and accelerate | WASD and Shift |
| Look | Drag or use arrow keys |
| Capture or release mouse | Double-click or Escape |
| Fly or land | F |
| Climb or descend | E or Q |
| Change time by 15 minutes | [ or ] |
| Map | M |
| Return to the last landing | R or the compass |
| Hide or show controls | H |
| Controls and graphics | ? button |

On touchscreens, drag in the lower left to move and on the right to look.
Tap Fly for altitude controls.
The controls panel includes an exact time slider and a switch for the August 2026 Gooderham scaffolding.
Turning the scaffold back on inside a support moves a walking viewer to a nearby open position.
Sound starts muted and uses locally synthesised audio.
Enable **City sound** for footfalls, road noise and the engines and tyres of the three closest cars.
Their position, relative velocity and the direction of the listener control stereo balance, pitch and filtering.
At nearby crossings, a two-note cuckoo indicates a north-south walk phase and a descending chirp indicates east-west.
The cues follow the white walking symbol and use the [City of Toronto's accessible signal examples](https://www.toronto.ca/services-payments/streets-parking-transportation/traffic-management/traffic-signals-street-signs/types-of-traffic-signals/accessible-pedestrian-signals/) as a reference.
Actual push-button activation and installation status vary by intersection.

### Map

Press M or tap the location or map button to open a north-up view.
The amber arrow shows your heading.
The numbered stops match the seven stops on the VR controller tour.
Amber dots mark eleven more viewpoints, including Berczy Park, the Eaton Centre bridge and Kensington Market.
Drag to pan and pinch or scroll to zoom.
Use the crosshair to centre on yourself and the four corners to see the whole survey.

Search by place, street or shop name and select a result, or press Enter to preview the first match.
The list shows direct distances.
Street results use a nearby block.
Shop results list the nearest named street.
Short lists use direct lookups. A page with at least twelve shop results builds a street index that subsequent searches reuse.
When no eligible street is within 64 metres, the label uses the full survey to keep distant matches accurate.
When you visit a shop the camera faces its sign.
You can also tap a street, label or marker to preview a landing.
The pin marks the nearest available spot found by the walking collision checks.
Choose **Go here** to land or **Follow route** to keep walking with a small map and remaining distance.
Escape clears the pin before closing the map.
Open the small map to review your route, or use its close button to end guidance.

The map and routing run locally on the same survey as the 3D scene.
The router uses A* over shared street and path vertices, excludes expressways, ramps and rail, and rejects water crossings.
Distances are estimates along centrelines, with short connections to the start and end.
Buildings, curbs and street furniture can require detours.
Guidance recalculates after six metres of displacement and ends within ten metres on foot.
If there is no connected route, you can still visit a valid landing.

## Tech

Automatic graphics adapts to slower frames.
Cinematic mode uses the desktop effects when the browser supports floating-point colour targets.
Immersive mode always draws directly to stereo, starts at 0.82 framebuffer scale and requests 72 Hz when available.
It adjusts foveation when supported.
Append `?stats` to the URL for counters on the flat display.

Run these checks from the project root under Node.js 24.

```bash
npm run lint
npm test
npm run build
npm run test:e2e
```

Playwright uses installed Microsoft Edge on Windows and falls back to Chromium elsewhere.
Run `npx playwright install chromium` for the fallback.
The tests serve the production build on port 5181.
Lint the import tools separately with `uvx ruff check tools/geo.py tools/geoshops.py tools/streets.py`.

For visual review, point the capture script at a running Vite development server.

```bash
node tools/angles.mjs http://127.0.0.1:5177 .cache/front 15
node tools/angles.mjs http://127.0.0.1:5177 .cache/detail 15 --detail
node tools/angles.mjs http://127.0.0.1:5177 .cache/low 21 --low --heritage
node tools/angles.mjs http://127.0.0.1:5177 .cache/bremner 15 --low --bremner
```

The last number sets solar time in hours.
The first command captures eight headings spaced 45 degrees apart.
The second visits eight nearby details, including the cycling crossing and arcade.
The third checks performance mode with the scaffold hidden.
The fourth inspects the CN Tower landing, aquarium, visitor queue and opposite pavement in performance mode.
Each command writes the individual images and a contact sheet named `full.jpg`.

## Key files

- [Controls](../src/controls.ts) and [movement](../src/movement.ts) implement input, headset offsets and flight.
- [Sky interaction](../src/skyDrag.ts) selects a gesture based on the initial ray.
- [Map](../src/atlas.ts) handles selection and guidance, with [gestures](../src/mapView.ts) and [map drawing](../src/cartography.ts).
- [Search](../src/mapSearch.ts) combines [viewpoints](../src/destinations.ts), survey streets and shop signs.
- The [walking router](../src/routing.ts) connects pins to the street network.
- [City sound](../src/sound.ts) reads the active pedestrian signal mesh and moving vehicle poses.
- [Browser tests](../tests/tour.spec.ts) exercise navigation, street appearance, daylight, touch and stereo tracking.

## Decisions and gotchas

A local network HTTP address cannot provide the secure origin required for headset VR.
The browser tests inject the IWER Quest 3 profile into the test page only.
They check rendering and controls, including physical displacement when exiting VR.
The stereo test visits each of the seven stops with the controller and limits the combined geometry of both eyes to 550,000 triangles at each landing.
An emulator cannot determine headset frame rate, thermal behaviour or comfort.
Check these on hardware while walking past the Gooderham Building, turning near glass and moving the sun.

## Related

- [World model](world.md)
- [Lighting](lighting.md)
- [Materials](materials.md)
