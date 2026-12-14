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
| Reset at selected stop | R or the compass |
| Hide or show controls | H |
| Controls and graphics | ? button |

On touchscreens, drag in the lower left to move and on the right to look.
Tap Fly for altitude controls.
The map supports panning, zooming, seven stops and street selection.
The controls panel includes an exact time slider.
Sound starts muted and uses locally synthesised audio.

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
Lint the import tools separately with `uvx ruff check tools/geo.py tools/geoshops.py`.

## Key files

- [Controls](../src/controls.ts) and [movement](../src/movement.ts) implement input, headset offsets and flight.
- [Sky interaction](../src/skyDrag.ts) selects a gesture based on the initial ray.
- [Map](../src/atlas.ts) draws survey geometry and landing controls.
- [Browser tests](../tests/tour.spec.ts) exercise navigation, street appearance, daylight, touch and stereo tracking.

## Decisions and gotchas

A local network HTTP address cannot provide the secure origin required for headset VR.
The browser tests inject the IWER Quest 3 profile into the test page only.
They check rendering and controls, including physical displacement when exiting VR.
An emulator cannot determine headset frame rate, thermal behaviour or comfort.
Check these on hardware while walking past the Gooderham Building, turning near glass and moving the sun.

## Related

- [World model](world.md)
- [Lighting](lighting.md)
- [Materials](materials.md)
