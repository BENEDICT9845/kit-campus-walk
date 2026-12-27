"""What a visitor sees beyond the campus edge: houses, streets, tram lines, woods and small landmarks.

    python3 around/build.py         needs around/fetch.py (and around/fronts.py when photos were added)

Reads the downloads in around/cache and the campus files; writes site/places/campus/around.bin and around.webp, and
takes houses that stand wholly outside the campus out of campus.bin, because they are drawn from around.bin now.
Afterwards run python3 tools/sizes.py."""
import colorsys
import json
import math
import pickle
import zlib
from collections import Counter, defaultdict

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageEnhance
from scipy import ndimage as ndi
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

from common import CACHE, CAMPUS, ROOT, X0, X1, Z0, Z1, Map, b64, campus, ground_level, lines, number, polygons, read_bin, write_bin

Image.MAX_IMAGE_PIXELS = None
P, grid, grid0, houses = campus()
KIT = unary_union(list(houses.values()))
core_file = json.load(open(f'{ROOT}/site/places/informatikom/data.json'))
CORE = box(*core_file['domain'])                       # the hand-built forecourt has its own ground
gone = set(json.load(open(f'{ROOT}/data/removed_buildings.json'))['removed'])
styles = json.load(open(f'{ROOT}/data/building_styles.json'))['styles']
photo = json.load(open(f'{ROOT}/around/fronts.json'))
M = list(Map())
aerial = Image.open(f'{CACHE}/aerial.jpg').convert('RGB')           # 20 cm
half = np.asarray(aerial.resize(((X1 - X0) * 2, (Z1 - Z0) * 2), Image.BOX)).astype(np.int16)
green = 2 * half[..., 1] - half[..., 0] - half[..., 2]
GREEN = (green > 16) & (half[..., 1] >= half[..., 0] - 2) & (half[..., 1] < 185) & (half[..., 1] > 30)
ends = np.array(P.convex_hull.exterior.coords)
seed = lambda *v: zlib.crc32(repr(v).encode()) / 2 ** 32


def under(g, what=half):
    """Pixels of the aerial photo inside a shape."""
    if g.is_empty:
        return what[:0, 0]
    a, b, c, d = g.bounds
    i0, j0 = max(0, int((a - X0) * 2)), max(0, int((b - Z0) * 2))
    i1, j1 = min(what.shape[1], int((c - X0) * 2) + 1), min(what.shape[0], int((d - Z0) * 2) + 1)
    if i1 <= i0 or j1 <= j0:
        return what[:0, 0]
    x, z = np.meshgrid(X0 + (np.arange(i0, i1) + .5) / 2, Z0 + (np.arange(j0, j1) + .5) / 2)
    return what[j0:j1, i0:i1][contains_xy(g, x, z)]


# ------------------------------------------------------------------ houses
FRONT = dict(old=1, plain=2, office=3, blank=4, palace=5, stadium=6)
SHOP = 8                                               # added when the ground floor has shop windows
mapped = [(t, g) for _, t, g in M if ('building' in t or 'building:part' in t) and g.geom_type.endswith('Polygon') and t.get('building') not in ('roof', 'no')]
mtree = STRtree([g for _, g in mapped])
shops = STRtree([g.centroid for _, t, g in M if 'shop' in t or t.get('amenity') in ('restaurant', 'cafe', 'fast_food', 'bank', 'pub', 'bar', 'pharmacy', 'ice_cream')])


def tags_of(g):
    r = {}
    for k in sorted(mtree.query(g), key=lambda k: -mapped[k][1].intersection(g).area):
        q = mapped[k][1]
        if q.intersection(g).area > .35 * min(g.area, q.area):
            for a, v in mapped[k][0].items():
                r.setdefault(a, v)
    return r


def paint(r, g, b, lo=.3, hi=.86, most=.55):
    """A believable wall colour: no pure map colours, no black, no burnt-out white."""
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    if (h > .9 or h < .02) and s > .2:
        h = .025                                       # brick and render are red-brown; pink comes from the blue of the sky
    return tuple(int(round(255 * c)) for c in colorsys.hsv_to_rgb(h, min(most, s), min(hi, max(lo, v))))


def from_photo(c):
    r, g, b = c
    lum = .3 * r + .59 * g + .11 * b
    if lum < 150:                                      # seen in shade: undo the blue of the sky and lift it
        r, g, b = r * 1.12, g, b * .84
        k = (165 + (lum - 90) * .45) / (.3 * r + .59 * g + .11 * b)
        r, g, b = r * k, g * k, b * k
        m = (r + g + b) / 3
        r, g, b = (m + (v - m) * 1.25 for v in (r, g, b))
    return paint(*(max(0, min(255, v)) for v in (r, g, b)), most=.4)


def map_colour(t):
    try:
        c = ImageColor.getrgb(t.get('building:colour', '').strip())[:3]
    except ValueError:
        return None
    s = colorsys.rgb_to_hsv(*(v / 255 for v in c))[1]
    return paint(*c, most=.5, hi=.62) if s > .7 else paint(*c, most=.45)      # a strong colour on the map stands for a muted wall, not a pale one


OLD = [(214, 190, 150), (222, 206, 176), (196, 150, 120), (226, 212, 190), (188, 128, 104), (208, 196, 180), (232, 222, 200), (172, 118, 98)]
NEW = [(218, 216, 210), (228, 224, 214), (200, 200, 198), (226, 214, 190), (188, 190, 192), (222, 208, 200)]


def front(k, g, faces, hh, roof_names, t):
    """(red, green, blue, kind) of the walls and the roof colour."""
    tops = [max(p[2] for p in r[0]) - min(p[2] for p in r[0]) for q, r in faces if q == 'W']
    steep = 'SATTEL' in roof_names or 'WALM' in roof_names or 'MANSARD' in roof_names
    year = number(str(t.get('start_date', ''))[:4])
    use = t.get('building', '')
    if g.area < 45 or hh < 4.2 or use in ('garage', 'garages', 'shed', 'carport'):
        kind = 'blank'
    elif use in ('office', 'public', 'civic', 'commercial', 'retail', 'university', 'school', 'hospital') and not steep or (g.area > 900 and not steep):
        kind = 'office'
    elif year and year > 1930 or not steep and hh < 12:
        kind = 'plain'
    elif year and year <= 1930 or (steep or 'PULT' in roof_names) and hh > 11:
        kind = 'old'
    else:
        kind = 'plain'
    c = None
    if k in photo:
        c = from_photo(photo[k])
        m = map_colour(t)
        if m and sum(photo[k]) < 330:
            c = m
    c = c or map_colour(t)
    known = bool(c)
    if not c:
        pal = OLD if kind == 'old' else NEW
        c = pal[int(seed(k) * len(pal))]
    code = FRONT[kind]
    if kind in ('old', 'plain', 'office') and hh > 6 and any(g.distance(shops.geometries[i]) < 2 for i in shops.query(g.buffer(2))):
        code += SHOP
    px = under(g.buffer(-1.5)) if g.area > 60 else under(g)
    r = np.median(px, axis=0) if len(px) else [120, 115, 110]
    r = np.clip(np.array(r) * 1.04, 45, 225)
    return (*c, code), tuple(int(v) for v in r), known


class Faces:
    """Houses as plain face outlines; around.js cuts them into triangles. Far smaller than finished meshes."""

    def __init__(self):
        self.houses, self.v, self.n, self.k = [], [], [], []

    def house(self, sector, style, h, wall, roof):
        self.houses.append((sector, style, min(255, int(h * 4)), *wall, *roof[:3]))
        self.first = True

    def face(self, R, wall, z0=0.):
        """Outer ring first, then holes, in (x, z south, height)."""
        R = [np.asarray(q, float) - [0, 0, z0] for q in R if len(q) > 2]
        if not R:
            return
        a, n = R[0], np.zeros(3)
        for i in range(1, len(a) - 1):
            n += np.cross(a[i] - a[0], a[i + 1] - a[0])
        ln = np.linalg.norm(n)
        if ln < 1.2:                                   # smaller than 0.6 square metres
            return
        wall = wall and abs(n[2] / ln) < .5
        for j, q in enumerate(R):
            assert len(q) < 256
            self.k.append((1 if wall else 0) | (2 if j else 0) | (4 if self.first else 0))
            self.n.append(len(q))
            self.v.extend(np.round(q * 10).astype(int).tolist())
            self.first = False

    def prism(self, g, h0, h1, top=True):
        for q in polygons(g):
            for r in [q.exterior, *q.interiors]:
                c = np.array(r.coords)
                if r.is_ccw != (r is q.exterior):
                    c = c[::-1]
                for a, b in zip(c, c[1:]):
                    f = np.array([(*a, h0), (*b, h0), (*b, h1), (*a, h1)], float)
                    out = np.array([b[1] - a[1], a[0] - b[0], 0])
                    self.face([f[::-1] if np.dot(np.cross(f[1] - f[0], f[2] - f[0]), out) > 0 else f], True)
            if top:
                rings = [np.c_[np.array(r.coords)[:-1], np.full(len(r.coords) - 1, h1)] for r in [q.exterior, *q.interiors]]
                self.face([r[::-1] for r in rings] if q.exterior.is_ccw else rings, False)

    def arrays(self):
        v = np.array(self.v)
        return dict(fv=np.diff(v, axis=0, prepend=[[0, 0, 0]]).T.astype('<i2').ravel(), fn=np.array(self.n, 'u1'), fk=np.array(self.k, 'u1'), fh=np.array(self.houses, 'u1').T.ravel())


def facing(face):
    """Can this face be seen by someone on the campus at all? Tests its plane against the campus outline."""
    a = np.array(face[0], float)
    n = np.zeros(3)
    for i in range(1, len(a) - 1):
        n += np.cross(a[i] - a[0], a[i + 1] - a[0])
    ln = np.linalg.norm(n)
    if ln < 1e-3:
        return False
    n /= -ln                                           # x east, z south, height: outward is the negative of this order
    eye = np.c_[ends, np.full(len(ends), GROUND + 2.2)]
    return ((eye - a[0]) @ n).max() > 0.05


B = pickle.load(open(f'{CACHE}/buildings.pkl', 'rb'))
GROUND = float(np.median([b['z0'] for b in B]))
outside, inside, dropped = [], [], []
for b in B:
    k = b['k'][-8:]
    if k in gone or b['kit']:
        continue
    b['id'], b['t'] = k, tags_of(b['g'])
    b['in'] = b['in'] and b['g'].intersection(P).area > max(10, .06 * b['g'].area)        # a wall that only touches the outline is outside
    if b['in']:
        inside.append(b)
    elif b['vis'] > .04 and b['h'] > 2.2:
        px = under(b['g'], GREEN)
        if not b['t'] and len(px) and px.mean() > .5 and b['h'] < 14:
            dropped.append(k)                          # not on the map and green in the photo: no longer there
        else:
            outside.append(b)
print('houses outside', len(outside), '| on the edge', len(inside), '| gone', len(dropped))
SECTORS = 6
F3 = Faces()
mid = P.centroid
sector = lambda c: int((math.atan2(c.y - mid.y, c.x - mid.x) / (2 * math.pi) + .5) * SECTORS) % SECTORS
known = Counter()
for b in outside:
    g, F, k = b['g'], b['F'], b['id']
    wall, roof, sure = front(k, g, F, b['h'], b.get('roof', ''), b['t'])
    if k == '40001UNf':                                # Karlsruhe Palace
        wall, roof, sure = (232, 206, 140, FRONT['palace']), (96, 92, 96), True
    known[sure] += 1
    style = styles.get(k, 24)
    if k in styles:
        wall, roof = (0, 0, 0, 0), (0, 0, 0, 0)
    eaves = np.median([max(p[2] for p in r[0]) - b['z0'] for q, r in F if q == 'W'] or [b['h']])
    near = b['dist'] < 45                              # its shadow can fall on the campus: keep it closed
    F3.house(sector(g.centroid), style, b['h'] if k in styles else eaves, wall, roof)
    for q, r in F:
        r = [ring[:-1] if ring[0] == ring[-1] else ring for ring in r]
        if q == 'G' or not (near or facing(r)):
            continue
        F3.face(r, q == 'W', b['z0'])
print('wall colours: from photo or map', known[True], '| typical for the street', known[False])

# the stadium is only partly in the city model: outer wall, white roof ring, open pitch
ring = next((g for i, t, g in M if t.get('building') == 'stadium' and 'way' and g.area > 9000), None)
if ring is not None:
    ring = ring.simplify(1.2)
    white = (226, 230, 232)
    F3.house(sector(ring.centroid), 24, 13, (150, 156, 160, FRONT['stadium']), white)
    F3.prism(Polygon(max(polygons(ring), key=lambda q: q.area).exterior).simplify(2), 0, 13, top=False)
    F3.house(sector(ring.centroid), 24, 22, (*white, FRONT['blank']), white)
    F3.prism(ring, 17, 22)

# ------------------------------------------------------------------ fronts for the houses on the edge, which stay in campus.bin
head, A = read_bin(f'{CAMPUS}/campus.bin')
keep = unary_union([P.buffer(.5).difference(unary_union([b['g'].buffer(.4) for b in outside]))] + [b['g'].buffer(.4) for b in B if b['in']])
edge = [(b['g'].buffer(.35), front(b['id'], b['g'], b['F'], b['h'], b.get('roof', ''), b['t']), b) for b in inside if b['id'] not in styles]
etree = STRtree([e[0] for e in edge])


def paint_mesh(p, s, i, scale, styles_ok):
    p, s, i = p.reshape(-1, 3) * scale, s.reshape(-1, 2), i.reshape(-1, 3)
    f = np.zeros((len(p), 4), 'u1')
    c = p[i].mean(1)
    for t, k in zip(*etree.query([Point(x, z) for x, z in c[:, [0, 2]]], predicate='within')):
        v = i[t]
        st = s[v[0], 0]
        if st > 63 or st % 32 not in styles_ok:       # from 64 on: campus buildings with their own front (tools/campus_fronts.py)
            continue
        wall, roof, _ = edge[k][1]
        f[v] = wall if st < 32 else (*roof, 1)
    return f


dropped_tris = 0
for k in range(head['parts']):
    p, s, i = A[f'cp{k}'], A[f'cs{k}'], A[f'ci{k}'].reshape(-1, 3)
    c = p.reshape(-1, 3)[i].mean(1) * head['ps']
    st = s.reshape(-1, 2)[i[:, 0], 0]
    st = np.where(st < 64, st % 32, 0)
    ok = contains_xy(keep, c[:, 0], c[:, 2]) | np.isin(st, (22, 23))
    dropped_tris += int((~ok).sum())
    i = i[ok]
    used = np.unique(i)
    to = np.zeros(len(p) // 3, int)
    to[used] = np.arange(len(used))
    for n, w in (('cp', 3), ('cn', 3), ('cu', 2), ('cs', 2)):
        A[f'{n}{k}'] = A[f'{n}{k}'].reshape(-1, w)[used].ravel()
    A[f'ci{k}'] = to[i].astype('<u2').ravel()
write_bin(f'{CAMPUS}/campus.bin', head, A)
print('campus.bin: triangles of houses outside taken out', dropped_tris)
out = {}
cc = core_file['city']
out['cfcore'] = paint_mesh(b64(cc['p'], '<i2'), b64(cc['s'], 'u1'), b64(cc['i'], '<u2'), cc.get('ps') or .02, (0, 9, 15, 16, 17, 18, 19)).ravel()
for k in range(head['parts']):
    out[f'cfcity{k}'] = paint_mesh(A[f'cp{k}'], A[f'cs{k}'], A[f'ci{k}'], head['ps'], (15, 16, 17, 18, 19)).ravel()
out.update(F3.arrays())
print('outside: corners', len(F3.v), 'faces', len(F3.n))

# ------------------------------------------------------------------ streets
ROAD = dict(primary=7, secondary=7, tertiary=6.5, residential=6, unclassified=6, living_street=5.5, service=4, primary_link=4, secondary_link=4)
built = unary_union([b['g'] for b in B]).buffer(26)
zone = P.buffer(190).difference(P).union(P.difference(P.buffer(-28))).difference(CORE)
near = P.buffer(130)
road, pave, paths, routes = [], [], [], []
for i, t, g in M:
    h = t.get('highway')
    if not h or not ground_level(t) and t.get('tunnel') not in (None, 'no') or g.distance(P) > 300 or str(t.get('layer', '0')).startswith('-') or t.get('bridge', 'no') != 'no':
        continue
    if h in ROAD and g.geom_type == 'LineString':
        n = number(t.get('lanes'))
        w = number(t.get('width')) or (n * 3.2 + .8 if n else ROAD[h])
        w = max(3, min(18, w))
        s = g.buffer(w / 2, cap_style=2 if g.length > 15 else 1, join_style=1, resolution=3)
        road.append(s)
        if h != 'service':
            road += [Point(g.coords[0]).buffer(w / 2, resolution=3), Point(g.coords[-1]).buffer(w / 2, resolution=3)]
            pave.append(g.buffer(w / 2 + 2.8, join_style=1, resolution=3))
        routes.append((g, w, n or (1 if t.get('oneway') == 'yes' else 2), t))
    elif h in ('footway', 'pedestrian', 'cycleway', 'path', 'track') and g.geom_type == 'LineString' and t.get('indoor') != 'yes':
        (pave if t.get('surface') in ('paving_stones', 'asphalt', 'sett', 'concrete', 'paved') else paths).append(g.buffer((number(t.get('width')) or 2.6) / 2, cap_style=2, join_style=1, resolution=2))
    elif g.geom_type.endswith('Polygon') and h in ('pedestrian', 'footway'):
        pave.append(g)
for i, t, g in M:
    if t.get('amenity') == 'parking' and g.geom_type.endswith('Polygon') and t.get('parking', 'surface') in ('surface', 'street_side', 'lane') and g.distance(P) < 200:
        road.append(g)
    if (t.get('railway') == 'platform' or t.get('public_transport') == 'platform') and g.geom_type.endswith('Polygon') and ground_level(t):
        pave.append(g)
solid = unary_union([b['g'] for b in B if b['h'] > 2.2])
road = unary_union(road).buffer(.6).buffer(-.6)
tram = [(g, t) for _, t, g in M if t.get('railway') == 'tram' and g.geom_type == 'LineString' and t.get('tunnel') in (None, 'no') and not str(t.get('layer', '0')).startswith('-') and g.distance(P) < 300]
beds = {'grass': [], 'hard': []}
for g, t in tram:
    for a, b in zip(g.coords, g.coords[1:]):
        s = LineString([a, b])
        px = under(s.buffer(1.3), GREEN)
        beds['grass' if len(px) and px.mean() > .5 else 'hard'].append(s.buffer(1.75, cap_style=1, resolution=2))
clip = lambda g, tol=.22: g.intersection(zone).difference(solid.buffer(-.2)).simplify(tol)
grass = unary_union(beds['grass'])
layers = [(1, clip(unary_union(pave).union(road.buffer(2.6).intersection(built)).difference(road))), (4, clip(unary_union(paths).difference(road))), (2, clip(road)),
          (5, clip(unary_union(beds['hard']).difference(grass).difference(road))), (6, clip(grass))]
sv, sn, sk = [], [], []                                # points, points per ring or line, kind (+64 hole, +128 line)


def shape(c, kind):
    c = np.round(np.asarray(c) * 20).astype(int)       # 5 cm
    for a in range(0, max(1, len(c) - 1), 60000):
        sv.extend(c.tolist())
        sn.append(len(c))
        sk.append(kind)


def strip(g, half_width, kind, u=False):               # width and look follow from the kind, in around.js
    if len(g.coords) > 1 and g.length > .3:
        shape(g.coords, kind + 128)


for kind, g in layers:
    for q in polygons(g):
        if q.area > 1.5:
            shape(q.exterior.coords[:-1], kind)
            for r in q.interiors:
                if Polygon(r).area > 2:
                    shape(r.coords[:-1], kind + 64)
show = zone.intersection(P.buffer(95))
for r in lines(clip(road).boundary.intersection(show.buffer(-.5))) if hasattr(clip(road).boundary, 'geoms') else []:
    strip(r.simplify(.25), .09, 3)                     # kerb
dash = 0
for g, w, n, t in routes:
    if t['highway'] not in ('primary', 'secondary', 'tertiary') or g.distance(P) > 160:
        continue
    offs = [0] if t.get('oneway') != 'yes' and n >= 2 else [(j - n / 2) * 3.2 for j in range(1, int(n))]
    for o in offs:
        ln = g if o == 0 else g.parallel_offset(abs(o), 'left' if o < 0 else 'right')
        for q in lines(ln):
            for j in range(int(q.length // 9)):
                a, b = q.interpolate(j * 9 + 2), q.interpolate(j * 9 + 5)
                s = LineString([a, b])
                if zone.contains(s) and not grass.intersects(s):
                    strip(s, .07, 7)
                    dash += 1
rtree = STRtree([r[0] for r in routes])
for i, t, g in M:                                      # crossings: the usual two dashed lines, or a zebra
    if t.get('highway') != 'crossing' or g.geom_type != 'Point' or g.distance(P) > 110 or t.get('crossing') == 'unmarked' or t.get('crossing:markings') == 'no' or not zone.contains(g):
        continue
    c = [routes[k] for k in rtree.query(g.buffer(1)) if routes[k][0].distance(g) < .6 and routes[k][3]['highway'] != 'service']
    if not c:
        continue
    r, w, _, _ = c[0]
    s = r.project(g)
    a, b = r.interpolate(max(0, s - 1)), r.interpolate(min(r.length, s + 1))
    d = np.array([b.x - a.x, b.y - a.y])
    d /= np.hypot(*d) or 1
    n, o = np.array([-d[1], d[0]]), np.array([g.x, g.y])
    zebra = 'zebra' in (t.get('crossing', '') + t.get('crossing_ref', '') + t.get('crossing:markings', ''))
    for j in np.arange(-w / 2 + .5, w / 2 - .2, 1.0):
        if zebra:
            strip(LineString([o + n * j - d * 1.6, o + n * j + d * 1.6]), .25, 9)
        else:
            for e in (-1.9, 1.9):
                strip(LineString([o + n * j + d * e, o + n * (j + .5) + d * e]), .06, 7)
for g, t in tram:
    for q in lines(g.intersection(zone).simplify(.05)):
        strip(q, 1.0, 8, True)                         # two rails, drawn by the shader from the position across the strip
print('streets: points', len(sv), 'shapes', len(sk), '| dashes', dash)
out['sv'] = np.diff(np.array(sv), axis=0, prepend=[[0, 0]]).T.astype('<i2').ravel()
out['sn'] = np.array(sn, '<u2')
out['sk'] = np.array(sk, 'u1')

# overhead line: one wire per track, masts where they are mapped, a span wire from each mast to the tracks next to it
wire = []
for g, t in tram:
    c = list(g.simplify(.25).coords)
    wire += [(*a, 5.4, *b, 5.4) for a, b in zip(c, c[1:]) if LineString([a, b]).distance(P) < 200]
masts = [g for _, t, g in M if t.get('power') == 'catenary_mast' and g.distance(P) < 200]
for m in masts:
    for g, t in tram:
        q = g.interpolate(g.project(m))
        if .5 < q.distance(m) < 9:
            wire.append((m.x, m.y, 6.6, q.x, q.y, 5.6))
out['wi'] = np.round(np.array(wire).reshape(-1, 3) * 25).astype('<i2').ravel()

# ------------------------------------------------------------------ trees and undergrowth
old = np.vstack([A['tr'].reshape(-1, 5)[:, :2] / 10, np.array([t[:2] for t in core_file['trees']])])
taken = {(int(x // 4), int(z // 4)) for x, z in old}
free = lambda x, z, r=0: not any((int(x // 4) + a, int(z // 4) + b) in taken for a in range(-1, 2) for b in range(-1, 2))
hard = unary_union([road, solid.buffer(1), unary_union([g.buffer(1.6) for g, _ in tram])])
from shapely.prepared import prep
hardp = prep(hard)
trees = []
xs, zs = np.meshgrid(X0 + (np.arange(half.shape[1]) + .5) / 2, Z0 + (np.arange(half.shape[0]) + .5) / 2)
outer = P.buffer(260)
region = contains_xy(outer.difference(P).simplify(1), xs, zs)
for i, t, g in M:                                      # surveyed trees first
    if t.get('natural') == 'tree' and g.geom_type == 'Point' and not P.contains(g) and g.distance(P) < 260 and free(g.x, g.y):
        h = number(t.get('height'))
        r = (number(t.get('diameter_crown')) or 0) / 2
        s = seed(g.x, g.y)
        r = min(7, max(1.8, r or 3.2 + s * 1.6))
        trees.append((g.x, g.y, min(26, h or 6 + r * 1.5 + s * 3), r, 0 if s < .6 else 1))
        taken.add((int(g.x // 4), int(g.y // 4)))
surveyed = len(trees)
crown = ndi.binary_opening(ndi.binary_closing(GREEN & region, iterations=2), iterations=2)
wood = ndi.uniform_filter((GREEN & (half.sum(2) < 330)).astype(np.float32), 61) > .62      # closed canopy
dt = ndi.distance_transform_edt(crown) / 2
peak = (dt == ndi.maximum_filter(dt, size=9)) & (dt >= 1.8) & ~wood
j, i = np.nonzero(peak)
for d, x, z in sorted(zip(dt[j, i], xs[j, i], zs[j, i]), reverse=True):
    if free(x, z) and not hardp.contains(Point(x, z)):
        s, r = seed(x, z), min(5.5, d * 1.1)
        trees.append((x, z, 5.5 + r * 1.5 + s * 3, max(1.8, r), 0 if s < .5 else 1))
        taken.add((int(x // 4), int(z // 4)))
single = len(trees) - surveyed
pathp = prep(unary_union(paths + pave))
away = lambda x, z: P.distance(Point(x, z))
bushes = 0
step = 5.5
for a in np.arange(X0, X1, step):
    for b in np.arange(Z0, Z1, step):
        x, z = a + seed(a, b, 1) * step, b + seed(a, b, 2) * step
        q = int((z - Z0) * 2), int((x - X0) * 2)
        if q[0] >= wood.shape[0] or q[1] >= wood.shape[1] or not wood[q] or not region[q]:
            continue
        d = away(x, z)
        if d > 130 and seed(a, b, 3) < .55 or d > 220 or hardp.contains(Point(x, z)) or pathp.contains(Point(x, z)):
            continue
        s = seed(a, b, 4)
        if free(x, z):
            trees.append((x, z, 15 + s * 8, 3.4 + seed(a, b, 5) * 1.8, 1 if s < .8 else 0))
            taken.add((int(x // 4), int(z // 4)))
        if 3 < d < 70 and seed(a, b, 6) < .55:
            trees.append((x + 2.4, z + 1.7, 1.6 + s * 1.9, 1.7 + s * 1.3, 5))
            bushes += 1
T = np.array(trees)
print('trees outside: surveyed', surveyed, '| single crowns from the photo', single, '| wood', len(trees) - surveyed - single - bushes, '| undergrowth', bushes)
T = T[np.argsort(T[:, 4] * 1e6 + np.round(T[:, 0] / 40) * 1e3 + T[:, 1] / 10)]
out['tr'] = np.round(T * [10, 10, 10, 10, 1]).astype('<i2').ravel()

# ------------------------------------------------------------------ small things: x, z (dm), kind, bearing or end point, size
items = []
bearing = lambda a, b: math.degrees(math.atan2(b[0] - a[0], -(b[1] - a[1])))
rim = P.exterior
for i, t, g in M:
    d = g.distance(P)
    if t.get('barrier') in ('hedge', 'wall', 'retaining_wall', 'fence') and g.geom_type == 'LineString' and d < 90 and ground_level(t):
        kind = dict(hedge=1, wall=2, retaining_wall=2, fence=3)[t['barrier']]
        if kind == 2 and 'stone' in t.get('material', ''):
            kind = 0
        h = number(t.get('height')) or (1.3 if kind in (1, 3) else .9)
        for q in lines(g.difference(P.buffer(1.5)).simplify(.4)):
            for a, b in zip(q.coords, list(q.coords)[1:]):
                items.append((kind, a[0], a[1], b[0], b[1], min(4, h)))
near = A['pr'].reshape(-1, 5)[:, :2] / 10                # lamps and benches that wide/props.py already placed
for m in masts:
    items.append((4, m.x, m.y, m.x, m.y, 7.4))
for i, t, g in M:
    if g.geom_type != 'Point' or not (0 < g.distance(P) < 110):
        continue
    if t.get('highway') == 'traffic_signals':
        r = min(rtree.query(g.buffer(12)), key=lambda k: routes[k][0].distance(g), default=None)
        if r is not None:
            ln, w = routes[r][0], routes[r][1]
            s = ln.project(g)
            a, b = ln.interpolate(max(0, s - 1)), ln.interpolate(min(ln.length, s + 1))
            br = bearing((a.x, a.y), (b.x, b.y)) + (180 if t.get('traffic_signals:direction') == 'backward' else 0)
            q = math.radians(br)
            x, z = g.x + math.cos(q) * (w / 2 + .7), g.y + math.sin(q) * (w / 2 + .7)
            if not hard.contains(Point(x, z)):
                items.append((5, x, z, br, 0, 3.4))
    elif t.get('highway') == 'street_lamp' and not (np.hypot(near[:, 0] - g.x, near[:, 1] - g.y) < 3).any():
        items.append((6, g.x, g.y, 0, 0, number(t.get('height')) or 6))
for i, t, g in M:
    if g.geom_type.endswith('Polygon') and g.distance(P) < 160 and t.get('amenity') == 'shelter' and not P.contains(g) and g.area < 120:
        r = np.array(g.minimum_rotated_rectangle.exterior.coords)
        e = max(range(2), key=lambda k: np.hypot(*(r[k + 1] - r[k])))
        c = g.centroid
        L, W = np.hypot(*(r[e + 1] - r[e])), np.hypot(*(r[2 - e] - r[1 - e]))
        u = (r[e + 1] - r[e]) / 2
        items.append((7, c.x - u[0], c.y - u[1], c.x + u[0], c.y + u[1], min(4, max(1.4, W))))
print('small things', dict(Counter(k[0] for k in items)))
out['it'] = np.array([(k, *(int(round(v * 10)) for v in q)) for k, *q in items], '<i2').ravel()

# parked cars: along streets where parking is mapped, and on mapped parking spaces
cars = []
for g, w, n, t in routes:
    if g.distance(P) > 110:
        continue
    for side in ('left', 'right'):
        v = t.get(f'parking:{side}') or t.get('parking:both')
        if v in ('lane', 'street_side', 'on_kerb', 'half_on_kerb'):
            o = w / 2 + dict(lane=-1.1, street_side=1.1, on_kerb=1.1, half_on_kerb=.2)[v]
            across = 'perpendicular' in (t.get(f'parking:{side}:orientation') or t.get('parking:both:orientation') or '')
            for q in lines(g.parallel_offset(o + (1.2 if across else 0), side)):
                gap = 2.6 if across else 5.9
                for j in range(int(q.length // gap)):
                    a, b = q.interpolate(j * gap + 1), q.interpolate(j * gap + 2)
                    if seed(a.x, a.y) < .74 and min(j * gap, q.length - j * gap) > 6:
                        cars.append((a.x, a.y, bearing((a.x, a.y), (b.x, b.y)) + (90 if across else 0)))
for i, t, g in M:
    if t.get('amenity') == 'parking_space' and g.geom_type.endswith('Polygon') and 8 < g.area < 24 and g.distance(P) < 110:
        r = np.array(g.minimum_rotated_rectangle.exterior.coords)
        e = max(range(2), key=lambda k: np.hypot(*(r[k + 1] - r[k])))
        c = g.centroid
        if seed(c.x, c.y) < .7:
            cars.append((c.x, c.y, bearing(r[e], r[e + 1])))
inner = P.buffer(1.5)
kept, used = [], set()
for x, z, b in cars:
    c = (int(x // 2.2), int(z // 2.2))
    if inner.contains(Point(x, z)) or CORE.contains(Point(x, z)) or solid.contains(Point(x, z)) or c in used:
        continue
    used.add(c)
    kept.append((x, z, b % 360, int(seed(x, z, 9) * 8)))
print('parked cars', len(kept))
out['ca'] = np.round(np.array(kept) * [10, 10, 1, 1]).astype('<i2').ravel()

# ------------------------------------------------------------------ names: street signs at the edge, and landmarks to look at
signs = []
named = defaultdict(list)
for g, w, n, t in routes:
    if t.get('name') and t['highway'] != 'service':
        named[t['name']].append((g, w))
for i, t, g in M:
    if t.get('highway') in ('pedestrian', 'footway', 'cycleway', 'path') and t.get('name') and g.geom_type == 'LineString' and g.distance(P) < 60 and ground_level(t):
        named[t['name']].append((g, 3))
spots = []
band = P.buffer(9).difference(P.buffer(1.2))
for name, gs in sorted(named.items()):
    for g, w in gs:
        for q in lines(g.intersection(band)):
            c = q.interpolate(.5, normalized=True)
            s = g.project(c)
            a, b = g.interpolate(max(0, s - 2)), g.interpolate(min(g.length, s + 2))
            d = np.array([b.x - a.x, b.y - a.y])
            d /= np.hypot(*d) or 1
            for sg in (1, -1):
                x, z = c.x - d[1] * sg * (w / 2 + 1.1), c.y + d[0] * sg * (w / 2 + 1.1)
                if not hardp.contains(Point(x, z)) and not CORE.contains(Point(x, z)) and not P.contains(Point(x, z)) and all(math.hypot(x - u, z - v) > (90 if name == m else 5) for u, v, m, _ in spots):
                    spots.append((x, z, name, bearing((0, 0), d)))
                    break
print('street signs', len(spots), sorted({s[2] for s in spots}))
WANT = {'Schloss Karlsruhe': 'Karlsruhe Palace', 'BBBank Wildpark': 'KSC football stadium', 'Bernharduskirche': 'Church at Durlacher Tor', 'Altes Malzwerk': 'Hoepfner brewery castle', 'Kleine Kirche': 'Church on Kaiserstraße',
        'Evangelische Stadtkirche': 'Church on the market square', 'Bundesverfassungsgericht': 'Federal Constitutional Court', 'Max Rubner-Institut': 'Research institute', 'Lutherkirche': 'Church', 'PTV-Haus': 'Office building',
        'Heinrich-Hübsch-Schule': 'School', 'Schillerschule, Grund- und Hauptschule': 'School', 'Studentenwohnheim WH36': 'Student residence', 'Carl-Hofer-Schule': 'School', 'Rathaus': 'City hall', 'Corps Bavaria': 'Student fraternity house'}
marks_, seen = [], set()
for i, t, g in sorted(M, key=lambda m: -m[2].area):
    n = t.get('name')
    if n in WANT and n not in seen and g.geom_type.endswith('Polygon'):
        seen.add(n)
        q = max(polygons(g), key=lambda p: p.area).simplify(1.5).exterior
        hh = max([b['h'] for b in B if b['g'].intersects(g)] or [12])
        a, b_, c, d = g.bounds
        marks_.append(dict(n=n, r=WANT[n], x=round(g.centroid.x, 1), z=round(g.centroid.y, 1), h=round(hh), w=round(max(c - a, d - b_)), p=[int(round(v * 10)) for r in list(q.coords)[:-1] for v in r]))
print('landmarks', [m['n'] for m in marks_], 'missing', set(WANT) - seen)

head2 = dict(sectors=SECTORS, box=[X0, Z0, X1, Z1], signs=[[round(x, 1), round(z, 1), n, round(b % 360)] for x, z, n, b in spots], marks=marks_)
write_bin(f'{CAMPUS}/around.bin', head2, out)
im = aerial.resize((920, 740), Image.LANCZOS)
ImageEnhance.Brightness(im).enhance(1.06).save(f'{CAMPUS}/around.webp', quality=34, method=6)
import gzip
import os
print('around.bin packed', len(gzip.compress(open(f'{CAMPUS}/around.bin', 'rb').read(), 9)), 'around.webp', os.path.getsize(f'{CAMPUS}/around.webp'))
print({k: len(zlib.compress(v.tobytes(), 9)) for k, v in out.items()})

# ------------------------------------------------------------------ ground types on campus: lawns and groves inside large squares
# wide/world.py paints a square such as the Schlossplatz as paved from edge to edge; what OpenStreetMap maps as park or lawn inside it is green
mask = Image.open(f'{CAMPUS}/mask.webp').convert('RGB')
mw, mh = mask.size
sx, sz = mw / (head['box'][2] - head['box'][0]), mh / (head['box'][3] - head['box'][1])
lawn, stone = [], [road, *paths, *(g for _, t, g in M if t.get('highway') and g.geom_type.endswith('Polygon'))]
for _, t, g in M:
    if g.geom_type.endswith('Polygon') and (t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest', 'meadow') or t.get('natural') in ('scrub', 'wood')) and g.distance(P) < 100:
        lawn.append(g)
lawn = unary_union(lawn).difference(unary_union(stone + pave))
paint = Image.new('L', (mw, mh), 0)
d = ImageDraw.Draw(paint)
for q in polygons(lawn):
    for ring, v in [(q.exterior, 255), *((h, 0) for h in q.interiors)]:
        d.polygon([((x - head['box'][0]) * sx, (z - head['box'][1]) * sz) for x, z in ring.coords], fill=v)
m = np.array(mask)
change = (np.asarray(paint) > 0) & (m[..., 0] > 128)
m[change] = (0, 255, 0)
Image.fromarray(m).save(f'{CAMPUS}/mask.webp', lossless=True, method=6)
print('ground on campus: paved to green, m2', round(change.sum() / sx / sz))
