"""Typical wall colour of the houses along the campus edge, read from open 360-degree street photos.

    python3 around/fronts.py        needs around/fetch.py first; writes around/fronts.json

For each street front the script looks for photos taken in front of it with a free line of sight, samples the wall
above the ground floor, drops trees and sky, and keeps one average colour per building. No photo is stored in the
repository or shown in the app. Photos: Panoramax contributors, CC BY-SA 4.0."""
import io
import json
import math
import pickle
from concurrent.futures import ThreadPoolExecutor
from collections import Counter

import numpy as np
import urllib.request
from PIL import Image
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

from common import AGENT, CACHE, ROOT

EYE = 2.6                                              # the cameras were on a car or a bike helmet
B = pickle.load(open(f'{CACHE}/buildings.pkl', 'rb'))
photos = [p for p in json.load(open(f'{CACHE}/photos.json')) if p['fov'] == 360 and p['az'] is not None and p['lic'] == 'CC-BY-SA-4.0']
tree = STRtree([b['g'] for b in B])
ptree = STRtree([Point(p['x'], p['z']) for p in photos])
jobs = {}
for i, b in enumerate(B):
    if b['kit'] or not (b['in'] or b['vis'] > 0.05) or b['h'] < 4:
        continue
    found = []
    for t, r in b['F']:
        if t != 'W':
            continue
        q = np.array(r[0])
        lo = q[q[:, 2] < q[:, 2].min() + 0.5]
        w = max(((np.hypot(*(a[:2] - c[:2])), tuple(a[:2]), tuple(c[:2])) for a in lo for c in lo), default=(0,))
        hh = np.ptp(q[:, 2])
        if w[0] < 4 or hh < 4:
            continue
        a, c = np.array(w[1]), np.array(w[2])
        m = (a + c) / 2
        n = np.array([-(c - a)[1], (c - a)[0]]) / w[0]
        if b['g'].contains(Point(m + n * 0.6)):
            n = -n
        for k in ptree.query(Point(m).buffer(45)):
            p = photos[k]
            v = np.array([p['x'], p['z']]) - m
            d = np.hypot(*v)
            if d < 6 or d > 45 or v @ n < 0.45 * d:
                continue
            sight = LineString([m + n * 0.5, (p['x'], p['z'])])
            if any(j != i and B[j]['g'].buffer(-0.3).intersects(sight) for j in tree.query(sight)):
                continue
            found.append((abs(d - 16) - w[0] * 0.6 - (6 if p['date'] > '2025' else 0), k, a, c, hh))
    if found:
        found.sort(key=lambda f: f[0])
        seen, best = set(), []
        for f in found:
            if f[1] not in seen and len(best) < 4:
                seen.add(f[1])
                best.append(f)
        jobs[i] = best
need = Counter(f[1] for fs in jobs.values() for f in fs)
print(len(jobs), 'buildings with a view,', len(need), 'photos')
by_photo = {}
for i, fs in jobs.items():
    for f in fs:
        by_photo.setdefault(f[1], []).append((i, *f[2:]))


def sample(k):
    p, out = photos[k], []
    try:
        im = Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(p['sd'], headers=AGENT), timeout=60).read())).convert('RGB')
    except Exception as e:
        print('skipped', p['id'], e)
        return out
    A = np.asarray(im)
    H, W = A.shape[:2]
    for i, a, c, hh in by_photo[k]:
        u, y = np.meshgrid(np.linspace(.08, .92, 60), np.linspace(max(.3 * hh, min(4.5, .5 * hh)), .88 * hh, 40))
        x, z = a[0] + (c[0] - a[0]) * u - p['x'], a[1] + (c[1] - a[1]) * u - p['z']
        lon, lat = np.arctan2(x, -z) - math.radians(p['az']), np.arctan2(y - EYE, np.hypot(x, z))
        c_ = A[np.clip(((.5 - lat / math.pi) * H).astype(int), 0, H - 1), ((lon / (2 * math.pi) + .5) * W).astype(int) % W].reshape(-1, 3).astype(float)
        R, G, L = c_[:, 0], c_[:, 1], c_[:, 2]
        good = ~((G > R + 4) & (G > L + 4)) & ~((L > R + 18) & (L > 120)) & (c_.sum(1) > 90)
        if good.mean() < 0.45:
            continue
        c_ = c_[good]
        lum = c_ @ [.3, .59, .11]
        lo, hi = np.percentile(lum, [55, 85])
        out.append((i, *np.median(c_[(lum >= lo) & (lum <= hi)], axis=0), float(good.mean())))
    return out


got = {}
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(sample, by_photo):
        for i, *v in r:
            got.setdefault(i, []).append(v)
out = {}
for i, v in got.items():
    v = np.array(v)
    best = v[np.argsort(-(v[:, :3] @ [.3, .59, .11]) * v[:, 3])][:2]       # sunlit views show the paint, shaded ones the sky
    out[B[i]['k'][-8:]] = [int(round(t)) for t in best[:, :3].mean(0)]
json.dump(out, open(f'{ROOT}/around/fronts.json', 'w'), separators=(',', ':'), sort_keys=True)
print('colours for', len(out), 'buildings')
