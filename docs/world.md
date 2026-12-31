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
The wall index covers only cells containing a business and shares each wall across cells within the seven-metre search radius.
The renderer discards ambiguous matches and duplicates and defers to hand-built shopfronts at selected addresses.
The current match assigns 2,208 signs, with a separate shop window for each occupied bay.
Unassigned gaps and walls use masonry, transoms and entrance glazing.
The result is a snapshot with approximations in tenant status, sign position and window contents.

### Street inventory

Nine additional [Toronto Open Data layers](../public/data/street-sources.json) supply the locations below.
Counts describe the imported features after filtering to the tour area, removing conflicts and adjusting some placements to nearby kerbs.

| Feature | Records |
| --- | ---: |
| Bicycle parking | 7,986 |
| Fire hydrants | 2,088 |
| Litter bins | 1,473 |
| Cycling segments | 671 |
| Transit shelters | 340 |
| Wayfinding pillars | 204 |
| Poster columns | 203 |
| Benches | 135 |
| Publication racks | 44 |

Street names are assigned to 1,471 candidate positions using road geometry and nearby poles.
Custom signal posts take precedence at King and Bay.
The [speed layer](../public/data/speeds.json) derives 1,155 illustrative placements from OpenStreetMap `maxspeed` values in the [BBBike Toronto extract](https://download.bbbike.org/osm/bbbike/Toronto/).
The pole locations, direction of the signs and road matches are estimates.
Parked bicycles, bags, boxes, posters and wear are generated details.
The scene loads nearby objects in batches so each additional rack or hydrant does not require another draw call.

### Street life

The vehicle simulation uses 120 paths spanning 38.37 km, including 110 intermediate stopping points.
The lane fitter checks road edges, tracks, parking, bicycle infrastructure and existing routes.
Cars accelerate and brake on a repeating 44-second signal cycle.
Pedestrian groups wait at crossings, queue at shops, talk, visit the waterfront and walk across the square.
The visible crowd is limited to 50 people in performance mode and 62 in the full scene.
Traffic, crowds and walk signals are scripted simulations with possible overlaps.

## Tech

The survey import uses Python, pyogrio, Shapely and NumPy through uv.
To refresh the checked-in files, run these commands from the repository root in order.

```bash
uv run tools/geo.py
uv run tools/geoshops.py
uv run tools/streets.py
node tools/panels.mjs
node tools/traffic.mjs
```

The scripts cache downloads under the operating system's temporary directory in `toronto-geodata`.
The checked-in data lets the site run without a mapping API key or live tile server.

## Key files

- [Survey sources](../public/data/sources.json) lists provider URLs, timestamps, digests and licence information.
- [Geographic math](../src/geo.ts) defines placement, point tests, movement and landing coordinates.
- [District builder](../src/city.ts) combines the survey, landmark models and distance limits.
- [Shop fronts](../src/shops.ts) assigns business names to exterior walls.
- [Street inventories](../tools/streets.py), [furniture](../src/furniture.ts) and [cycle lanes](../src/cycling.ts) place the street details.
- [Front and Church](../src/corner.ts), [the median](../src/median.ts), [east storefronts](../src/east.ts) and [the Esplanade arcade](../src/esplanade.ts) add site-specific geometry.
- [The aquarium](../src/aquarium.ts), [Bremner gardens](../src/bremner.ts) and [forecourt](../src/forecourt.ts) line the approach to the tower.
- [The Eaton Centre bridge](../src/queen.ts) spans Queen Street West above the streetcar tracks.
- [Sankofa Square](../src/sankofa.ts) places illuminated signs at Yonge and Dundas.
- [Transit](../src/transit.ts), [traffic](../src/traffic.ts), [people](../src/people.ts) and [visitors](../src/visitors.ts) animate the streets and public spaces.

## Decisions and gotchas

The detailed area is centred on the Gooderham Building.
The [September 2021 Wellington view](https://www.google.com/maps/@43.6484625,-79.3745594,82a,82y,125h,103t/data=!3m8!1e1!3m6!1sY6ewXHMii3haVdODWbpK_A!2e0!5s20210901T000000) shows the entrance and intact steps obscured by later scaffolding.
The [2026 intersection](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6485094,-79.3736148&heading=258&pitch=0&fov=88) informed the pole sleeves, utility covers, paving, concrete bench and signage.
The default view includes the green safety mesh, steel framing and pedestrian passage seen in August 2026.
The controls can reveal the earlier brickwork by hiding the scaffolding and disabling its obstacles.
The [view across the median](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6485094,-79.3736148&heading=33&pitch=1&fov=86), [HOTHOUSE](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6487083,-79.3735549&heading=349&pitch=11&fov=83), [Mofer](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6485094,-79.3736148&heading=152&pitch=5&fov=87) and [Rexall](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6483249,-79.3738239&heading=206&pitch=17&fov=90) informed the other sides of the junction.
The sculpture by the bench is an interpretation of a [painted beaver from the 2026 installation](https://toronto.citynews.ca/2026/06/09/beaver-sculptures-welcome-tourists-in-downtown-toronto-ahead-of-world-cup/).
At [The Esplanade](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6474438,-79.3728947&heading=61&pitch=-14&fov=77), the April 2026 references show a protected two-way track, a bicycle crossing and orange staging.
Two upper contours of 1 Church Street project over the sidewalk, so [the arcade](../src/arcade.ts) uses a recessed ground footprint shared by the walker and light baker.
The [Union Station forecourt](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6455993,-79.3809227&heading=164&pitch=17&fov=90) includes an interpretation of the seasonal banners and stalls.
The temporary delivery truck and barricades are omitted to keep the approach open.
The [Front Street shopfronts](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.6481147,-79.3743666&heading=178&pitch=14&fov=90) informed the sash windows, pilasters and blade signs.
The [Berczy Park design](https://ccxa.ca/en/projects/berczy-park/) informed the fountain, dogs and cat.

The Rudy Adlaf Bridge follows the [centreline](https://www.openstreetmap.org/way/34587373) and [envelope](https://www.openstreetmap.org/way/951764160) over Queen Street, with the ends extended to meet the modelled façades.
The changing shape of the bronze ribs and glass panels follows [WilkinsonEyre](https://wilkinsoneyre.com/projects/eaton-centre-bridge) and [Zeidler](https://zeidler.com/projects/cf-toronto-eaton-centre-bridge/).
The night lighting takes cues from [Mulvey & Banani](https://www.mbii.com/insights-and-projects/projects/Toronto-Eaton-Centre-Pedestrian-Bridge-).
The bridge is scenery and has no walkable interior.

The screens around [Sankofa Square](https://www.sankofasquare.ca/about-us) use original poster art drawn on a shared canvas.
The [Atrium signage drawings](https://www.toronto.ca/legdocs/mmis/2025/sb/bgrd/backgroundfile-253533.pdf#page=11) and [corner photographs](https://www.rogerssportsandmedia.com/wp-content/uploads/2024/11/RSM-OOH-Media-Kit-Templafy.pdf#page=14) informed the tower supports and curved displays.
The subway sign uses the [TMU Station](https://www.ttc.ca/subway-stations/TMU-station) name.
Display sizes, placement and advertising are interpretations.
The screens respond to daylight but do not contribute to the baked lighting.

The CN Tower stop places the viewer on the south sidewalk of [Bremner Boulevard](https://www.google.com/maps/@?api=1&map_action=pano&pano=R5r_p3GFwXmV_T-p4_mWXA&viewpoint=43.6421652,-79.3852857&heading=297&pitch=5&fov=88).
Three roof contours of Ripley's Aquarium give way to a folded shell and glazed lobby, informed by the [architect's photographs](https://bharchitects.com/en/project/ripley-aquarium-canada/), a [city site plan](https://www.toronto.ca/legdocs/mmis/2010/te/bgrd/backgroundfile-32554.pdf) and the [August 2026 entrance view](https://www.google.com/maps/@?api=1&map_action=pano&pano=nwfhFMaeYi2cLerFz5YLbQ&viewpoint=43.6417531,-79.386578&heading=15&pitch=6&fov=90).
Visitors can approach the entrance but cannot climb the stairs or enter.
Nineteen planters follow gaps in the sidewalk survey, with 34 trees placed to keep the tower visible.
Eight surveyed poles carry globe lamps and flower baskets.
The parked bus, BeaverTails trailer, lettering, clothing, queue, tree sizes and service road are interpretations of temporary or partially visible features.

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
