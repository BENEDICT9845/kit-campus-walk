"""Corrects the trees in the middle of the campus, from data/centre.json.

Run after tools/build_core.py, then tools/sizes.py:  python3 tools/centre.py
It can be run again at any time: trees that are already gone or already there are left alone.
"""
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = f'{ROOT}/site/places/informatikom/data.json'
spec = json.load(open(f'{ROOT}/data/centre.json'))
data = json.load(open(PATH))
trees = data['trees']
free = []                                              # a removed tree makes room for a new one, so the others keep their look
for x, z in spec['remove']:
    k = min(range(len(trees)), key=lambda i: math.hypot(trees[i][0] - x, trees[i][1] - z))
    if math.hypot(trees[k][0] - x, trees[k][1] - z) < 2 and k not in free and trees[k] not in spec['add']:
        free.append(k)
new = [t for t in spec['add'] if t not in trees]
gone = len(free)
while free and new:
    trees[free.pop()] = new.pop()
trees += new
for k in sorted(free, reverse=True):
    del trees[k]
json.dump(data, open(PATH, 'w'), separators=(',', ':'), ensure_ascii=False)
print('trees', len(trees), '| removed', gone, '| listed as missing', len(spec['add']))
