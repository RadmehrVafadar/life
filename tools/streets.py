# /// script
# requires-python = ">=3.13,<3.14"
# dependencies = ["numpy==2.5.5", "pyogrio==0.13.0", "shapely==2.2.0", "osmium==4.4.0"]
# ///
"""Join civic street inventories to surveyed pavement and derive local signs.

Rebuild with uv run tools/streets.py after the base survey. The local coordinate
frame is shared with geo.py. An angle is the heading of an object's right edge
in the XZ plane. The front normal is (-sin(a), cos(a)).
"""

import hashlib
import json
import math
import shutil
from concurrent.futures import ThreadPoolExecutor
from itertools import pairwise
from urllib.request import urlopen

import osmium
import shapely as s
from geo import API, AREA, CACHE, DATA, ORIGIN, SCALE, SOURCES, download

FURNITURE = {
    "hydrants": "fire-hydrants",
    "litter": "street-furniture-litter-receptacle",
    "benches": "street-furniture-bench",
    "rings": "street-furniture-bicycle-parking",
    "pillars": "street-furniture-information-pillar-wayfinding-structure",
    "shelters": "street-furniture-transit-shelter",
    "news": "street-furniture-publication-structure",
    "posters": "street-furniture-poster-structure",
    "cycling": "cycling-network",
}
PBF = "https://download.bbbike.org/osm/bbbike/Toronto/Toronto.osm.pbf"


def resource(slug):
    listing = CACHE / f"{slug}.json"
    if not listing.exists():
        with urlopen(API + slug, timeout=60) as response:
            listing.write_text(json.dumps(json.load(response)["result"]))
    resources = json.loads(listing.read_text())["resources"]
    SOURCES[slug] = next(
        r["name"] for r in resources if r["name"].endswith("4326.geojson")
    )
    return download(slug)


def convert(x, y, *_):
    return ((x - ORIGIN[0]) * SCALE[0], (y - ORIGIN[1]) * SCALE[1])


def points(a):
    return list(zip(a[::2], a[1::2]))


def angle(segment):
    (x, z), (a, b) = segment.coords
    return math.atan2(b - z, a - x)


def pack(p, a, *extra):
    return [round(p.x, 2), round(p.y, 2), round(math.remainder(a, math.tau), 3), *extra]


class Streets:
    def __init__(self, city, paving):
        self.lines = []
        self.names = []
        self.width = []
        for name, kind, w, line in city["roads"]:
            if kind not in {"local", "minor", "major"} or not name:
                continue
            for a, b in pairwise(points(line)):
                if a == b:
                    continue
                self.lines.append(s.LineString([a, b]))
                self.names.append(name)
                self.width.append(w)
        self.index = s.STRtree(self.lines)
        self.carriageway = s.STRtree(
            [
                s.Polygon(points(p[0]), [points(r) for r in p[1:]])
                for p in paving["roads"]
            ]
        )
        self.buildings = s.STRtree(
            [s.Polygon(points(r)) for h, r in city["buildings"] if h > 2]
        )
        self.poles = paving["poles"]

    def nearest(self, p):
        i = self.index.nearest(p)
        line = self.lines[i]
        a = angle(line)
        t = line.interpolate(line.project(p))
        if (t.y - p.y) * math.cos(a) < (t.x - p.x) * math.sin(a):
            a += math.pi
        return a, i

    def in_road(self, p):
        return len(self.carriageway.query(p, predicate="within")) > 0

    def items(self, features, kind):
        # Avoid doubling hand-built objects in the heritage block.
        known = {
            "hydrants": [(-59.93, 39.07), (-59.6, 17.84)],
            "rings": [
                (-67.19, 51.56),
                (-69.39, 53.19),
                (-83.12, 64.86),
                (-39.15, 81.45),
                (-38.64, 83.09),
                (-38.11, 84.87),
                (-41.5, 74.44),
            ],
            "benches": [(-74.5, 56.99), (-97.38, 74.37), (-37.4, 33.92)],
        }
        out = []
        for f in features:
            if (
                not f["geometry"]
                or f["properties"].get("STATUS", "Existing") != "Existing"
            ):
                continue
            for coords in f["geometry"]["coordinates"]:
                x, z = convert(*coords)
                if not s.contains_xy(AREA, x, z):
                    continue
                if any(math.hypot(a - x, b - z) < 1.9 for a, b in known.get(kind, [])):
                    continue
                p = s.Point(x, z)
                if len(self.buildings.query(p, predicate="within")):
                    continue
                if self.in_road(p):
                    # A few inventory pins fall on the asphalt due to layer offsets.
                    # Slide to a nearby kerb if possible. Reject larger mismatches.
                    poly = self.carriageway.geometries[self.carriageway.nearest(p)]
                    t = poly.boundary
                    curb = t.interpolate(t.project(p))
                    d = p.distance(curb)
                    if d > 2.8 or d < 0.001:
                        continue
                    p = s.Point(
                        curb.x + (curb.x - x) * 0.42 / d,
                        curb.y + (curb.y - z) * 0.42 / d,
                    )
                    if self.in_road(p) or len(
                        self.buildings.query(p, predicate="within")
                    ):
                        continue
                a, i = self.nearest(p)
                out.append(
                    pack(
                        p,
                        a,
                        *([self.names[i]] if kind in ("pillars", "shelters") else []),
                    )
                )
        return sorted(out)

    def blades(self):
        out = []
        for x, z, k in self.poles:
            if k not in ("signal", "both") or (-66 < x < -24 and 8 < z < 66):
                continue
            p = s.Point(x, z)
            a, i = self.nearest(p)
            # Choose a named street on a crossing bearing. Sign is parallel to
            # that street so it is legible on the approach from the other road.
            ids = self.index.query(p, predicate="dwithin", distance=20)
            candidates = [
                j
                for j in ids
                if self.names[j] != self.names[i]
                and abs(math.sin(angle(self.lines[j]) - a)) > 0.68
            ]
            if not candidates:
                continue
            j = min(candidates, key=lambda j: p.distance(self.lines[j]))
            t = angle(self.lines[j])
            if math.sin(a - t) > 0:
                t += math.pi
            if any(
                name == self.names[j] and math.hypot(u - x, v - z) < 14
                for u, v, _, name in out[-50:]
            ):
                continue
            out.append(pack(p, t, self.names[j]))
        return out

    def routes(self, features):
        lanes = []
        for f in features:
            prop = f["properties"]
            kind = prop["INFRA_HIGHORDER"]
            if not any(t in kind for t in ("Bike Lane", "Cycle Track", "Sharrows")):
                continue
            for ls in f["geometry"]["coordinates"]:
                route = s.LineString([convert(*u) for u in ls]).intersection(AREA)
                for part in s.get_parts(route):
                    if part.length < 6:
                        continue
                    for a, b in pairwise(part.simplify(0.32).coords):
                        line = s.LineString([a, b])
                        p = line.interpolate(0.5, normalized=True)
                        _, i = self.nearest(p)
                        if p.distance(self.lines[i]) > 11:
                            continue
                        # Store which lanes exist, with the right side of a
                        # forward-directed segment first. Contraflow is single.
                        mode = (
                            "shared"
                            if "Sharrows" in kind
                            else "double"
                            if "Bi-Directional" in kind
                            else "single"
                            if "Contraflow" in kind
                            or not prop["INFRA_LOWORDER"].strip()
                            else "buffer"
                            if "Track" in kind or "Buffered" in kind
                            else "both"
                        )
                        if mode == "single" and prop["DIR_LOWORDER"] in (
                            "Eastbound",
                            "Northbound",
                        ):
                            a, b = b, a
                        lanes.append(
                            [
                                *(round(v, 2) for v in (*a, *b)),
                                round(self.width[i] / 2, 2),
                                mode,
                            ]
                        )
        return lanes


def speed_signs(streets):
    target = CACHE / "Toronto.osm.pbf"
    if not target.exists():
        part = target.with_suffix(".part")
        with urlopen(PBF, timeout=180) as resp, part.open("wb") as f:
            shutil.copyfileobj(resp, f)
        part.replace(target)
    roads = []
    limits = []
    osm = (
        osmium.FileProcessor(target)
        .with_locations()
        .with_filter(osmium.filter.KeyFilter("maxspeed"))
    )
    for way in osm:
        if not way.is_way() or way.tags.get("highway") not in (
            "primary",
            "secondary",
            "tertiary",
            "unclassified",
            "residential",
            "living_street",
        ):
            continue
        limit = way.tags["maxspeed"]
        if limit not in ("20", "30", "40", "50", "60"):
            continue
        xy = [convert(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        if len(xy) < 2 or not any(s.contains_xy(AREA, x, y) for x, y in xy):
            continue
        for a, b in pairwise(xy):
            if a == b:
                continue
            roads.append(s.LineString([a, b]))
            limits.append(
                (int(limit), way.tags.get("oneway") == "yes", way.tags.get("name", ""))
            )
    if not roads:
        raise ValueError("No posted speeds in the Toronto extract")
    tree = s.STRtree(roads)
    out = []
    for x, z, k in streets.poles:
        if k != "light" or (-80 < x < 30 and 0 < z < 80):
            continue
        p = s.Point(x, z)
        i = tree.nearest(p)
        l = roads[i]
        if not (3.2 < l.distance(p) < 13):
            continue
        a = angle(l)
        foot = l.interpolate(l.project(p))
        if l.project(p) in (0, l.length):
            continue
        is_right = (z - foot.y) * math.cos(a) > (x - foot.x) * math.sin(a)
        speed, oneway, name = limits[i]
        if oneway and not is_right:
            continue
        if not is_right:
            a += math.pi
        if any(
            math.hypot(x - u, z - v) < (115 if name == n else 38)
            for u, v, _, _, n in out[-250:]
        ):
            continue
        out.append(pack(p, a + math.pi / 2, speed, name))
    with target.open("rb") as f:
        sha = hashlib.file_digest(f, "sha256").hexdigest()
    return {
        "attribution": "© OpenStreetMap contributors, ODbL 1.0",
        "licence": "https://www.openstreetmap.org/copyright",
        "resource": PBF,
        "sha256": sha,
        "description": "Speed values from maxspeed on nearby roads. Matching and pole positions are illustrative.",
        "signs": out,
    }


def main():
    CACHE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        resources = list(pool.map(resource, FURNITURE.values()))
    streets = Streets(
        json.loads((DATA / "city.json").read_bytes()),
        json.loads((DATA / "paving.json").read_bytes()),
    )
    out = {}
    for name, r in zip(FURNITURE, resources):
        source = CACHE / r["resource"].split("/")[-1]
        features = json.loads(source.read_bytes())["features"]
        out[name] = (
            streets.routes(features)
            if name == "cycling"
            else streets.items(features, name)
        )
        print(name, len(out[name]), flush=True)
    out["blades"] = streets.blades()
    print("blades", len(out["blades"]))
    (DATA / "streets.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )
    (DATA / "street-sources.json").write_text(
        json.dumps(
            {
                "attribution": "Contains information licensed under the Open Government Licence – Toronto.",
                "licence": "https://open.toronto.ca/open-data-licence/",
                "sources": resources,
            },
            indent=2,
        ),
        encoding="utf8",
    )
    speeds = speed_signs(streets)
    print("maximum", len(speeds["signs"]))
    (DATA / "speeds.json").write_text(
        json.dumps(speeds, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )


if __name__ == "__main__":
    main()
