# Checks the files people edit by hand and the download size. Needs only Python: python3 tools/check_data.py
import base64, gzip, hashlib, json, math, os, re, struct, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, 'site')
errors, notes = [], []


def load(path):
    def pairs(items):
        seen = {}
        for k, v in items:
            if k in seen:
                errors.append(f'{path}: "{k}" appears twice, the first one would be lost')
            seen[k] = v
        return seen
    try:
        return json.load(open(os.path.join(ROOT, path), encoding='utf8'), object_pairs_hook=pairs)
    except json.JSONDecodeError as e:
        errors.append(f'{path}: not valid JSON, line {e.lineno}: {e.msg}. Often a missing or extra comma.')


nav, area = load('site/places/campus/nav.json'), load('site/places/campus/area.json')
doors, halls = load('site/data/doors.json'), load('site/data/halls.json')
dest = {d['id']: d for d in nav['dest']}
g = nav['geo']


def outline_distance(p, x, z):
    best, inside = 1e9, False
    for i in range(0, len(p), 2):
        ax, az, bx, bz = p[i - 2] / 10, p[i - 1] / 10, p[i] / 10, p[i + 1] / 10
        ex, ez = bx - ax, bz - az
        t = max(0, min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez or 1)))
        best = min(best, math.hypot(x - ax - ex * t, z - az - ez * t))
        if (az > z) != (bz > z) and x < ex * (z - az) / (ez or 1e-9) + ax:
            inside = not inside
    return -best if inside else best


runs, bits, on = base64.b64decode(area['ground']), bytearray(), 0
for (n,) in struct.iter_unpack('<H', runs):
    bits += bytes([on]) * n
    on ^= 1
x0, z0, x1, z1 = nav['box']


def open_ground(x, z, r):
    c, q = int(x - x0), int(z - z0)
    return any(bits[j * (x1 - x0) + i] for j in range(max(0, q - r), min(z1 - z0, q + r + 1)) for i in range(max(0, c - r), min(x1 - x0, c + r + 1)))


for i, d in (doors or {}).get('doors', {}).items():
    where = f'site/data/doors.json, {i}'
    if i not in dest:
        errors.append(f'{where}: there is no building with this number')
        continue
    if not all(isinstance(d.get(k), (int, float)) for k in ('lat', 'lon')):
        errors.append(f'{where}: needs "lat" and "lon" as numbers')
        continue
    if d.get('kind', 'confirmed') not in ('confirmed', 'likely', 'near'):
        errors.append(f'{where}: "kind" must be confirmed, likely or near')
    if not d.get('by'):
        errors.append(f'{where}: "by" is missing (a name or handle)')
    a, b = d['lon'] - g[0], d['lat'] - g[1]
    q = outline_distance(dest[i]['p'], g[2] * a + g[3] * b, g[4] * a + g[5] * b)
    if q > 45:
        errors.append(f'{where}: the point is {q:.0f} m away from the building. Are lat and lon swapped, or is it another building?')
    elif q < -3 and i != 'KOM':
        errors.append(f'{where}: the point is {-q:.0f} m inside the building; use the spot in front of the door')
    elif not open_ground(g[2] * a + g[3] * b, g[4] * a + g[5] * b, 6):
        errors.append(f'{where}: this point cannot be reached on foot in the 3D model; use the nearest open spot')
for i, names in (halls or {}).get('halls', {}).items():
    if i not in dest:
        errors.append(f'site/data/halls.json, {i}: there is no building with this number')
    elif not isinstance(names, list) or not all(isinstance(n, str) and n.strip() for n in names):
        errors.append(f'site/data/halls.json, {i}: must be a list of names')

fixes = load('data/buildings.json')
for i, b in (fixes or {}).get('add', {}).items():
    if i not in dest or dest[i]['n'] != (b.get('name') or 'Building ' + i):
        errors.append(f'data/buildings.json, {i}: not in nav.json yet: run python3 tools/buildings.py, then wide/ground.py and tools/sizes.py')

if area['edges'] != len(base64.b64decode(nav['edges'])) // 4:
    errors.append('area.json does not belong to this nav.json: run python3 wide/ground.py')

# what a phone downloads: text is compressed by the web host, pictures and packed data are not
for name in ('campus', 'around'):
    binary = open(os.path.join(SITE, f'places/campus/{name}.bin'), 'rb').read()
    if gzip.decompress(open(os.path.join(SITE, f'places/campus/{name}.binz'), 'rb').read()) != binary:
        errors.append(f'{name}.binz is out of date: run python3 tools/sizes.py')
total = first = 0
for folder, _, files in os.walk(SITE):
    for f in files:
        p = os.path.join(folder, f)
        if f in ('campus.bin', 'around.bin', 'LICENSE', 'robots.txt', 'sitemap.xml') or folder.endswith('buildings'):      # not loaded by the app
            continue
        raw = open(p, 'rb').read()
        # the start screen shows one of its two pictures; share.jpg is only fetched by apps that show a preview of the link
        if f == 'share.jpg' or f == min(('tall.webp', 'wide.webp'), key=lambda q: os.path.getsize(os.path.join(SITE, 'start', q))):
            continue
        n = len(gzip.compress(raw, 6)) if f.endswith(('.js', '.json', '.html', '.css', '.svg')) else len(raw)
        total += n
        first += 0 if f in ('campus.binz', 'around.binz', 'around.webp', 'around.js', 'wide.webp', 'mask.webp') else n
print(f'download: {total / 1e6:.2f} MB in total, {first / 1e6:.2f} MB until the first view')
if total > 2.4e6 or first > 1.2e6:
    errors.append('too large for phones: the limits are 2.4 MB in total and 1.2 MB until the first view')

# everything comes from the site itself: no scripts, pictures or trackers from elsewhere, and three.js as released (npm three@0.180.0)
KNOWN = {'kit-walk.netlify.app', 'www.w3.org', 'creativecommons.org', 'github.com', 'www.govdata.de', 'www.openstreetmap.org', 'schema.org'}      # only links to click, and the site itself for the link preview
THREE = {'three.core.min.js': '61ba0df005b05991361d040d8ff670e1aadfd0ce7aeebd1fdb0725957a8957de',
         'three.module.min.js': 'e2b5ee6bccd38fd6d8a2428546b83c5f2426d84b152ef82be8055556e3b40eb6'}
for folder, _, files in os.walk(SITE):
    for f in files:
        p = os.path.join(folder, f)
        name = os.path.relpath(p, ROOT)
        if f in THREE:
            if hashlib.sha256(open(p, 'rb').read()).hexdigest() != THREE[f]:
                errors.append(f'{name}: not the released three.js')
        elif f.endswith(('.js', '.html', '.json', '.css', '.svg')):
            hosts = set(re.findall(r'(?:https?|wss?):(?:\\?/){2}([\w.-]+)', open(p, encoding='utf8').read()))
            for h in sorted(hosts - KNOWN):
                errors.append(f'{name}: new web address {h}. The site loads nothing from other hosts; if it is only a link to click, add it to KNOWN in tools/check_data.py')
kinds = {}
for i, d in dest.items():
    o = (doors or {}).get('doors', {}).get(i)
    k = o.get('kind', 'confirmed') if o else 'near' if i in area['ends'] else 'confirmed' if d['sure'] and not d['lk'] else 'likely' if d['lk'] else 'near'
    kinds[k] = kinds.get(k, 0) + 1
print('doors:', ', '.join(f'{v} {k}' for k, v in sorted(kinds.items())), 'of', len(dest))
for e in errors:
    print('PROBLEM:', e)
print('data ok' if not errors else f'{len(errors)} problem(s)')
sys.exit(bool(errors))
