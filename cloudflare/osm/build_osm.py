#!/usr/bin/env python3
"""Builds Pitlean's speed limit + camera data from an OpenStreetMap extract.

Usage: python3 build_osm.py <extract.osm.pbf[,more.osm.pbf...]> <out_dir> <region> <tile_zoom>

Writes
  <out_dir>/osm/<region>/cams.json         cameras: {"v":1,"t":date,"c":[[lat,lng,kind,limit|0,dir|-1], ...]}
                                           kind 0 = speed camera, 1 = red light camera, 2 = average speed section point,
                                           3 = speed camera at a traffic light (speed + red light)
  <out_dir>/osm/<region>/lim/<z>_<x>_<y>.json   roads in one map tile:
                                           {"w":[[limit|0, flags, x0, y0, dx1, dy1, ...], ...]}
                                           coords are lng/lat * 1e5 as integers, first absolute then deltas.
                                           flags: bit0 oneway, bit1 major road (motorway/trunk/primary/secondary/tertiary)
  <out_dir>/osm/<region>/index.json        {"v":1,"t":date,"z":z,"bbox":[w,s,e,n],"tiles":["z_x_y", ...]}

Which roads: every road with a maxspeed tag, plus untagged major roads (so the phone knows it is on a road whose
limit is unknown instead of snapping to a tagged side road). Limits are km/h; "mph" values are converted.
Data (c) OpenStreetMap contributors, ODbL. The output is a derivative database and must stay under ODbL.
"""
import json, math, os, re, sys, time
import osmium
import osmium.filter

MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary",
         "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"}
DRIVE = MAJOR | {"residential", "unclassified", "living_street", "road", "service"}
RED_ENF = {"traffic_signals", "red_light_camera", "red_light", "redlight", "traffic signals"}
SPEED_ENF = {"maxspeed", "speed_camera", "speed"}
AVG_ENF = {"average_speed"}
# countries where camera warnings are not allowed: cameras inside these boxes are left out of the data
# OSM_WORLD=1 (the worldwide build, .github/workflows/osm-world.yml): roads, cameras and petrol stations only,
# no Bored places and no road reach grid (both are Gulf only and need a lot of memory on big extracts)
WORLD = os.environ.get("OSM_WORLD") == "1"
NO_CAM_BOXES = [
    (46.55, 28.52, 48.43, 30.11),  # Kuwait
]


def limit_of(v):
    """'80' -> 80, '50 mph' -> 80, 'AE:urban' / 'none' / 'signals' -> 0 (unknown)."""
    if not v:
        return 0
    v = v.split(";")[0].strip().lower()
    m = re.match(r"^(\d+(?:\.\d+)?)\s*(mph|km/h|kmh|kph)?$", v)
    if not m:
        return 0
    n = float(m.group(1))
    if m.group(2) == "mph":
        n *= 1.609344
    n = int(round(n))
    return n if 5 <= n <= 160 else 0


def no_cam(lat, lng):
    return any(w <= lng <= e and s <= lat <= n for (w, s, e, n) in NO_CAM_BOXES)


def tile_of(lng, lat, z):
    n = 2 ** z
    x = int((lng + 180) / 360 * n)
    la = math.radians(max(-85.05, min(85.05, lat)))
    y = int((1 - math.log(math.tan(la) + 1 / math.cos(la)) / math.pi) / 2 * n)
    return min(n - 1, max(0, x)), min(n - 1, max(0, y))


def simplify(pts, tol):
    """Douglas-Peucker on [(x, y)] in 1e-5 degree units."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


class Relations(osmium.SimpleHandler):
    """Pass 1: enforcement relations -> which node is the camera and what it enforces."""
    def __init__(self):
        super().__init__()
        self.dev = {}  # node id -> (kind, limit)

    def relation(self, r):
        t = r.tags
        if t.get("type") != "enforcement":
            return
        e = (t.get("enforcement") or "").lower()
        parts = set(p.strip() for p in e.split(";"))
        if parts & RED_ENF:
            kind = 1
        elif parts & AVG_ENF:
            kind = 2
        elif parts & SPEED_ENF:
            kind = 0
        else:
            return
        lim = limit_of(t.get("maxspeed"))
        dev = [m.ref for m in r.members if m.type == "n" and m.role == "device"]
        frm = [m.ref for m in r.members if m.type == "n" and m.role == "from"]
        for nid in (dev or frm[:1]):
            old = self.dev.get(nid)
            if old is None or kind == 1:
                self.dev[nid] = (kind, lim)


class Main(osmium.SimpleHandler):
    """Pass 2: camera nodes + roads (with node locations)."""
    def __init__(self, dev, z):
        super().__init__()
        self.dev, self.z = dev, z
        self.cams = {}
        self.tiles = {}
        self.bbox = [999, 999, -999, -999]
        self.signals = []
        self.fuel = {}
        self.places = {}
        self.road = RoadGrid()

    def add_place(self, key, lat, lng, t, area=0.0):
        c = place_cat(t, area)
        if c is not None:   # 0 = viewpoint
            self.places[key] = [round(lat, 5), round(lng, 5), c, place_name(t)]

    def add_fuel(self, key, lat, lng, t):
        brand = t.get("brand") or t.get("operator") or ""
        name = t.get("name:en") or t.get("name") or ""
        self.fuel[key] = [round(lat, 6), round(lng, 6), brand.strip(), name.strip()]

    def node(self, n):
        if not n.location.valid():
            return
        t = n.tags
        if t.get("amenity") == "fuel":
            self.add_fuel(("n", n.id), n.location.lat, n.location.lon, t)
        if not WORLD and ("name" in t or t.get("tourism") == "viewpoint"):
            self.add_place(("n", n.id), n.location.lat, n.location.lon, t)
        if t.get("highway") == "traffic_signals":
            self.signals.append((n.location.lat, n.location.lon))
        kind = None
        lim = limit_of(t.get("maxspeed"))
        if n.id in self.dev:
            kind, rl = self.dev[n.id]
            lim = lim or rl
        elif t.get("highway") == "speed_camera":
            kind = 0
        elif (t.get("enforcement") or "").lower() in RED_ENF:
            kind = 1
        if kind is None:
            return
        lat, lng = n.location.lat, n.location.lon
        if no_cam(lat, lng):
            return
        d = t.get("direction") or t.get("camera:direction") or ""
        try:
            dr = int(float(d)) % 360
        except ValueError:
            dr = -1
        self.cams[n.id] = [round(lat, 6), round(lng, 6), kind, lim, dr]

    def way(self, w):
        t = w.tags
        if not WORLD and ("name" in t or t.get("tourism") == "viewpoint") and place_cat(t, 1e12) is not None:
            try:
                ll = [(nd.location.lat, nd.location.lon) for nd in w.nodes if nd.location.valid()]
            except osmium.InvalidLocationError:
                ll = []
            if len(ll) > 1:
                self.add_place(("w", w.id), sum(a for a, _ in ll) / len(ll), sum(b for _, b in ll) / len(ll), t, area_m2(ll))
        if t.get("amenity") == "fuel":
            try:
                ll = [(nd.location.lat, nd.location.lon) for nd in w.nodes if nd.location.valid()]
            except osmium.InvalidLocationError:
                ll = []
            if ll:
                self.add_fuel(("w", w.id), sum(a for a, _ in ll) / len(ll), sum(b for _, b in ll) / len(ll), t)
            return
        hw = t.get("highway")
        if not WORLD and hw in RIDEABLE and t.get("area") != "yes" and t.get("access") not in ("private", "no"):
            try:
                self.road.add([(nd.location.lat, nd.location.lon) for nd in w.nodes if nd.location.valid()])
            except osmium.InvalidLocationError:
                pass
        if hw not in DRIVE:
            return
        lim = limit_of(t.get("maxspeed"))
        if not lim:
            lf, lb = limit_of(t.get("maxspeed:forward")), limit_of(t.get("maxspeed:backward"))
            lim = max(lf, lb)
        if not lim and hw not in MAJOR:
            return
        try:
            pts = [(int(round(n.location.lon * 1e5)), int(round(n.location.lat * 1e5))) for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        if len(pts) < 2:
            return
        pts = simplify(pts, 0.5)  # 0.5e-5 deg ~ 0.5 m
        ow = t.get("oneway") in ("yes", "1", "true") or t.get("junction") == "roundabout" or hw == "motorway"
        flags = (1 if ow else 0) | (2 if hw in MAJOR else 0)
        # a way goes into every tile one of its points falls in (ways are short, this is enough for snapping)
        keys = set()
        for x, y in pts:
            keys.add(tile_of(x / 1e5, y / 1e5, self.z))
            b = self.bbox
            b[0] = min(b[0], x / 1e5); b[1] = min(b[1], y / 1e5); b[2] = max(b[2], x / 1e5); b[3] = max(b[3], y / 1e5)
        enc = [lim, flags, pts[0][0], pts[0][1]]
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            enc += [bx - ax, by - ay]
        for k in keys:
            self.tiles.setdefault(k, []).append(enc)


def fill_cam_limits(cams, tiles, z, max_m=30.0):
    """Cameras without their own limit get the limit of the nearest tagged road within max_m, so the app can show it
    the moment a camera is tapped (no road tile download). Returns how many were filled."""
    filled = 0
    for c in cams:
        if c[3]:
            continue
        lat, lng = c[0], c[1]
        kx, ky = 111320 * math.cos(math.radians(lat)) / 1e5, 110540 / 1e5
        px, py = lng * 1e5, lat * 1e5
        best, bl = max_m, 0
        for enc in tiles.get(tile_of(lng, lat, z), ()):
            if not enc[0]:
                continue
            x, y = enc[2], enc[3]
            for i in range(4, len(enc), 2):
                nx, ny = x + enc[i], y + enc[i + 1]
                ax, ay, bx, by = (x - px) * kx, (y - py) * ky, (nx - px) * kx, (ny - py) * ky
                dx, dy = bx - ax, by - ay
                L2 = dx * dx + dy * dy or 1e-9
                t = max(0.0, min(1.0, -(ax * dx + ay * dy) / L2))
                d = math.hypot(ax + t * dx, ay + t * dy)
                if d < best:
                    best, bl = d, enc[0]
                x, y = nx, ny
        if bl:
            c[3] = bl
            filled += 1
    return filled


def mark_junction_cams(cams, signals, max_m=45.0):
    """Ali 08:57Z Dec 17: most UAE junction cameras catch speed AND red lights but are mapped as plain speed cameras.
    A speed camera within max_m of a traffic light becomes kind 3 (speed + red light). Returns how many changed."""
    grid = {}
    for la, lo in signals:
        grid.setdefault((int(la * 1000), int(lo * 1000)), []).append((la, lo))
    n = 0
    for c in cams:
        if c[2] != 0:
            continue
        gx, gy = int(c[0] * 1000), int(c[1] * 1000)
        kx = 111320 * math.cos(math.radians(c[0]))
        near = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for la, lo in grid.get((gx + dx, gy + dy), ()):
                    if math.hypot((la - c[0]) * 110540, (lo - c[1]) * kx) <= max_m:
                        near = True
                        break
                if near: break
            if near: break
        if near:
            c[2] = 3
            n += 1
    return n


FUEL_BRANDS = [("ADNOC", r"adnoc|[اأإ]دنوك"), ("ENOC", r"\benoc\b|[اإ]ينوك"), ("Emarat", r"emarat|امارات|إمارات"), ("Shell", r"shell|^شل$"),
               ("Aldrees", r"al ?drees|الدريس"), ("SASCO", r"sasco|ساسكو"), ("Petromin", r"petromin|بترومين"), ("Naft", r"^naft$|^نفط$"),
               ("Al Maha", r"al ?maha|المها"), ("OQ", r"oman ?oil|omanoil|\boq\b"), ("Woqod", r"woqod|وقود قطر"), ("KNPC", r"knpc"),
               ("Shell", r"shell"), ("Sahel", r"sahel|ساهل"), ("Gulf", r"^gulf$"), ("Bapco", r"bapco|بابكو"), ("Al Oula", r"al ?oula|الأولى"), ("Aramco", r"aramco|أرامكو|ارامكو")]
GENERIC = re.compile(r"^(محطة|محطه)( وقود| بنزين)?$|^(fuel|petrol|gas)( station)?$", re.I)


def clean_fuel(items):
    """Brand names in one spelling (OSM mixes Arabic and English), drop generic names, and merge a station that is
    mapped twice (a point and the forecourt outline) into one: same brand (or none) within 70 m."""
    out = []
    for lat, lng, brand, name in items:
        b = brand
        for nice, rx in FUEL_BRANDS:
            if re.search(rx, brand or "", re.I) or (not brand and re.search(rx, name or "", re.I)):
                b = nice
                break
        if GENERIC.match(b or ""):
            b = ""
        if GENERIC.match(name or "") or name == b:
            name = ""
        out.append([lat, lng, b, name])
    out.sort(key=lambda x: (not x[3], not x[2]))   # named + branded first, so the kept copy has the most detail
    cell, kept = {}, []
    for f in out:
        cx, cy = int(f[0] / 0.001), int(f[1] / 0.001)
        dup = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for g in cell.get((cx + dx, cy + dy), ()):
                    if (not f[2] or not g[2] or f[2] == g[2]) and math.hypot((f[0] - g[0]) * 111e3, (f[1] - g[1]) * 101e3) < 70:
                        dup = True
        if not dup:
            cell.setdefault((cx, cy), []).append(f)
            kept.append(f)
    return sorted(kept)


# ---------- places worth riding to: public, nice-view spots only ----------
# Categories (index into PLACE_CATS): what the map icon shows. Private ground (access=private/no, palaces, villas,
# farms, compounds, hotels/resorts, clubs that need a membership) is never kept.
PLACE_CATS = ["view", "beach", "water", "park", "landmark", "heritage", "desert", "mountain"]
NOT_PUBLIC = re.compile(r"palace|qasr\b|villa|residenc|residential|compound|farm|\bclub\b|hotel|resort|private|camp\b|majlis|rental|charter|"
                        r"guard|terminal|office|tower [a-z]\b|\b(one|five|trident|rufi) waterfront|oriental|ritz|hilton|marriott|sofitel|hyatt|"
                        r"منزل|بيت|جوازات|كامب|مكتب|شركة|hydraulic|pump|substation|\bicad\b|^ip\b|^road-?\w?$|^[a-z]+-[a-z]$|"
                        r"\bhome\b|workers|sports complex|chalet|building|school|round ?about|station|ministry|l\.?l\.?c\b|industries|network|"
                        r"airport|apartment|housing|aggreko|offshore|\brig\b|rig ?#?\d|court\b|test|duty free|شقة|فيلة|دوار|بلدية|تجربة|"
                        r"mosque|masjid|مسجد|جامع|engineering|\bllc\b|trading|company|contracting|"
                        r"sheraton|westin|rotana|kempinski|four seasons|shangri|fairmont|intercontinental|radisson|novotel|"
                        r"قصر|فيلا|مزرعة|سكن|نادي|فندق|منتجع|خاص", re.I)
PARK_MIN_M2 = 60000   # small neighbourhood parks are left out (unless famous: wikidata)
GENERIC = re.compile(r"^(ruins?|lake|park|beach|viewpoint|آثار.*|بئر.*|قلبان.*|سد ماء)$", re.I)


def place_name(t):
    n = (t.get("name:en") or t.get("name") or "").strip()
    if re.search(r"[\u0400-\u04ff]", n):   # e.g. Russian-only names
        n = (t.get("name:ar") or "").strip()
    return n or ("Viewpoint" if t.get("tourism") == "viewpoint" else "")


def area_m2(ll):
    if len(ll) < 3 or ll[0] != ll[-1]:
        return 0.0
    lat0 = math.radians(sum(a for a, _ in ll) / len(ll))
    kx, ky = 111320 * math.cos(lat0), 110540
    s = 0.0
    for (a1, b1), (a2, b2) in zip(ll, ll[1:]):
        s += (b1 * kx) * (a2 * ky) - (b2 * kx) * (a1 * ky)
    return abs(s) / 2


def to_m(v):
    try:
        return float(str(v).split()[0].replace(",", ""))
    except (ValueError, IndexError):
        return 0.0


def place_cat(t, area=0.0):
    """Category index for a public place worth showing, or None. `area` is the polygon size in m2 (0 for points)."""
    name = place_name(t)
    if not name or len(name) < 3:
        return None
    if (t.get("access") or "").lower() in ("private", "no", "customers", "permit", "military"):
        return None
    if t.get("tourism") in ("hotel", "resort", "guest_house", "apartment", "camp_site", "chalet") or t.get("leisure") in ("resort", "sports_centre", "golf_course"):
        return None
    if t.get("landuse") in ("military", "residential", "farmland", "farmyard") or t.get("military"):
        return None
    if NOT_PUBLIC.search(name) or NOT_PUBLIC.search(t.get("name") or ""):
        return None
    tour, nat, hist, leis = t.get("tourism"), t.get("natural"), t.get("historic"), t.get("leisure")
    low = name.lower()
    famous = bool(t.get("wikidata") or t.get("wikipedia"))
    # codes and numbers, not place names (oil well pads "AAN2037", "Ufuq WSW-4", phone numbers, "1484m")
    if not famous and (sum(ch.isdigit() for ch in name) >= 3 or re.search(r"\b[A-Z]{2,}[- ]?\d", name) or re.match(r"^[\d\s+m.-]+$", name)):
        return None
    if t.get("amenity") or t.get("shop") or t.get("office") or t.get("craft") or t.get("historic") == "well":
        return None
    if tour == "viewpoint":
        return 0
    if GENERIC.match(name) and not famous:
        return None
    if nat == "beach":
        return 1
    if t.get("building") or t.get("landuse") in ("commercial", "retail", "industrial", "construction"):
        if tour not in ("attraction", "museum") and hist not in ("fort", "castle"):
            return None
    if leis == "marina" or ((t.get("waterway") == "dam" or t.get("water") in ("reservoir", "lake")) and (famous or tour == "attraction")) \
            or (re.search(r"corniche|waterfront|promenade|kornish|كورنيش|الواجهة البحرية", low)
                and (t.get("highway") in ("primary", "secondary", "tertiary", "unclassified", "pedestrian", "trunk") or leis in ("park", "promenade") or tour == "attraction")):
        return 2
    if leis in ("park", "nature_reserve") or t.get("boundary") == "protected_area":
        return 3 if (area >= PARK_MIN_M2 or leis == "nature_reserve" or famous) else None
    if hist in ("fort", "castle", "city_gate") or t.get("castle_type"):
        return 5
    if hist in ("archaeological_site", "ruins", "tower") and (famous or tour == "attraction"):
        return 5
    if nat in ("sand", "dune") and (tour == "attraction" or famous):
        return 6
    if nat in ("cliff", "gorge", "volcano", "cave_entrance", "arch") and (tour == "attraction" or famous):
        return 7
    if nat == "peak" and (tour == "attraction" or (famous and (to_m(t.get("ele")) >= 1500))):
        return 7
    if (tour in ("attraction", "museum") or hist in ("monument", "memorial") or t.get("man_made") == "lighthouse") and famous \
            and t.get("building") not in ("mosque", "church") and t.get("amenity") != "place_of_worship":
        return 4
    return None


# Roads a bike can use. A place counts as reachable when one of these roads, joined to a big road network
# (the mainland, Bahrain, Palm Jumeirah over its bridge...), passes within ~400 m. Islands with no bridge
# (The World, offshore islands with only a few private roads) form small networks of their own and are left out.
RIDEABLE = {"motorway", "trunk", "primary", "secondary", "tertiary", "motorway_link", "trunk_link", "primary_link",
            "secondary_link", "tertiary_link", "residential", "unclassified", "living_street", "road", "service", "track"}
CELL = 0.002          # degrees, ~200 m
BIG_NET = 3000        # cells: a road network at least this big (~ 100+ km of road) is "the road network"


class RoadGrid:
    """Union-find over ~200 m grid cells: cells joined when a road runs from one to the next."""
    def __init__(self):
        self.p = {}

    def key(self, lat, lng):
        return (int(math.floor(lat / CELL)) << 20) ^ (int(math.floor(lng / CELL)) & 0xFFFFF)

    def find(self, a):
        p = self.p
        r = a
        while p[r] != r:
            r = p[r]
        while p[a] != r:
            p[a], a = r, p[a]
        return r

    def add(self, ll):
        p, prev = self.p, None
        for lat, lng in ll:
            k = self.key(lat, lng)
            if k not in p:
                p[k] = k
            if prev is not None and prev != k:
                a, b = self.find(prev), self.find(k)
                if a != b:
                    p[a] = b
            prev = k

    def reachable(self):
        size = {}
        for k in self.p:
            r = self.find(k)
            size[r] = size.get(r, 0) + 1
        big = {r for r, n in size.items() if n >= BIG_NET}
        print("road networks:", len(size), "big:", len(big), "cells:", len(self.p))

        def ok(lat, lng):
            i, j = int(math.floor(lat / CELL)), int(math.floor(lng / CELL))
            for di in (-2, -1, 0, 1, 2):
                for dj in (-2, -1, 0, 1, 2):
                    k = ((i + di) << 20) ^ ((j + dj) & 0xFFFFF)
                    if k in self.p and self.find(k) in big:
                        return True
            return False
        return ok


def clean_places(items, gap_m=1500, road_gap_m=5000):
    """Drops the same place mapped twice (node + area, or several nodes) within gap_m; keeps the first."""
    out, grid = [], {}
    for p in sorted(items, key=lambda q: (q[2], q[3])):
        lat, lng, c, n = p
        k = (round(lat * 20), round(lng * 20))
        dup = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for q in grid.get((k[0] + dx, k[1] + dy), ()):
                    if q[3].lower() == n.lower() and math.hypot((q[0] - lat) * 110540, (q[1] - lng) * 111320 * math.cos(math.radians(lat))) < (road_gap_m if c == 2 else gap_m):
                        dup = True
        if not dup:
            grid.setdefault(k, []).append(p)
            out.append(p)
    return out


def gcc_places(h, base):
    stamp = time.strftime("%Y-%m-%d", time.gmtime())
    ok = h.road.reachable()
    near_road = [p for p in h.places.values() if ok(p[0], p[1])]
    print("places no road reaches (left out):", len(h.places) - len(near_road))
    places = clean_places(near_road)
    with open(os.path.join(base, "places.json"), "w") as f:
        json.dump({"v": 1, "t": stamp, "c": PLACE_CATS, "p": [[a, b, c, n] for a, b, c, n in places]}, f,
                  separators=(",", ":"), ensure_ascii=False)
    print(f"places: {len(places)}", {PLACE_CATS[i]: sum(1 for p in places if p[2] == i) for i in range(len(PLACE_CATS))})


def main():
    src, out, region, z = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
    t0 = time.time()
    rel = Relations()
    files = [f for f in src.split(',') if f]   # one extract, or several country extracts (fallback)
    for f in files:
        rel.apply_file(f)
    print("enforcement devices:", len(rel.dev))
    h = Main(rel.dev, z)
    for f in files:
        # untagged nodes still go into the location index, but skip the Python callback (much faster on big extracts)
        h.apply_file(f, locations=True, idx="flex_mem", filters=[osmium.filter.EmptyTagFilter()])
    stamp = time.strftime("%Y-%m-%d", time.gmtime())
    base = os.path.join(out, "osm", region)
    os.makedirs(os.path.join(base, "lim"), exist_ok=True)
    cams = sorted(h.cams.values())
    print("camera limits filled from nearest road:", fill_cam_limits(cams, h.tiles, z))
    print("traffic lights:", len(h.signals), "| speed cameras at a traffic light:", mark_junction_cams(cams, h.signals))
    with open(os.path.join(base, "cams.json"), "w") as f:
        json.dump({"v": 1, "t": stamp, "c": cams}, f, separators=(",", ":"))
    # Petrol stations: [lat, lng, brand index, name]; brands listed once in "b" to keep the file small.
    brands, bi, fuel = [], {}, []
    for lat, lng, brand, name in clean_fuel(h.fuel.values()):
        if brand not in bi:
            bi[brand] = len(brands); brands.append(brand)
        fuel.append([lat, lng, bi[brand], name] if name else [lat, lng, bi[brand]])
    with open(os.path.join(base, "fuel.json"), "w") as f:
        json.dump({"v": 1, "t": stamp, "b": brands, "f": fuel}, f, separators=(",", ":"), ensure_ascii=False)
    print(f"petrol stations: {len(fuel)}, brands: {len(brands)}")
    if not WORLD:
        gcc_places(h, base)
    names, total = [], 0
    for (x, y), ws in sorted(h.tiles.items()):
        name = f"{z}_{x}_{y}"
        p = os.path.join(base, "lim", name + ".json")
        with open(p, "w") as f:
            json.dump({"w": ws}, f, separators=(",", ":"))
        total += os.path.getsize(p)
        names.append(name)
    with open(os.path.join(base, "index.json"), "w") as f:
        json.dump({"v": 1, "t": stamp, "z": z, "bbox": [round(v, 4) for v in h.bbox], "tiles": names,
                   "credit": "© OpenStreetMap contributors (ODbL)"}, f, separators=(",", ":"))
    kinds = [sum(1 for c in cams if c[2] == k) for k in range(4)]
    print(f"cameras: {len(cams)} (speed {kinds[0]}, red light {kinds[1]}, average {kinds[2]}, speed + red light {kinds[3]})")
    print(f"tiles: {len(names)}, {total / 1e6:.1f} MB, {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
