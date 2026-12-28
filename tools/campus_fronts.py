"""Gives the numbered campus buildings their own fronts, from data/campus_fronts.json.

Run after wide/world.py and around/build.py, then tools/sizes.py:  python3 tools/campus_fronts.py
It sets the style code of each building in campus.bin and data.json, replaces the few buildings whose
height or roof is out of date in the city model, and writes the table of looks to site/places/informatikom/fronts.js.
It can be run again at any time; a change in the data file is enough to change a building.
"""
import base64
import json
import os
import sys

import numpy as np
from shapely import constrained_delaunay_triangles, contains_xy
from shapely.geometry import Point, Polygon

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'around'))
from common import CAMPUS, ROOT, b64, campus, polygons, read_bin, write_bin  # noqa: E402

SPEC = json.load(open(f'{ROOT}/data/campus_fronts.json'))
HOME = f'{ROOT}/site/places/informatikom'
MATERIAL = dict(render=0, ashlar=1, brick=2, panels=3, ribbed=4, glass=5, rusticated=6)
GROUND = dict(same=0, glazed=1, stone=2, columns=3)
ARCH = dict(none=0, all=1, ground=2, top=3)
FLAG = dict(shutters=1, courses=2, cornice=4, dark_frames=8, stair_window=16, piers=32)
ROOF = dict(photo=0, tiles=1, dormers=2, plain=3)


def rgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def byte(v, scale):
    return int(max(0, min(255, round(v * scale))))


def row(b):
    """One building's look as 8 texels of 4 bytes; city.js reads them in the same order."""
    w = b['window']
    m = b['bars']
    return bytes(
        rgb(b['wall']) + [MATERIAL[b['material']]]
        + rgb(b['trim']) + [sum(FLAG[f] for f in b['extras'])]
        + rgb(b['base']) + [GROUND[b['ground']]]
        + [byte(b['bay'], 20), byte(b['floor'], 40), byte(b['plinth'], 20), byte(b['top'], 20)]
        + [byte(v, 255) for v in w]
        + [byte(b['ground_height'], 20), ARCH[b['arch']], byte(b['surround'], 1), m[0] + 8 * m[1]]
        + rgb(b['roof_colour']) + [ROOF[b['roof']]]
        + rgb(b['end_wall']) + [byte(b['end_width'], 4)])


def look(b):
    out = dict(SPEC['looks']['default'])
    for name in ([b['look']] if 'look' in b else []):
        out.update(SPEC['looks'][name])
    out.update(b)
    out.setdefault('end_wall', out['wall'])
    return out


_, _, _, HOUSES = campus()
nav_path = f'{CAMPUS}/nav.json'
nav = json.load(open(nav_path))
rows, code = [], {}
for k, b in SPEC['buildings'].items():
    r = row(look(b))
    if r not in rows:
        rows.append(r)
    code[k] = rows.index(r)
assert len(rows) <= 96, 'the style code has room for 96 different fronts'
plan = {k: HOUSES[k] if k in HOUSES else Polygon(SPEC['buildings'][k].get('outline', ())) for k in code}
missing = [k for k in HOUSES if k not in code and k not in SPEC['keep']['covered'] and k != 'KOM']     # covered: another entry's outline holds the building
print('fronts', len(rows), '| buildings with a source', sum('source' in b and not b.get('likely') for b in SPEC['buildings'].values()), '| likely, not seen', sum(b.get('likely', False) for b in SPEC['buildings'].values()), '| without an entry', missing)


def groups(i, n):
    """Connected faces of the mesh: every wall and every roof plane has its own corners."""
    root = np.arange(n)
    for _ in range(64):
        low = root[i].min(1)
        new = root.copy()
        for c in range(3):
            np.minimum.at(new, i[:, c], low)
        new = new[new]
        if (new == root).all():
            break
        root = new
    return root


def inside(p, n, i):
    """A point one metre behind the middle of each triangle: the city model and the map outlines differ by up to a metre."""
    v = n[i[:, 0]].astype(float) / 127
    return p[i].mean(1)[:, [0, 2]] - v[:, [0, 2]] * 1.1


def paint(p, n, s, i):
    """Style code and eaves height for every wall and roof inside a listed building."""
    s = s.reshape(-1, 2).copy()
    c = inside(p, n, i)
    root = groups(i, len(p))
    roofs = np.where(s[:, 0] > 63, s[:, 0] > 159, s[:, 0] > 31)
    for k, g in plan.items():
        hit = contains_xy(g.buffer(.4, join_style=2), c[:, 0], c[:, 1])
        for r in np.unique(root[i[hit, 0]]):
            v = np.flatnonzero(root == r)
            y = p[v, 1]
            if s[v[0], 0] < 64 and s[v[0], 0] % 32 not in SPEC['buildings'][k].get('only', range(32)):
                continue                               # a part that is drawn by hand in city.js
            if roofs[v[0]]:
                h, new = y.min(), 160
            else:                                      # a gable has two corners at the eaves and one at the ridge
                upper = y[y > y.min() + 1]
                h, new = np.median(upper) if len(upper) else y.max(), 64
            name, limit = SPEC['buildings'][k].get('upper', (k, 0))     # a different front for the parts above a height
            s[v] = new + code[name if h > limit else k], min(255, round(h * 4))
    return s


class Block:
    """New walls and roofs in the format of campus.bin."""

    def __init__(self):
        self.p, self.n, self.u, self.s, self.i = [], [], [], [], []

    def face(self, q, n, uv, st):
        a = len(self.p)
        self.p += q
        self.n += [n] * len(q)
        self.u += uv
        self.s += [st] * len(q)
        return a

    def tri(self, a, b, c):
        """Wound like the city model: the corner order runs along the normal."""
        q = [np.array(self.p[k]) for k in (a, b, c)]
        self.i += [a, b, c] if np.dot(np.cross(q[1] - q[0], q[2] - q[0]), self.n[a]) > 0 else [a, c, b]

    def house(self, g, eaves, rise, inset, k, style=None):
        wall, roof = style or (64 + k, 160 + k)
        ring = np.array(g.exterior.coords)[:-1]
        if not g.exterior.is_ccw:
            ring = ring[::-1]
        for a, b in zip(ring, np.roll(ring, -1, 0)):
            d = b - a
            w = float(np.hypot(*d))
            if w < .05:
                continue
            f = self.face([(a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], eaves, b[1]), (a[0], eaves, a[1])], (d[1] / w, 0, -d[0] / w), [(0, w), (w, w), (w, w), (0, w)], (wall, min(255, round(eaves * 4))))
            self.tri(f, f + 1, f + 2)
            self.tri(f, f + 2, f + 3)
        cap = g.buffer(-inset, join_style=2).simplify(.3) if rise else g
        pieces = [(q, True) for q in polygons(cap)] + ([(q, False) for q in polygons(g.difference(cap))] if rise else [])
        for q, flat in pieces:
            for t in constrained_delaunay_triangles(q).geoms:
                c = np.array(t.exterior.coords)[:3]
                y = [eaves + (rise if flat else rise * min(1, g.exterior.distance(Point(x)) / inset)) for x in c]
                v = [(x, h, z) for (x, z), h in zip(c, y)]
                n = np.cross(np.subtract(v[1], v[0]), np.subtract(v[2], v[0]))
                if np.linalg.norm(n) < 1e-6:
                    continue
                n = n / np.linalg.norm(n) * (1 if n[1] > 0 else -1)
                f = self.face(v, tuple(n), [(0, 0)] * 3, (roof, min(255, round(eaves * 4))))
                self.tri(f, f + 1, f + 2)


# ------------------------------------------------------------------ the part of the city model around the start
core_path = f'{HOME}/data.json'
core = json.load(open(core_path))
cc = core['city']
s = paint(b64(cc['p'], '<i2').reshape(-1, 3) * (cc.get('ps') or .02), b64(cc['n'], 'i1').reshape(-1, 3), b64(cc['s'], 'u1'), b64(cc['i'], '<u4' if cc['wide'] else '<u2').reshape(-1, 3))
cc['s'] = base64.b64encode(s.astype('u1').tobytes()).decode()
json.dump(core, open(core_path, 'w'), separators=(',', ':'), ensure_ascii=False)

# ------------------------------------------------------------------ the rest of the campus
head, A = read_bin(f'{CAMPUS}/campus.bin')
new = Block()
gone, above = [], {}
for r in SPEC['rebuilt']:
    k = r['building']
    area = Point(r['round'][:2]).buffer(r['round'][2], quad_segs=11) if 'round' in r else Polygon(r['outline']) if 'outline' in r else plan[k]
    gone.append(area.buffer(.8, join_style=2))
    if 'clear' in r:                                   # old walls of a building that has a new shape
        gone.append(Polygon(r['clear']))
        above[len(gone) - 1] = r.get('clear_above', -1)
    for q in polygons(area if 'round' in r else area.simplify(.25)):
        new.house(q, r['eaves'], r.get('rise', 0), r.get('inset', 5), code.get(k, 0), r.get('style'))     # style: codes of a front that city.js draws by hand
    for d in nav['dest']:
        if d['id'] == k:
            d['h'] = round(r['eaves'] + r.get('rise', 0), 1)
i = b64(cc['i'], '<u4' if cc['wide'] else '<u2').reshape(-1, 3)
low = [plan[r['building']].buffer(.8, join_style=2) for r in SPEC['rebuilt'] if r.get('lower')]     # lower than in the city model, so the old walls near the start go as well
if low:
    q = b64(cc['p'], '<i2').reshape(-1, 3) * (cc.get('ps') or .02)
    c = inside(q, b64(cc['n'], 'i1').reshape(-1, 3), i)
    root = groups(i, len(q))[i[:, 0]]
    cut = np.any([contains_xy(g, c[:, 0], c[:, 1]) for g in low], axis=0)
    i = i[~np.isin(root, root[cut])]
    cc['i'] = base64.b64encode(i.astype('<u4' if cc['wide'] else '<u2').tobytes()).decode()
    json.dump(core, open(core_path, 'w'), separators=(',', ':'), ensure_ascii=False)
around, B = read_bin(f'{CAMPUS}/around.bin')            # holds a colour for every corner of campus.bin, so it is cut and extended the same way
before = after = 0
for part in range(head['parts']):
    p, i = A[f'cp{part}'].reshape(-1, 3) * head['ps'], A[f'ci{part}'].reshape(-1, 3)
    before += len(i)
    normal = A[f'cn{part}'].reshape(-1, 3)
    c = inside(p, normal, i)
    ok = ~np.any([contains_xy(g, c[:, 0], c[:, 1]) & (p[i][:, :, 1].max(1) > above.get(j, -1)) for j, g in enumerate(gone)], axis=0)
    root = groups(i, len(p))[i[:, 0]]
    ok &= ~np.isin(root, root[~ok])                   # a wall goes as a whole
    i = i[ok]
    s = paint(p, normal, A[f'cs{part}'], i).ravel()
    A[f'cs{part}'] = s.astype('u1')
    used = np.unique(i)
    to = np.zeros(len(p), int)
    to[used] = np.arange(len(used))
    for n, w in (('cp', 3), ('cn', 3), ('cu', 2), ('cs', 2)):
        A[f'{n}{part}'] = A[f'{n}{part}'].reshape(-1, w)[used].ravel()
    f = B[f'cfcity{part}'].reshape(-1, 4)[used].copy()
    f[s.reshape(-1, 2)[used, 0] > 63] = 0
    i = to[i]
    if part == 0:
        f = np.append(f, np.zeros((len(new.p), 4), 'u1'), 0)
        n = len(used)
        A['cp0'] = np.append(A['cp0'], np.round(np.array(new.p) / head['ps']).astype('<i2').ravel())
        A['cn0'] = np.append(A['cn0'], np.round(np.array(new.n) * 127).astype('i1').ravel())
        A['cu0'] = np.append(A['cu0'], np.round(np.array(new.u) * 50).astype('<i2').ravel())
        A['cs0'] = np.append(A['cs0'], np.array(new.s, 'u1').ravel())
        i = np.append(i, np.array(new.i).reshape(-1, 3) + n, 0)
        assert n + len(new.p) < 65536
    B[f'cfcity{part}'] = f.ravel()
    A[f'ci{part}'] = i.astype('<u2').ravel()
    after += len(i)
write_bin(f'{CAMPUS}/campus.bin', head, A)
write_bin(f'{CAMPUS}/around.bin', around, B)
print('triangles in campus.bin', before, '->', after)
json.dump(nav, open(nav_path, 'w'), separators=(',', ':'), ensure_ascii=False)
open(f'{HOME}/fronts.js', 'w').write('// Written by tools/campus_fronts.py from data/campus_fronts.json: one row of 32 bytes per front (colours and measures).\n'
                                     f"export const FRONTS = '{base64.b64encode(b''.join(rows)).decode()}';\n")
