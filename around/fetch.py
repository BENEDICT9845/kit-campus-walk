"""Downloads what around/build.py needs into around/cache (about 80 MB, not part of the repository).

    python3 around/fetch.py path/to/cityjson_archive.zip      everything (see DATA.md for the city's 3D building model)
    python3 around/fetch.py photo map streetphotos            only some parts: photo, map, streetphotos, houses ZIP

Sources and licences: DATA.md."""
import io
import json
import math
import os
import pickle
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw

from common import AGENT, CACHE, CX, CY, X0, X1, Z0, Z1, Point, Polygon, campus, lonlat, polygons, unary_union, xy

DOP = 'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C?'
OSM = 'https://api.openstreetmap.org/api/0.6/map.json?bbox='
PANORAMAX = 'https://api.panoramax.xyz/api/search?'


def get(url, tries=4):
    for t in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120).read()
        except urllib.error.HTTPError as e:
            if e.code == 400 or t == tries - 1:
                raise
        except OSError:
            if t == tries - 1:
                raise
        time.sleep(4 * (t + 1))


def photo():
    """Aerial photo of the State of Baden-Wuerttemberg, 20 cm per pixel."""
    names = re.findall(r'<Name>([^<]+)</Name>', get(DOP + 'SERVICE=WMS&REQUEST=GetCapabilities').decode('utf8', 'replace'))
    layer = next(n for n in names[1:] if 'DOP' in n.upper())
    w, h = 460, 370
    out = Image.new('RGB', ((X1 - X0) * 5, (Z1 - Z0) * 5))

    def tile(p):
        x, z = p
        q = dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS=layer, STYLES='', CRS='EPSG:25832', BBOX=f'{CX + x},{CY - z - h},{CX + x + w},{CY - z}', WIDTH=w * 5, HEIGHT=h * 5, FORMAT='image/jpeg')
        return p, Image.open(io.BytesIO(get(DOP + urllib.parse.urlencode(q)))).convert('RGB')

    with ThreadPoolExecutor(3) as ex:
        for (x, z), im in ex.map(tile, [(x, z) for x in range(X0, X1, w) for z in range(Z0, Z1, h)]):
            out.paste(im, ((x - X0) * 5, (z - Z0) * 5))
    out.save(f'{CACHE}/aerial.jpg', quality=93)
    print('aerial photo', out.size)


def degrees(x0, z0, x1, z1):
    (w, s), (e, n) = lonlat(x0, z1), lonlat(x1, z0)
    return f'{w:.6f},{s:.6f},{e:.6f},{n:.6f}'


def map_():
    """OpenStreetMap, in small pieces, written the way Overpass writes "out body geom"."""
    def piece(b, depth=0):
        try:
            return json.loads(get(OSM + degrees(*b)))['elements']
        except urllib.error.HTTPError as e:
            if e.code != 400 or depth > 3:
                raise
            x, z = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2                 # too many points in one piece
            return sum((piece(q, depth + 1) for q in ((b[0], b[1], x, z), (x, b[1], b[2], z), (b[0], z, x, b[3]), (x, z, b[2], b[3]))), [])

    w, h, found = (X1 - X0) / 4, (Z1 - Z0) / 3, {}
    with ThreadPoolExecutor(2) as ex:
        for r in ex.map(piece, [(X0 + i * w, Z0 + j * h, X0 + (i + 1) * w, Z0 + (j + 1) * h) for i in range(4) for j in range(3)]):
            found.update(((e['type'], e['id']), e) for e in r)
    line = lambda way: [{'lat': n['lat'], 'lon': n['lon']} for n in (found.get(('node', k)) for k in way['nodes']) if n]
    out = []
    for (kind, _), e in found.items():
        if not e.get('tags'):
            continue
        if kind == 'way':
            e = dict(e, geometry=line(e))
        elif kind == 'relation':
            e = dict(e, members=[dict(m, geometry=line(found['way', m['ref']])) if m['type'] == 'way' and ('way', m['ref']) in found else m for m in e['members']])
        out.append(e)
    json.dump({'elements': out}, open(f'{CACHE}/osm.json', 'w'))
    print('map: things', len(out))


def streetphotos():
    """List of open street-level photos (Panoramax). The photos themselves are read by around/fronts.py."""
    n, size, out = 6, 1000, {}
    w, h = (X1 - X0) / n, (Z1 - Z0) / n

    def piece(b, depth=0):
        r = json.loads(get(PANORAMAX + urllib.parse.urlencode(dict(bbox=degrees(*b), limit=size))))['features']
        if len(r) < size or depth > 4:
            return r
        x, z = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
        return sum((piece(q, depth + 1) for q in ((b[0], b[1], x, z), (x, b[1], b[2], z), (b[0], z, x, b[3]), (x, z, b[2], b[3]))), [])

    with ThreadPoolExecutor(3) as ex:
        for r in ex.map(piece, [(X0 + i * w, Z0 + j * h, X0 + (i + 1) * w, Z0 + (j + 1) * h) for i in range(n) for j in range(n)]):
            for f in r:
                p = f['properties']
                lon, lat = f['geometry']['coordinates'][:2]
                x, z = xy(lon, lat)
                by = next((q.get('name') for q in f.get('providers', [])[::-1] if q.get('name')), None)
                out[f['id']] = dict(id=f['id'], lon=lon, lat=lat, az=p.get('view:azimuth'), fov=p.get('pers:interior_orientation', {}).get('field_of_view'), date=(p.get('datetime') or '')[:10], by=by, lic=p.get('license'), sd=f['assets']['sd']['href'], x=x, z=z)
    json.dump(list(out.values()), open(f'{CACHE}/photos.json', 'w'))
    print('street photos listed', len(out))


def houses(archive):
    """The city's 3D building model: every house in the area, and how much of it can be seen from the campus."""
    P, grid, (gx, gz), kit = campus()
    kit = unary_union(list(kit.values()))
    B = []
    z = zipfile.ZipFile(archive)
    for name in z.namelist():
        m = re.search(r'_(\d{6})_(\d{7})\.json$', name)
        if not m or not (CX + X0 - 1000 < int(m[1]) < CX + X1 and CY - Z1 - 1000 < int(m[2]) < CY - Z0):
            continue
        d = json.loads(z.read(name))
        t = d.get('transform', {'scale': [1, 1, 1], 'translate': [0, 0, 0]})
        s, o, V = t['scale'], t['translate'], d['vertices']
        at = lambda i: (round(V[i][0] * s[0] + o[0] - CX, 2), round(CY - V[i][1] * s[1] - o[1], 2), round(V[i][2] * s[2] + o[2], 2))
        for key, thing in d['CityObjects'].items():
            F = []
            for g in thing.get('geometry', []):
                solid = g['type'] == 'Solid'
                shell, value = (g['boundaries'][0], g['semantics']['values'][0]) if solid else (g['boundaries'], g['semantics']['values'])
                F += [(g['semantics']['surfaces'][q]['type'][0], [[at(i) for i in r] for r in face]) for face, q in zip(shell, value)]
            ground = [p for p in (Polygon([v[:2] for v in r[0]]).buffer(0) for q, r in F if q == 'G' and len(r[0]) > 3) if p.area > 1]
            if not ground:
                continue
            g, tops = unary_union(ground), [v[2] for _, r in F for v in r[0]]
            c = g.centroid
            if X0 < c.x < X1 and Z0 < c.y < Z1:
                B.append(dict(k=key.split('_')[-1], F=F, g=g, z0=min(tops), h=max(tops) - min(tops), roof=thing.get('attributes', {}).get('dachtypen_liste_bezeichnungen') or '',
                              dist=g.distance(P), kit=g.intersection(kit).area > .4 * g.area, **{'in': g.intersects(P)}))
    # look around from open ground on the campus: one ray every half degree over a height map of the houses
    W, H = X1 - X0, Z1 - Z0
    height, number = Image.new('F', (W, H), 0), Image.new('I', (W, H), 0)
    for i, b in sorted(enumerate(B), key=lambda q: q[1]['h']):
        for p in polygons(b['g']):
            r = [(x - X0, y - Z0) for x, y in p.exterior.coords]
            ImageDraw.Draw(height).polygon(r, fill=float(b['h']))
            ImageDraw.Draw(number).polygon(r, fill=i + 1)
    height, number = np.array(height), np.array(number)
    eyes = [(gx + i + .5, gz + j + .5) for j in range(6, grid.shape[0], 12) for i in range(6, grid.shape[1], 12) if grid[j, i]]
    eyes = [v for v in eyes if P.exterior.distance(Point(v)) < 14 or (int(v[0]) // 12 + int(v[1]) // 12) % 3 == 0]
    ang = np.arange(0, 2 * math.pi, math.pi / 360)
    far = np.r_[np.arange(2, 200, 1.), np.arange(200, 900, 2.)]
    best = np.zeros(len(B) + 1)
    for x, y in eyes:
        i, j = x + np.outer(np.sin(ang), far) - X0, y - np.outer(np.cos(ang), far) - Z0
        ok = (i >= 0) & (i < W) & (j >= 0) & (j < H)
        i, j = np.where(ok, i, 0).astype(int), np.where(ok, j, 0).astype(int)
        up = np.where(ok & (height[j, i] >= 2), (height[j, i] - 1.65) / far, -1)
        before = np.maximum.accumulate(np.c_[np.full(len(ang), .004), up], axis=1)[:, :-1]
        best = np.maximum(best, np.bincount(np.where(ok, number[j, i], 0).ravel(), np.maximum(up - before, 0).ravel(), len(B) + 1))
    for i, b in enumerate(B):
        b['vis'] = float(best[i + 1])                  # height above what stands in front, added up over the directions
    pickle.dump(B, open(f'{CACHE}/buildings.pkl', 'wb'))
    print('houses', len(B), '| seen from the campus', sum(b['vis'] > .04 for b in B))


if __name__ == '__main__':
    os.makedirs(CACHE, exist_ok=True)
    todo = sys.argv[1:]
    archive = next((a for a in todo if a.endswith('.zip')), None)
    parts = [a for a in todo if a != archive]
    if not todo or not archive and not parts:
        sys.exit(__doc__)
    for name, job in (('photo', photo), ('map', map_), ('streetphotos', streetphotos)):
        if not parts or name in parts:
            job()
    if archive:
        houses(archive)
