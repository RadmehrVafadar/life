# World model

The tour places procedural buildings, transport and street furniture on a local map of downtown Toronto.

## Why

At walking speed a doorway, curb cut or crosswalk that is a few metres out of place is conspicuous.
Using the same surveyed positions for drawing and navigation keeps the visible buildings aligned with collisions.

## How it works

The origin is 43.64885° N, 79.37325° W near Front and Church.
Every unit is a metre, +X points east, +Z points south and +Y is up.
The 4,500 by 4,400 metre survey includes water.
It contains 10,981 building and roof contours, 4,619 street and path segments, 18,982 trees and 15,277 pole records.
A stepped tower can contribute many contours.

The import preserves sidewalk holes and simplifies roof levels.
Road surfaces, kerbs, lines and streetcar rail pairs have separate elevations.
The distant skyline, lower blocks and fine details have different visibility distances.
Local geometry builds incrementally during walks.
The map draws directly from these same layers and can open the corresponding position in Street View.

The business file has 2,412 operating names matched to public addresses.
Each name competes for space on a nearby exterior wall.
The renderer discards ambiguous matches and duplicates and defers to hand-built shopfronts at selected addresses.
The result is a snapshot with approximations in tenant status, sign position and window contents.

## Tech

The survey import uses Python, pyogrio, Shapely and NumPy through uv.
From the repository root, run `uv run tools/geo.py` followed by `uv run tools/geoshops.py`.
The scripts cache downloads under the operating system's temporary directory in `toronto-geodata`.
The checked-in data lets the site run without a mapping API key or live tile server.

## Key files

- [Survey sources](../public/data/sources.json) lists provider URLs, timestamps, digests and licence information.
- [Geographic math](../src/geo.ts) defines placement, point tests, movement and landing coordinates.
- [District builder](../src/city.ts) combines the survey, landmark models and distance limits.
- [Shop fronts](../src/shops.ts) assigns business names to exterior walls.
- [Traffic](../src/transit.ts) and [people](../src/people.ts) simulate streetcars, parked cars and sidewalk walkers.

## Decisions and gotchas

The detailed area is centred on the Gooderham Building.
The [September 2021 Wellington view](https://www.google.com/maps/@43.6484625,-79.3745594,82a,82y,125h,103t/data=!3m8!1e1!3m6!1sY6ewXHMii3haVdODWbpK_A!2e0!5s20210901T000000) shows the entrance and intact steps obscured by later scaffolding.
The [2026 intersection](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6485094,-79.3736148&heading=258&pitch=0&fov=88) informed the pole sleeves, utility covers, paving, concrete bench and signage.
The [Front Street shopfronts](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6481147,-79.3743666&heading=178&pitch=14&fov=90) informed the sash windows, pilasters and blade signs.
The [Berczy Park design](https://ccxa.ca/en/projects/berczy-park/) informed the fountain, dogs and cat.
Street View served as a visual reference only.
The tour does not ship its panoramas, textures or meshes.

At Harbourfront, the [2025 site plan](https://harbourfrontcentre.com/wp-content/uploads/2025/10/Fall_2025_hc_site_map_v1.0.0.pdf) and [marine facilities](https://harbourfrontcentre.com/program/harbourfront-centre-marine/) locate Marina Four, the Concert Stage and Queens Harbour.
The Simcoe WaveDeck uses the [Waterfront Toronto description](https://www.waterfrontoronto.ca/our-projects/wavedecks) and [William Yiu's photographs](https://www.tclf.org/landscapes/simcoe-wavedeck).
The [Amsterdam Bridge](https://createto.ca/news/toronto-celebrates-reopening-of-amsterdam-bridge-at-harbourfront-centre) is visible from the promenade.
The boats and landscaping are representative, and the raised terraces and bridge are scenery.

The city is a reconstruction across different dates.
Terrain is level, building interiors are staged behind glass, and many façades, trees, traffic patterns and small details are procedural approximations.
There is no citywide survey of damage, renovations or transient street conditions.

Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/).
Civic building footprints and orientations also use [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Related

- [Lighting](lighting.md)
- [Materials](materials.md)
- [Navigation and testing](navigation.md)
