# /// script
# requires-python = ">=3.13,<3.14"
# dependencies = ["numpy==2.5.5", "pyogrio==0.13.0", "shapely==2.2.0"]
# ///
"""Build WebXR geometry from City of Toronto Open Data with uv run tools/geo.py.

The origin is near Church and Front. The local plane is in metres, X east and Z
south. Each horizontal path is packed as alternating X and Z values. Polygon
rings omit the closing vertex. Paving polygons include holes after the shell.
"""

import hashlib
import json
import re
import shutil
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import median
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
import pyogrio
import shapely as shp

DATA = Path(__file__).resolve().parents[1] / "public" / "data"
CACHE = Path(tempfile.gettempdir()) / "toronto-geodata"
BOUNDS = (-2700, -2600, 1800, 1800)
AREA = shp.box(*BOUNDS)
ORIGIN = (-79.37325, 43.64885)
SCALE = (80650, -111110)
WEST, SOUTH, EAST, NORTH = (
    ORIGIN[0] + BOUNDS[0] / SCALE[0],
    ORIGIN[1] + BOUNDS[3] / SCALE[1],
    ORIGIN[0] + BOUNDS[2] / SCALE[0],
    ORIGIN[1] + BOUNDS[1] / SCALE[1],
)
SOURCES = {
    "dinesafe": "Dinesafe.csv",
    "municipal-licensing-and-standards-business-licences-and-permits": "Business licences data.csv",
    "address-points-municipal-toronto-one-address-repository": "Address Points - 4326.gpkg",
    "3d-massing": "3DMassingMultipatch_2026_WGS84.zip",
    "toronto-centreline-tcl": "Centreline - Version 2 - 4326.gpkg",
    "green-spaces": "Green Spaces - 4326.gpkg",
    "topographic-mapping-edge-of-road": "Edge of Roadway - 4326.gpkg",
    "topographic-mapping-physical-area-of-sidewalks": "Sidewalks - 4326.gpkg",
    "topographic-mapping-physical-location-of-trees": "Tree Point",
    "topographic-mapping-poles": "Poles - 4326.gpkg",
    "topographic-mapping-railway": "Railway - 4326.gpkg",
    "topographic-mapping-waterbodies-and-rivers": "Water Body - 4326.gpkg",
}
API = "https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action/package_show?id="


def download(slug):
    """Cache the large citywide source archives separately from the project."""
    listing = CACHE / f"{slug}.json"
    if not listing.exists():
        with urlopen(API + slug, timeout=60) as response:
            listing.write_text(json.dumps(json.load(response)["result"]))
    resources = json.loads(listing.read_text())["resources"]
    source = next(r for r in resources if r["name"] == SOURCES[slug])
    target = CACHE / source["url"].split("/")[-1]
    if not target.exists():
        part = target.with_suffix(".part")
        with urlopen(source["url"], timeout=180) as response, part.open("wb") as file:
            shutil.copyfileobj(response, file)
        part.replace(target)
    if target.suffix == ".zip":
        directory = CACHE / ("multipatch" if slug == "3d-massing" else "trees")
        if not directory.exists():
            with ZipFile(target) as archive:
                archive.extractall(directory)
    with target.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    return {
        "dataset": f"https://open.toronto.ca/dataset/{slug}/",
        "resource": source["url"],
        "modified": source["last_modified"],
        "sha256": digest,
    }


def sources():
    with ThreadPoolExecutor(max_workers=4) as pool:
        records = list(pool.map(download, SOURCES))
    return {
        "attribution": "Contains information licensed under the Open Government Licence – Toronto.",
        "licence": "https://open.toronto.ca/open-data-licence/",
        "origin": {"longitude": ORIGIN[0], "latitude": ORIGIN[1]},
        "metresPerDegree": {"east": SCALE[0], "north": -SCALE[1]},
        "description": "Simplified roof levels, roads, paving, green spaces, trees, street fixtures, transit tracks and water for illustration. Heights are relative to level ground. Street widths use measured cross sections or class estimates. Selected operating names from City licensing and DineSafe records are matched to municipal addresses, projected onto street-facing facades and categorized heuristically. Locations and business status are approximate.",
        "sources": records,
    }


def local(lon, lat):
    return (lon - ORIGIN[0]) * SCALE[0], (lat - ORIGIN[1]) * SCALE[1]


def read(name, *columns):
    file = CACHE / f"{name}-4326.gpkg"
    if name == "trees":
        file = next((CACHE / "trees").glob("*.shp"))
    info, _, geometry, attributes = pyogrio.raw.read(
        file, bbox=(WEST, SOUTH, EAST, NORTH), columns=list(columns)
    )
    attrs = dict(zip(info["fields"], attributes, strict=True))
    shapes = shp.transform(shp.from_wkb(geometry), local, interleaved=False)
    invalid = ~shp.is_valid(shapes)
    shapes[invalid] = shp.make_valid(shapes[invalid])
    return shp.intersection(shapes, AREA), *(attrs[c] for c in columns)


def vertices(line):
    points = shp.get_coordinates(line)
    if isinstance(line, shp.LinearRing):
        points = points[:-1]
    return points.round(1).flatten().tolist()


def polygons(shapes, tolerance, min_area=1):
    simple = shp.simplify(shapes, tolerance)
    if not np.all(shp.is_valid(simple)):
        simple = shp.make_valid(simple)
    simple = shp.set_precision(simple, 0.1)
    parts = shp.get_parts(simple)
    return parts[(shp.get_type_id(parts) == 3) & (shp.area(parts) >= min_area)]


def paving(shapes):
    return [
        [vertices(p.exterior), *(vertices(h) for h in p.interiors)]
        for p in polygons(shapes, 0.22)
    ]


def lines(shape, tolerance):
    for line in shp.get_parts(shape.simplify(tolerance)):
        if isinstance(line, shp.LineString) and line.length > 0.5:
            yield shp.set_precision(line, 0.1)


POLES = {
    "Street Light Pole": "light",
    "Pedestrian Light Pole": "pedestrian",
    "Street Light and Traffic Signal Pole": "both",
    "Traffic Signal Pole": "signal",
}


def streetscape(roads):
    (sidewalks,) = read("sidewalks")
    poles, pole_kinds = read("poles", "SUBTYPE_DESC")
    tracks, track_kinds = read("railway", "SUBTYPE_DESC")
    return {
        "roads": paving(roads),
        "sidewalks": paving(sidewalks),
        "poles": [
            [round(p.x, 1), round(p.y, 1), POLES[kind]]
            for p, kind in zip(poles, pole_kinds)
            if kind in POLES and not p.is_empty
        ],
        "streetcar": [
            vertices(line)
            for path in tracks[track_kinds == "Streetcar Track"]
            for line in lines(path, 0.1)
        ],
    }


STREETS = {
    "Expressway": ("highway", 16),
    "Expressway Ramp": ("highway", 7),
    "Major Arterial": ("major", 14),
    "Major Arterial Ramp": ("minor", 7),
    "Minor Arterial": ("minor", 12),
    "Collector": ("minor", 10),
    "Collector Ramp": ("local", 6),
    "Local": ("local", 8),
    "Access Road": ("local", 6),
    "Other": ("local", 7),
    "Laneway": ("lane", 4),
    "Major Railway": ("rail", 4),
    "Trail": ("path", 2.4),
    "Walkway": ("path", 2.4),
}


def measure_width(line, road_index, fallback):
    """Take curb-to-curb cross sections away from junction flares."""
    widths = []
    for fraction in (0.3, 0.5, 0.7):
        centre = line.interpolate(fraction, normalized=True)
        distance = line.length * fraction
        a = line.interpolate(max(0, distance - 1))
        b = line.interpolate(distance + 1)
        scale = 20 / max(0.01, a.distance(b))
        dx, dz = scale * (b.y - a.y), scale * (a.x - b.x)
        cross = shp.LineString(
            [(centre.x + dx, centre.y + dz), (centre.x - dx, centre.y - dz)]
        )
        for i in road_index.query(centre, predicate="within"):
            for cut in shp.get_parts(road_index.geometries[i].intersection(cross)):
                if cut.distance(centre) < 0.1 and 2.5 < cut.length < 35:
                    widths.append(cut.length)
    return round(median(widths), 1) if widths else fallback


def centrelines(roads, kinds):
    index = shp.STRtree(roads[kinds != "Intersection"])
    paths, names, classes = read(
        "centreline-version-2", "LINEAR_NAME_FULL", "FEATURE_CODE_DESC"
    )
    result = []
    for path, name, road_class in zip(paths, names, classes):
        if road_class not in STREETS:
            continue
        kind, fallback = STREETS[road_class]
        for line in lines(path, 0.25):
            width = (
                fallback
                if kind in {"rail", "path"}
                else measure_width(line, index, fallback)
            )
            result.append([name or "", kind, width, vertices(line)])
    return result


def write(name, payload):
    DATA.mkdir(exist_ok=True, parents=True)
    target = DATA / f"{name}.json"
    data = json.dumps(payload, separators=(",", ":"), allow_nan=False)
    target.write_text(data + "\n", encoding="utf-8")
    print(name, len(data), {k: len(v) for k, v in payload.items()}, flush=True)


def surface_mesh(wkb):
    """Read both GDAL MultiPolygonZ and triangulated irregular networks.

    GEOS understands polygon WKB, but not ISO TIN (1016) or Triangle (1017).
    TriangleZ has exactly the same layout as a one-ring, four-point PolygonZ.
    Match only the little-endian records with those headers.
    """
    tin = rb"\x01\xf8\x03\x00\x00(?=.{4}\x01\xf9\x03\x00\x00)"
    wkb = re.sub(tin, b"\x01\xee\x03\x00\x00", wkb, flags=re.DOTALL)
    triangle = b"\x01\xf9\x03\x00\x00\x01\x00\x00\x00\x04\x00\x00\x00"
    wkb = wkb.replace(triangle, b"\x01\xeb" + triangle[2:])
    # Some file-geodatabase solids (including Union Station) contain a
    # degenerate PolygonZ member with just one repeated XYZ point. Keep its
    # place in the collection as an empty polygon, preserving all real faces.
    invalid = rb"\x01\x03\x00\x00\x80\x01\x00\x00\x00\x02\x00\x00\x00(.{24})\1"
    empty = b"\x01\x03\x00\x00\x80\x00\x00\x00\x00"
    wkb = re.sub(invalid, empty, wkb, flags=re.DOTALL)
    return shp.from_wkb(wkb)


def project(x, y):
    """Inverse Web Mercator for the 3D massing geodatabase."""
    return local(np.degrees(x / 6378137), np.degrees(np.arctan(np.sinh(y / 6378137))))


def building_levels(mesh, height):
    """Approximate setbacks using the most significant projected roof faces."""
    faces = shp.get_parts(shp.get_parts(mesh))
    a = shp.area(faces)
    faces = faces[a > 0.5]
    if len(faces) == 0:
        return
    coords = shp.get_coordinates(faces, include_z=True)
    offsets = np.r_[0, shp.get_num_coordinates(faces).cumsum()[:-1]]
    top = np.maximum.reduceat(coords[:, 2], offsets)
    if not np.isfinite(height):
        height = np.ptp(coords[:, 2])
    above_ground = (
        top - np.max(shp.get_coordinates(mesh, include_z=True)[:, 2]) + height
    )
    roofs = above_ground > 2
    if not np.any(roofs):
        return
    # The source includes floor slabs, mullions and facade trim. Deduplicate
    # stacked projections, retaining the highest surface for each column.
    footprints = shp.transform(faces[roofs], project, interleaved=False)
    heights = above_ground[roofs]
    order = heights.argsort()[::-1]
    keys = np.column_stack((shp.bounds(footprints), shp.area(footprints)))
    _, indices = np.unique(keys[order].round(1), axis=0, return_index=True)
    indices = order[np.sort(indices)]
    footprints = footprints[indices]
    heights = heights[indices]
    invalid = ~shp.is_valid(footprints)
    footprints[invalid] = shp.make_valid(footprints[invalid])
    # Group coplanar faces, including triangulated roofs. A new level must
    # visibly change the silhouette and retain at least a small rooftop room.
    levels = []
    covered = shp.Polygon()
    i = 0
    while i < len(footprints):
        j = i + 1
        while j < len(footprints) and heights[i] - heights[j] < 3:
            j += 1
        outline = shp.union_all([covered, *footprints[i:j]], grid_size=0.1)
        if not outline.is_valid:
            outline = shp.make_valid(outline)
        gain = outline.area - covered.area
        if gain > max(15, covered.area * 0.12):
            levels.append((round(float(heights[i]), 1), outline))
            covered = outline
        i = j
    for level, outline in levels:
        for part in polygons(outline, 0.45, 15):
            # Ignore upper bodies already represented by another level with
            # identical footprint, such as a separate adjacent tower.
            if any(
                h > level
                and p.covers(part.representative_point())
                and p.intersection(part).area > 0.92 * part.area
                for h, p in levels
            ):
                continue
            yield [level, vertices(part.exterior)]


def buildings_for_tile(records):
    for raw, height in zip(*records):
        mesh = surface_mesh(raw)
        if mesh is None or mesh.is_empty:
            continue
        west, south, east, north = mesh.bounds
        x, z = project((west + east) / 2, (south + north) / 2)
        if not (BOUNDS[0] <= x <= BOUNDS[2] and BOUNDS[1] <= z <= BOUNDS[3]):
            continue
        yield from building_levels(mesh, height)


def buildings():
    db = next((CACHE / "multipatch").glob("*.gdb"))
    _, _, tiles, (names,) = pyogrio.raw.read(
        db, layer="Context_Tiles", columns=["Tile_Name"]
    )
    local_tiles = shp.transform(shp.from_wkb(tiles), project, interleaved=False)
    for name in names[shp.intersects(local_tiles, AREA)]:
        # OpenFileGDB reports a mixed 3D type for layers with both polygon
        # and TIN features. Declare a typed projection so OGR exposes WKB.
        query = (
            "SELECT bldheight, CAST(SHAPE AS GEOMETRY(MULTIPOLYGONZ)) AS geom "
            f"FROM Multipatch_{name}"
        )
        _, _, geometry, (heights,) = pyogrio.raw.read(
            db, sql=query, sql_dialect="OGRSQL"
        )
        yield from buildings_for_tile((geometry, heights))


def simplify_tiers(buildings):
    """Inset nested roofs to avoid coplanar facades at a shared podium."""
    # Adjacent survey tiles can both include the same cross-boundary solid.
    buildings = list(dict.fromkeys((h, tuple(r)) for h, r in buildings))
    heights = np.array([h for h, _ in buildings])
    shapes = np.array([shp.Polygon(np.reshape(r, (-1, 2))) for _, r in buildings])
    areas = shp.area(shapes)
    index = shp.STRtree(shapes)
    result = []
    for i, polygon in enumerate(shapes):
        neighbours = index.query(polygon.representative_point(), predicate="within")
        lower = neighbours[
            (heights[neighbours] < heights[i]) & (areas[neighbours] > areas[i])
        ]
        if len(lower):
            if areas[i] < 50 or areas[i] < max(areas[lower]) * 0.025:
                continue
            # Recess upper levels even along the edges where they meet a
            # podium. The runtime extrudes these rings up from street level.
            polygon = polygon.buffer(-0.23 * len(lower), join_style="mitre")
        elif areas[i] < 20:
            continue
        for part in polygons(polygon, 0.6, 15):
            result.append([float(heights[i]), vertices(part.exterior)])
    return result


def ground():
    green, classes = read("green-spaces", "AREA_CLASS")
    green = green[~np.isin(classes, ["Building Grounds", "Civic Centre Square"])]
    (water,) = read("water-body")
    trees, heights = read("trees", "DERIVED_HE")
    return {
        "bounds": BOUNDS,
        "parks": [vertices(p.exterior) for p in polygons(green, 0.5, 15)],
        "water": [
            vertices(p.exterior) for p in polygons(shp.union_all(water), 0.6, 15)
        ],
        "trees": [
            [round(p.x, 1), round(p.y, 1), round(float(h), 1)]
            for p, h in zip(trees, heights)
            if not p.is_empty and 2 <= h <= 40
        ],
    }


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    write("sources", sources())
    edges, kinds = read("edge-of-roadway", "SUBTYPE_DESC")
    write("paving", streetscape(edges))
    write(
        "city",
        {
            **ground(),
            "roads": centrelines(edges, kinds),
            "buildings": simplify_tiers(list(buildings())),
        },
    )
