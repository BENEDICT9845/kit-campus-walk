"""Adds the numbered buildings the map data misses, and corrects names and outlines: data/buildings.json -> nav.json.

Run after wide/nav.py:  python3 tools/buildings.py     then wide/ground.py and tools/sizes.py
It can be run again at any time and changes nothing but the list of destinations; paths stay as they are.
"""
import json
import os
import re
import sys

import numpy as np
from shapely import contains_xy
from shapely.geometry import Polygon

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'around'))
from common import CAMPUS, ROOT, b64, read_bin  # noqa: E402

SPEC = json.load(open(f'{ROOT}/data/buildings.json', encoding='utf8'))
path = f'{CAMPUS}/nav.json'
nav = json.load(open(path, encoding='utf8'))
nodes = b64(nav['nodes'], '<i2').reshape(-1, 2) / 10

# corners of all walls with the height of their building, from the finished models
corners = []
if os.path.exists(f'{CAMPUS}/campus.bin'):
    head, A = read_bin(f'{CAMPUS}/campus.bin')
    parts = [(A[f'cp{k}'].reshape(-1, 3) * head['ps'], A[f'cs{k}']) for k in range(head['parts'])]
    core = json.load(open(f'{ROOT}/site/places/informatikom/data.json'))['city']
    parts.append((b64(core['p'], '<i2').reshape(-1, 3) * (core.get('ps') or .02), b64(core['s'], 'u1')))
    corners = np.vstack([np.c_[p[:, 0], p[:, 2], p[:, 1]] for p, _ in parts])


def height(p):
    if not len(corners):
        return 8.0
    x0, z0, x1, z1 = p.bounds
    c = corners[(corners[:, 0] > x0 - 1) & (corners[:, 0] < x1 + 1) & (corners[:, 1] > z0 - 1) & (corners[:, 1] < z1 + 1)]
    c = c[contains_xy(p.buffer(-.3), c[:, 0], c[:, 1])] if contains_xy(p.buffer(-.3), c[:, 0], c[:, 1]).any() else c[contains_xy(p.buffer(1), c[:, 0], c[:, 1])]
    return round(float(c[:, 2].max()), 1) if len(c) else 8.0


def shape(d, outline):
    p = Polygon(outline)
    assert p.is_valid, d['id'] + ': the outline crosses itself'
    x0, z0, x1, z1 = p.bounds
    d.update(x=round(p.centroid.x, 1), z=round(p.centroid.y, 1), w=round(max(x1 - x0, z1 - z0), 1), p=[int(round(v * 10)) for q in outline for v in q])
    return p


def words(d, o):
    q = d['q']
    if o.get('drop'):
        q = q.replace(o['drop'], ' ')
    if 'name' in o:
        d['n'] = o['name'] or 'Building ' + d['id']
        if o['name'].lower() not in q:
            q += ' ' + o['name'].lower()
    if o.get('search') and o['search'] not in q:
        q += ' ' + o['search']
    d['q'] = re.sub(r'\s+', ' ', q).strip()
    if 'sub' in o:
        d['s'] = o['sub']
    if 'shown' in o:
        d['no'] = o['shown']


dest = {d['id']: d for d in nav['dest'] if d['id'] not in SPEC['add']}
for i, o in SPEC['add'].items():
    d = dict(id=i, n='Building ' + i, s='Building ' + i, q=f'{i} {i.replace(".", "")}'.lower(), x=0, z=0, node=0, sure=0, lk=0, e=None, h=0, w=0, p=[])
    p = shape(d, o['outline'])
    d['node'] = int(np.argmin(np.hypot(nodes[:, 0] - d['x'], nodes[:, 1] - d['z'])))      # wide/ground.py finds the real end of the route
    d['h'] = height(p)
    words(d, o)
    dest[i] = d
for i, o in SPEC['change'].items():
    if i not in dest:
        sys.exit(f'data/buildings.json, change: there is no building {i}')
    if 'outline' in o:
        shape(dest[i], o['outline'])
    words(dest[i], o)
nav['dest'] = [dest[i] for i in sorted(dest)]
json.dump(nav, open(path, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
print('destinations', len(dest), '| added', len(SPEC['add']), '| changed', len(SPEC['change']))
