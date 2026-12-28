# Where a visitor may walk: all open ground of the campus, up to one outline around it.
# Reads only files that are in this repository (nav.json, campus.bin, data.json), so anyone can run it:
#   python3 wide/ground.py        (run it after wide/nav.py or wide/world.py)
# Output: site/places/campus/area.json, coordinates in decimetres
#   outline  the edge of the walkable campus, one closed ring
#   ground   which square metres can be reached on foot: run lengths (closed, open, closed ...) row by row, 16 bit, base64
#   cut      numbers of the path pieces in nav.json that lead into or through a building: never used
#   links    [node, node, x, z, x, z ...] ways around those buildings over open ground
#   ends     {building: [x, z]} where a route ends if the door is unknown or cannot be reached: a corner or path next to it
#   exits    [x, z, dx, dz] where a mapped path leaves the outline: marked with a bar on the ground
#   low      [height, width, x, z, x, z ...] low walls in the middle of the campus, from data/centre.json
#   edges    number of path pieces in the nav.json this was made from (a check compares it)
import base64, heapq, json, math, os, struct
from collections import defaultdict
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLACES = os.path.join(ROOT, 'site', 'places')
PATH_WIDTH = 7.5      # metres to each side of a mapped path that always belong to the campus
GAP = 35              # open ground between paths up to twice this wide belongs to the campus
START = (137.0, 100.0)
CLEARANCE = 0.62      # how close a visitor gets to a wall (engine/walk.js)


def b64(s, t):
    return np.frombuffer(base64.b64decode(s), t)


def wall_lines(p, s, i, scale):
    """Bottom edges of wall triangles as [ax, az, bx, bz, height]; the same rule as wallSegments() in the app."""
    p, s, i = p.reshape(-1, 3) * scale, s.reshape(-1, 2), i.reshape(-1, 3)
    code = s[i[:, 0], 0]
    i = i[(code <= 31) | (code >= 64) & (code <= 159)]                  # walls, not roofs (codes: see city.js)
    out = []
    for e in range(3):
        a, b = p[i[:, e]], p[i[:, (e + 1) % 3]]
        m = (a[:, 1] < .6) & (b[:, 1] < .6) & (np.hypot(a[:, 0] - b[:, 0], a[:, 2] - b[:, 2]) > .05)
        out.append(np.c_[a[m][:, [0, 2]], b[m][:, [0, 2]], s[i[:, 0], 1][m] / 4])
    return np.vstack(out)


LOW = json.load(open(f'{ROOT}/data/centre.json'))['walls']


def load_walls():
    core = json.load(open(f'{PLACES}/informatikom/data.json'))['city']
    parts = [wall_lines(b64(core['p'], '<i2'), b64(core['s'], 'u1'), b64(core['i'], '<u2'), core.get('ps') or .02)]
    raw = open(f'{PLACES}/campus/campus.bin', 'rb').read()
    n = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + n])
    arr = lambda k: np.frombuffer(raw, head['arrays'][k][0], head['arrays'][k][2], 4 + n + head['arrays'][k][1])
    parts += [wall_lines(arr(f'cp{k}'), arr(f'cs{k}'), arr(f'ci{k}'), head['ps']) for k in range(head['parts'])]
    own = np.array(json.load(open(f'{ROOT}/ref/informatikom_walls.json'))['walls'])
    low = np.array([[*a, *b, w['height']] for w in LOW for a, b in zip(w['line'], w['line'][1:])])
    return np.vstack(parts + [np.c_[own, np.full(len(own), 8.)], low])


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]


nav = json.load(open(f'{PLACES}/campus/nav.json'))
N, E = b64(nav['nodes'], '<i2').reshape(-1, 2) / 10, b64(nav['edges'], '<u2').reshape(-1, 2)
W = load_walls()
lines = [LineString([N[a], N[b]]) for a, b in E]
houses = {d['id']: Polygon(np.array(d['p']).reshape(-1, 2) / 10).buffer(0) for d in nav['dest'] if len(d['p']) >= 6}

# ---- the outline: ground beside paths and buildings, with everything enclosed by it filled in
x0, z0, x1, z1 = nav['box']
near = unary_union(lines).buffer(PATH_WIDTH).union(Point(139.5, 91.5).buffer(31)).union(unary_union(list(houses.values())).buffer(6))
area = max(polygons(near.buffer(GAP).buffer(-GAP)), key=lambda p: p.area)
area = max(polygons(Polygon(area.exterior).intersection(box(x0 + 3, z0 + 3, x1 - 3, z1 - 3)).simplify(0.6)), key=lambda p: p.area)
print('walkable ground up to the outline: %.1f ha (%d corners); within %.1f m of a path: %.1f ha' % (
    area.area / 1e4, len(area.exterior.coords) - 1, PATH_WIDTH, unary_union(lines).buffer(PATH_WIDTH).area / 1e4))

# ---- raster of the ground that can really be reached on foot from the start
S = 4
size = ((x1 - x0) * S, (z1 - z0) * S)
px = lambda pts: [((x - x0) * S, (z - z0) * S) for x, z in pts]


def fill(g):
    im = Image.new('1', size)
    d = ImageDraw.Draw(im)
    for p in polygons(g):
        d.polygon(px(p.exterior.coords), fill=1)
        for q in p.interiors:
            d.polygon(px(q.coords), fill=0)
    return np.array(im)


def reachable(walls):
    im = Image.new('L', size, 255)
    d = ImageDraw.Draw(im)
    for w in walls:
        d.line(px([w[:2], w[2:4]]), fill=0)
    free = (ndi.distance_transform_edt(np.array(im) > 0) / S >= CLEARANCE) & fill(area)
    lab, _ = ndi.label(free)
    return lab == lab[int((START[1] - z0) * S), int((START[0] - x0) * S)]


# ---- check: no building of the model may be open to walk into
reach = reachable(W)
for i, p in houses.items():
    q = p.buffer(-2)
    if i != 'KOM' and not q.is_empty:                  # InformatiKOM's ground floor stands back under the upper floors
        share = (fill(q) & reach).sum() / S / S / q.area
        if share > 0.35:
            print('note: %s can be walked into (%.0f%% of its outline); fine if nothing is drawn there' % (i, min(share, 1) * 100))

# ---- path pieces that lead into or through a building are cut out
metre = reach[S // 2::S, S // 2::S]                     # the bit map the app gets: one cell per square metre


def on_ground(x, z, tol=1):
    """The same test as groundMap().ok() in the app: the point, or the metre next to it, is open."""
    r, c = math.floor(z - z0), math.floor(x - x0)
    return bool(metre[max(0, r - tol):r + tol + 1, max(0, c - tol):c + tol + 1].any())


def clear(a, b):
    n = max(1, math.ceil(math.dist(a, b) / 0.35))
    return all(on_ground(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1))


cut = [k for k, (a, b) in enumerate(E) if not clear(N[a], N[b])]
gone, adj = set(cut), defaultdict(list)
for k, (a, b) in enumerate(E):
    if k not in gone:
        adj[a].append(b)
        adj[b].append(a)
print('path pieces cut because they lead into a building', len(cut), 'of', len(E))

# ---- ways around: shortest line over open ground, keeping a little away from walls
F = 2                                                  # cells of half a metre
small = reach[:reach.shape[0] // F * F, :reach.shape[1] // F * F].reshape(reach.shape[0] // F, F, -1, F).all(axis=(1, 3))
room = ndi.distance_transform_edt(small) * F / S
Q = S / F


def around(a, b, limit):
    cell = lambda p: (int((p[1] - z0) * Q), int((p[0] - x0) * Q))

    def snap(p):
        r, c = cell(p)
        best = None
        for i in range(r - 4, r + 5):
            for j in range(c - 4, c + 5):
                if 0 <= i < small.shape[0] and 0 <= j < small.shape[1] and small[i, j]:
                    d = math.hypot(i - r, j - c)
                    if best is None or d < best[0]:
                        best = (d, (i, j))
        return best and best[1]
    s, t = snap(a), snap(b)
    if not s or not t:
        return None
    D, prev, heap = {s: 0}, {}, [(math.dist(s, t), s)]
    while heap:
        f, u = heapq.heappop(heap)
        if u == t:
            break
        if f / Q > limit:
            return None
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                v = (u[0] + di, u[1] + dj)
                if (di or dj) and 0 <= v[0] < small.shape[0] and 0 <= v[1] < small.shape[1] and small[v]:
                    w = D[u] + math.hypot(di, dj) * (1.6 if room[v] < 1.2 else 1)
                    if w < D.get(v, 1e9):
                        D[v], prev[v] = w, u
                        heapq.heappush(heap, (w + math.dist(v, t), v))
    if t not in D:
        return None
    way = [t]
    while way[-1] != s:
        way.append(prev[way[-1]])
    pts = [tuple(a)] + [((c + .5) / Q + x0, (r + .5) / Q + z0) for r, c in reversed(way)] + [tuple(b)]
    out, i = [pts[0]], 0                               # pull the line straight
    while i < len(pts) - 1:
        j = min(len(pts) - 1, i + 120)
        while j > i + 1 and not all(room[min(small.shape[0] - 1, int((pts[i][1] + (pts[j][1] - pts[i][1]) * k / 40 - z0) * Q)), min(small.shape[1] - 1, int((pts[i][0] + (pts[j][0] - pts[i][0]) * k / 40 - x0) * Q))] > 0.4 for k in range(1, 40)):
            j -= 1
        out.append(pts[j])
        i = j
    return out


length = lambda p: sum(math.dist(a, b) for a, b in zip(p, p[1:]))
links = []


def join(a, b, limit):
    way = around(N[a], N[b], limit)
    if not way or length(way) > limit:
        return False
    links.append((a, b, way))
    adj[a].append(b)
    adj[b].append(a)
    return True


def component(s):
    seen, todo = {s}, [s]
    while todo:
        for v in adj[todo.pop()]:
            if v not in seen:
                seen.add(v)
                todo.append(v)
    return seen


# where a cut chain of path pieces started and ended outside, connect those ends around the building
chain = defaultdict(list)
for k in cut:
    a, b = E[k]
    chain[a].append(b)
    chain[b].append(a)
done = set()
for s in list(chain):
    if s in done:
        continue
    group, todo = {s}, [s]
    while todo:
        for v in chain[todo.pop()]:
            if v not in group:
                group.add(v)
                todo.append(v)
    done |= group
    rim_nodes = [n for n in group if adj[n] and on_ground(*N[n])]
    for i, a in enumerate(rim_nodes):
        for b in sorted(rim_nodes[i + 1:], key=lambda n: math.dist(N[a], N[n]))[:3]:
            join(a, b, math.dist(N[a], N[b]) * 1.7 + 15)
main = component(nav['start'])
while True:                                            # parts that are still cut off
    rest = [n for n in range(len(N)) if n not in main and len(adj[n]) and on_ground(*N[n])]
    if not rest:
        break
    part = component(rest[0])
    pts, ids = np.array([N[n] for n in main]), list(main)
    pairs = []
    for a in part:
        if on_ground(*N[a]):
            d = np.hypot(*(pts - N[a]).T)
            for j in np.argsort(d)[:2]:
                pairs.append((d[j], a, ids[j]))
    if not any(join(a, b, d * 2.5 + 60) for d, a, b in sorted(pairs)[:6]):
        print('left out, no way there:', len(part), 'nodes near', N[rest[0]])
        for n in part:
            adj[n] = []
        continue
    main = component(nav['start'])
print('ways around buildings', len(links), '| nodes in use', len(main))

# ---- where routes end when the door is unknown, or is on a side the 3D model closes off
doors = json.load(open(f'{ROOT}/site/data/doors.json'))['doors']
pieces = [(N[a], N[b]) for k, (a, b) in enumerate(E) if k not in gone and a in main and b in main]
pieces += [(p, q) for _, _, way in links for p, q in zip(way, way[1:])]
piece_tree = STRtree([LineString(p) for p in pieces])
near_main = lambda n: n in main and on_ground(*N[n])
ends = {}
for d in nav['dest']:
    i, n = d['id'], d['node']
    known = d['sure'] >= 1 and near_main(n)
    if i in doors or known or i not in houses:
        continue
    p, best = houses[i], None
    for k in piece_tree.query(p.buffer(45)):
        ln = piece_tree.geometries[k]
        q = ln.interpolate(ln.project(nearest_points(ln, p)[0]))
        for x, z, corner in [(q.x, q.y, False)] + [(*pieces[k][e], True) for e in (0, 1)]:
            dist = p.distance(Point(x, z))
            if dist < 45 and on_ground(x, z, 0):
                score = dist - (6 if corner else 0)    # a corner or junction is easier to recognise than a point along a wall
                if best is None or score < best[0]:
                    best = (score, x, z, dist)
    if best is None:
        print('NO END FOR', i)
        continue
    ends[i] = [best[1], best[2]]
print('routes that end next to the building instead of at a door', len(ends))

# ---- ends of mapped paths that really leave the campus: move the bar onto the outline
exits, rim = [], area.exterior
for x, z, dx, dz in nav['exits']:
    ray = LineString([(x, z), (x + dx * 30, z + dz * 30)]).intersection(rim)
    pts = [ray] if ray.geom_type == 'Point' else [q for q in getattr(ray, 'geoms', []) if q.geom_type == 'Point']
    if pts:
        q = min(pts, key=lambda q: q.distance(Point(x, z)))
        if all(math.dist((q.x, q.y), e[:2]) > 9 for e in exits):
            exits.append([q.x, q.y, dx, dz])
print('path ends on the outline', len(exits), 'of', len(nav['exits']), '| the others lie inside the campus and are no longer marked')

# ---- reachable ground, one bit per square metre, as run lengths
grid = metre.ravel()
turns = np.flatnonzero(np.diff(grid.astype(np.int8))) + 1
runs, last = [], 0
for t in [*turns, len(grid)]:
    n = int(t) - last
    last = int(t)
    while n > 65535:
        runs += [65535, 0]
        n -= 65535
    runs.append(n)
if grid[0]:
    runs.insert(0, 0)
ground = base64.b64encode(np.array(runs, '<u2').tobytes()).decode()

dm = lambda v: int(round(v * 10))
ring = [dm(v) for q in list(rim.coords)[:-1] for v in q]
out = dict(edges=len(E), outline=ring, cut=cut,
           links=[[int(a), int(b)] + [dm(v) for q in way[1:-1] for v in q] for a, b, way in links],
           ends={i: [dm(a), dm(b)] for i, (a, b) in ends.items()}, ground=ground,
           exits=[[dm(a), dm(b), round(c, 2), round(d, 2)] for a, b, c, d in exits],
           low=[[dm(w['height']), dm(w['width'])] + [dm(v) for q in w['line'] for v in q] for w in LOW])
path = f'{PLACES}/campus/area.json'
json.dump(out, open(path, 'w'), separators=(',', ':'))
print('area.json', os.path.getsize(path), 'bytes')
