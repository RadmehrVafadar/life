# /// script
# requires-python = ">=3.13,<3.14"
# dependencies = ["numpy==2.5.5", "pyogrio==0.13.0", "shapely==2.2.0"]
# ///
"""Regenerate the storefront data with uv run tools/geoshops.py.

Only public operating names, inferred business categories and an approximate
point on the building exterior are exported. No licence holder data, licence
IDs, phone numbers or inspection outcomes are shipped.
"""

import csv
import json
import re
from collections import defaultdict

import numpy as np
import shapely as shp
from geo import CACHE, DATA, local, read, sources, write
from shapely.ops import nearest_points

LICENCES = {
    "EATING OR DRINKING ESTABLISHMENT": "restaurant",
    "TAKE-OUT OR RETAIL FOOD ESTABLISHMENT": "restaurant",
    "EXPANDED EATING/DRINKING ESTABLISHMENT": "restaurant",
    "PERSONAL SERVICES SETTINGS": "salon",
    "SECOND-HAND SHOP": "shop",
    "PRECIOUS METAL SHOP": "shop",
    "LAUNDRY PREMISES": "shop",
    "AMUSEMENT ESTABLISHMENT": "shop",
    "ENTERTAINMENT ESTABLISHMENT/NIGHTCLUB": "bar",
    "ENTERTAINMENT PLACE OF ASSEMBLY": "shop",
    "PAWN SHOP": "shop",
    "SIDEWALK CAFE": "restaurant",
    "CURB LANE CAFE": "restaurant",
}

EXCLUDED = re.compile(
    r"\b(?:HOSPITAL|CENTRE FOR|HEALTH CENTRE|RESIDENCE|STUDENT|SCHOOL|DAY CARE|DAYCARE|"
    r"CHILDREN|CHILD CARE|PROGRAM|CHURCH OF|CHURCH HALL|TORONTO DISTRICT|UNIVERSITY|"
    r"COLLEGE OF|CONFERENCE|PRESCHOOL|NURSERY|CHILDCARE|SHELTER|FOOD BANK|CATERING|"
    r"SERVICES|STAFF|CANTEEN|CAFETERIA|CAMPUS|SUITE|EVENTS|KIOSK|CONCESSION|CART|"
    r"LOADING|CATERERS|CATERER|CATERING|BUFFET LINE|CLINIC|EMPLOYEE|WAREHOUSE|"
    r"CLUB LEVEL|PRODUCTION|PREP KITCHEN|COMMISSARY|PRIVATE|CONCOURSE|PARTNERSHIP|"
    r"TORONTO ISLAND|SUPPORT|FOOD COURT|GAME ROOM|VENDING|FOOD TRUCK|YOUTH CENTRE|"
    r"COMMUNITY|GENERAL STORE ROOM|CHILD DEVELOPMENT|NUTRITION|MOBILE|PREMISES|"
    r"COMPASS GROUP|ARAMARK|CHARTWELLS|LEARNING CENTRE|UNITED CHURCH|YMCA|KIDS|"
    r"EARLY LEARNING|FOOD SERVICE|FOOD HALL|FLOOR|FOUNDATION|CULTURAL|REHAB|"
    r"TEST KITCHEN|RECREATION|HOLDINGS|SENIORS|CANADA INC|HOSPITALITY|INCORPORATED)\b"
)
NON_STREET = re.compile(
    r"\b(?:KIOSK|CONCOURSE|STALL|PATH|PARKING LEVEL|MALL|BASEMENT|BSMT|LOWER|MEZZ|UPPER|"
    r"[2-9]\d*(?:ST|ND|RD|TH)\s*(?:FL|FLOOR)|FL(?:R|OOR)?[ -]?[2-9]\d*|"
    r"UNIT[- ][2-9]\d\d+)\b|#[2-9]\d\d+"
)


def key(text):
    return " ".join(text.upper().replace(".", "").strip().split())


def clean(name):
    name = key(name).replace("/S ", "'S ").strip("- ")
    if (
        not name
        or name == "NONE"
        or EXCLUDED.search(name)
        or re.search(r"\d{6,}|\b000\w*\b", name)
    ):
        return ""
    name = re.sub(
        r"(?:\s*#\s*\d+[A-Z]?|\s+(?:#\s*\w+|NO \d+|INC|CORP|LTD|LIMITED|CO LTD|CORPORATION|\(\d+\)))$",
        "",
        name,
    )
    name = re.sub(r"\s*#\s*\d+$", "", name)
    name = re.sub(r"\s*\((?:TORONTO|DOWNTOWN|[A-Z ]+ LOCATION)\)$", "", name)
    if len(name) < 2 or len(name) > 39 or not re.search("[A-Z]", name):
        return ""
    if "FLATIRON" in name and "FIRKIN" in name:
        return "Flatiron & Firkin"
    if re.match(r"^TIM HORTON", name):
        return "Tim Hortons"
    if re.match(r"^STARBUCKS", name):
        return "Starbucks"
    if re.match(r"^MCDONALD", name):
        return "McDonald's"
    if re.match(r"^SHOPPERS DRUG MART", name):
        return "Shoppers Drug Mart"
    if re.match(r"^A *& *W\b", name):
        return "A&W"
    if re.match(r"^REXALL", name):
        return "Rexall"
    if name.startswith("INS MARKET"):
        return "INS Market"
    if name == "AU PAIN DORE":
        return "Au Pain Doré"
    if name == "THE WORKS GOURMET BURGER BISTRO":
        return "The Works"
    if name == "CC LOUNGE":
        return "C.C. Lounge"
    if name == "WILDTHRIFT":
        # https://www.wildlifethriftstore.com/toronto
        return "Wildlife Thrift Store"
    if name.startswith("DUKE'S REFRESHER"):
        return "Duke's Refresher"
    return " ".join(
        w
        if w
        in {
            "KFC",
            "LCBO",
            "RC",
            "BBQ",
            "RBC",
            "TD",
            "CIBC",
            "BMO",
            "GNC",
            "UFO",
            "BHC",
            "VIP",
            "H&M",
            "P&L",
            "A&W",
        }
        else w.title().replace("'S", "'s").replace("'T", "'t").replace("C'Est", "C'est")
        for w in name.split()
    )


def category(name, default):
    value = name.upper()
    if value == "DUKE'S REFRESHER":
        return "bar"
    if value == "MARKET STREET CATCH":
        return "restaurant"
    if re.search(r"\b(HOTEL|SUITES|SHANGRI-LA)\b", value):
        return "hotel"
    if re.search(r"PHARM|REXALL|DRUG MART|DRUGS", value):
        return "pharmacy"
    if re.search(
        r"SUPERMARKET|GROCERY|GROCERS|CONVENIENCE|VARIETY|MARKET|MART\b|^METRO\b|LOBLAW|NO FRILLS|LCBO|7-ELEVEN|CIRCLE K",
        value,
    ):
        return "market"
    if re.search(
        r"BAKERY|COFFEE|ESPRESSO|CAFE|CAFÉ|ICE CREAM|TIM HORTONS|STARBUCKS|BUBBLE TEA|GELATO|PATISSERIE|PAIN DOR|TEA HOUSE",
        value,
    ):
        return "cafe"
    if re.search(
        r"\b(BAR|BEER|TAVERN|BREWERY|PUB|LOUNGE|BREWING|BILLIARDS|NIGHTCLUB|FIRKIN)\b|C'EST WHAT",
        value,
    ):
        return "bar"
    if re.search(r"CINEMA|THEATRE|CLEANERS", value):
        return "shop"
    return default


def addresses():
    points, names, streets, classes = read(
        "address-points", "ADDRESS_FULL", "LINEAR_NAME_FULL", "ADDRESS_CLASS_DESC"
    )
    result = {}
    for point, name, street, kind in zip(points, names, streets, classes):
        if point.is_empty or not name:
            continue
        name = key(name)
        if kind == "Structure Entrance" or name not in result:
            result[name] = (point, key(street))
    return result


def candidates(locations):
    active = defaultdict(list)
    with (CACHE / "business-licences-data.csv").open(
        encoding="utf-8-sig", newline=""
    ) as file:
        for r in csv.DictReader(file):
            if r["Cancel Date"] or r["Category"] not in LICENCES:
                continue
            street, _, unit = key(r["Licence Address Line 1"]).partition(",")
            if street not in locations or NON_STREET.search(unit):
                continue
            name = clean(r["Operating Name"])
            # The licence for Pilot at Union Station lists Front East.
            # https://pilotcoffeeroasters.com/pages/union-station-cafe
            # DineSafe correctly lists Mofer at the east-side address.
            if street == "65 FRONT ST E" and name == "Pilot Coffee Roasters":
                continue
            if name:
                score = 3 if not unit else 2
                active[street].append(
                    (score, r["Issued"], name, LICENCES[r["Category"]])
                )
    # The latest inspection at a given establishment supersedes earlier rows.
    latest = {}
    with (CACHE / "dinesafe.csv").open(encoding="utf-8-sig", newline="") as file:
        for r in csv.DictReader(file):
            when = r["inspectionDate"]
            if when < "2025-01-01":
                continue
            if when > latest.get(r["estId"], ("",))[0]:
                latest[r["estId"]] = (
                    when,
                    r["estName"],
                    r["address"],
                    r["inspectionStatus"],
                )
    for when, raw, address, status in latest.values():
        if status not in ("Pass", "Conditional Pass"):
            continue
        address = key(address)
        if NON_STREET.search(address):
            continue
        street = re.split(r" (?:NONE|UNIT|FLR|BLDG|M[1-9][A-Z] )", address, maxsplit=1)[
            0
        ]
        if street not in locations:
            continue
        name = clean(raw)
        if name:
            active[street].append((1, when, name, "restaurant"))
    return active


def storefronts(city):
    roads = defaultdict(list)
    for name, kind, width, points in city["roads"]:
        if kind in ("minor", "major", "local", "lane"):
            roads[key(name)].append(shp.LineString(np.reshape(points, (-1, 2))))
    network = {name: shp.MultiLineString(paths) for name, paths in roads.items()}
    buildings = shp.STRtree(
        [shp.Polygon(np.reshape(r, (-1, 2))) for _, r in city["buildings"]]
    )
    locations = addresses()
    groups = candidates(locations)
    result = []
    for address, rows in sorted(groups.items()):
        point, street = locations[address]
        if address == "55 FRONT ST E":
            # The door shares a block with Rexall but faces Church St.
            # https://locations.timhortons.ca/en/on/toronto/55-front-st-east/
            point = shp.Point(local(-79.3736458, 43.64792849))
            street = "CHURCH ST"
        if street not in network:
            continue
        # Reject deep interior complexes and concourses. The street-facing
        # wall is the first intersection as a ray travels from street centre
        # through the City address or entrance point.
        road = nearest_points(network[street], point)[0]
        dist = road.distance(point)
        if dist < 1 or dist > 58:
            continue
        dx, dz = (point.x - road.x) / dist, (point.y - road.y) / dist
        names = {}
        for score, when, name, default in sorted(rows, reverse=True):
            name_key = re.sub(r"[^A-Z0-9]", "", name.upper())
            if not any(name_key.startswith(k) or k.startswith(name_key) for k in names):
                names[name_key] = (score, when, name, category(name, default))
        if len(names) > 7:
            continue
        for index, (score, when, name, kind) in enumerate(names.values()):
            if index >= 2 or (index and score < 2):
                break
            offset = index * 5.5
            a = shp.Point(road.x - dz * offset, road.y + dx * offset)
            ray = shp.LineString([a, (a.x + dx * (dist + 10), a.y + dz * (dist + 10))])
            hits = buildings.query(ray, predicate="intersects")
            if not len(hits):
                continue
            contacts = shp.intersection(buildings.geometries[hits], ray)
            face = nearest_points(a, contacts[np.argmin(shp.distance(contacts, a))])[1]
            if face.distance(point) > 34:
                continue
            result.append((score, when, round(face.x, 1), round(face.y, 1), name, kind))
    # A location can have more than one licence, address alias or permit.
    unique = []
    for _, _, x, z, name, kind in sorted(result, reverse=True):
        if any(
            (u - x) ** 2 + (v - z) ** 2 < (25 if other == name else 4.5) ** 2
            for u, v, other, _ in unique
        ):
            continue
        unique.append([x, z, name, kind])
    return sorted(unique)


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    write("sources", sources())
    data = storefronts(json.loads((DATA / "city.json").read_text()))
    (DATA / "shops.json").write_text(
        json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    print(f"{len(data)} storefronts")
