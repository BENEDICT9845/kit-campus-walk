"""Shared helpers for the scripts that build what a visitor sees beyond the campus edge."""
import base64
import json
import math
import os
import struct

import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge, polygonize, unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'around', 'cache')          # downloads and intermediate files, not part of the repository
CAMPUS = os.path.join(ROOT, 'site', 'places', 'campus')
X0, Z0, X1, Z1 = -1210, -1105, 1090, 745               # metres, x east, z south, same origin as the whole app
AGENT = {'User-Agent': 'campus-surroundings/1.0'}

_there = Transformer.from_crs(4326, 25832, always_xy=True)
_back = Transformer.from_crs(25832, 4326, always_xy=True)
CX, CY = _there.transform(8.41638, 49.01189)


def xy(lon, lat):
    e, n = _there.transform(lon, lat)
    return e - CX, CY - n


def lonlat(x, z):
    return _back.transform(CX + x, CY - z)


def b64(s, t):
    return np.frombuffer(base64.b64decode(s), t)


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]


def lines(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type in ('LineString', 'LinearRing') and not p.is_empty]


def campus():
    """Outline of the walkable campus (polygon) and the open ground (bool raster, one metre)."""
    a = json.load(open(f'{CAMPUS}/area.json'))
    nav = json.load(open(f'{CAMPUS}/nav.json'))
    x0, z0, x1, z1 = nav['box']
    runs = b64(a['ground'], '<u2')
    grid = np.repeat(np.arange(len(runs)) % 2, runs).reshape(z1 - z0, x1 - x0).astype(bool)
    houses = {d['id']: Polygon(np.array(d['p']).reshape(-1, 2) / 10).buffer(0) for d in nav['dest'] if len(d['p']) >= 6}
    return Polygon(np.array(a['outline']).reshape(-1, 2) / 10).buffer(0), grid, (x0, z0), houses


def read_bin(path):
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + n])
    arrays = {k: np.frombuffer(raw, t, c, 4 + n + o) for k, (t, o, c) in head.pop('arrays').items()}
    return head, arrays


def write_bin(path, head, arrays):
    blob, index = b'', {}
    for k, a in arrays.items():
        blob += b'\0' * (-len(blob) % 4)
        index[k] = [a.dtype.str, len(blob), a.size]
        blob += np.ascontiguousarray(a).tobytes()
    h = json.dumps(dict(head, arrays=index), separators=(',', ':')).encode()
    h += b' ' * (-len(h) % 4)
    open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob)


class Map:
    """OpenStreetMap objects around the campus as shapely geometry in metres."""

    def __init__(self):
        self.items = []
        for e in json.load(open(f'{CACHE}/osm.json'))['elements']:
            t = e.get('tags', {})
            g = None
            if e['type'] == 'node':
                g = Point(xy(e['lon'], e['lat']))
            elif e['type'] == 'way':
                p = [xy(q['lon'], q['lat']) for q in e['geometry']]
                if len(p) > 3 and p[0] == p[-1] and ('highway' not in t or t.get('area') == 'yes') and 'barrier' not in t and 'railway' not in t:
                    g = Polygon(p).buffer(0)
                elif len(p) > 1:
                    g = LineString(p)
            else:
                rings = {'outer': [], 'inner': []}
                for m in e['members']:
                    if m.get('geometry') and len(m['geometry']) > 1 and m.get('role') in ('outer', 'inner', ''):
                        rings[m['role'] or 'outer'].append(LineString([xy(q['lon'], q['lat']) for q in m['geometry']]))
                if rings['outer'] and t.get('type') == 'multipolygon':
                    g = unary_union(list(polygonize(linemerge(rings['outer']))))
                    if rings['inner']:
                        g = g.difference(unary_union(list(polygonize(linemerge(rings['inner'])))))
            if g is not None and not g.is_empty:
                self.items.append((e['id'], t, g))

    def __iter__(self):
        return iter(self.items)


def ground_level(t):
    return not t.get('indoor') and t.get('tunnel') in (None, 'no') and t.get('location') != 'underground' and t.get('level', '0') in ('0', '') \
        and not str(t.get('layer', '0')).startswith('-') and t.get('covered') != 'yes'


def number(v):
    try:
        return float(str(v).replace(',', '.').split()[0].replace('m', ''))
    except (ValueError, IndexError):
        return None
