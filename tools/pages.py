# Writes site/buildings/index.html, a plain list of all buildings and lecture halls, and site/sitemap.xml.
# Search engines see only an empty picture in the 3D view; this page gives them (and everybody) the names as text.
# The app never loads it. Run it before each update of the website: python3 tools/pages.py
import datetime,html,json,os,re,sys
SITE=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'site')
URL='https://kit-walk.netlify.app/'
load=lambda p:json.load(open(os.path.join(SITE,p),encoding='utf8'))
def write(p,s):
    p=os.path.join(SITE,p);os.makedirs(os.path.dirname(p),exist_ok=True)
    old=open(p,encoding='utf8').read() if os.path.exists(p) else None
    if old!=s:open(p,'w',encoding='utf8').write(s)
    return old!=s
def page():
    e=html.escape;halls=load('data/halls.json')['halls'];rows=[];rooms={}
    dest=sorted(load('places/campus/nav.json')['dest'],key=lambda d:(not d['id'][0].isdigit(),d['id']))
    for d in dest:
        i=d['id'];extra=[x for x in re.sub(r'^Building [\d.]+','',d['s']).strip(' ·').replace(' · ',', ').split(', ') if x]
        extra=list(dict.fromkeys(h for h in extra+halls.get(i,[]) if h!=d['n']))
        for h in halls.get(i,[]):
            if 'örsaal' in h or h.startswith('HS '):rooms.setdefault(h,[]).append(d)
        if 'örsaal' in d['n'] and not any(h in d['n'] or d['n'] in h for h in halls.get(i,[])):rooms.setdefault(d['n'],[]).append(d)
        name='' if d['n']=='Building '+i else d['n'];number=re.search(r'[\d.]{4,}',d['s']);number=i if i[0].isdigit() else number[0] if number else ''
        rows.append(f'<li><a href="../#to={e(i)}">{"<b>"+e(number)+"</b> " if number else ""}{e(name) or "Building"}</a>'+(f'<span>{e(", ".join(extra))}</span>' if extra else '')+'</li>')
    order=lambda h:(h.startswith('HS '),h.startswith('Hörsaal'),h.lower())
    hall=[f'<li><a href="../#to={e(d["id"])}">{e(h)}</a><span>{e(d["n"] if d["id"] in d["n"] or not d["id"][0].isdigit() else d["id"]+" "+d["n"])}</span></li>' for h in sorted(rooms,key=order) for d in rooms[h]]
    return f'''<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<title>KIT Campus Süd: all building numbers and lecture halls</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="All {len(rows)} buildings and the lecture halls (Gebäude und Hörsäle) of KIT Campus Süd in Karlsruhe, by number and name. Tap one to see the way in 3D. Unofficial.">
<link rel="canonical" href="{URL}buildings/">
<style>
:root{{color-scheme:dark}}
body{{margin:0 auto;padding:24px 20px 48px;max-width:64rem;background:#101b22;color:#f3f5f4;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}}
h1{{font-size:clamp(26px,6vw,38px);line-height:1.1;margin:18px 0 10px;letter-spacing:-.01em}}h2{{font-size:20px;margin:36px 0 8px}}
p{{max-width:42rem;margin:0 0 10px}}a{{color:#7fd3c4;text-underline-offset:3px}}
ul{{list-style:none;margin:0;padding:0;columns:20rem;column-gap:32px}}
li{{break-inside:avoid;border-bottom:1px solid rgba(255,255,255,.14)}}
li a{{display:flex;gap:10px;padding:11px 0;color:inherit;text-decoration:none}}li a:hover{{color:#7fd3c4}}
li b{{flex:none;min-width:2.9rem;color:#7fd3c4;font-weight:600}}
li span{{display:block;margin:-9px 0 11px;font-size:14px;color:rgba(243,245,244,.72)}}
footer{{margin-top:40px;font-size:14px;color:rgba(243,245,244,.72)}}
</style></head><body>
<a href="../">Open the 3D campus</a>
<main>
<h1>Buildings and lecture halls at KIT Campus Süd</h1>
<p>All {len(rows)} places the 3D way-finder knows on Campus Süd (Campus South) of the Karlsruhe Institute of Technology, by number and name. Tap one to see the way there and walk it in 3D in your browser.</p>
<p lang="de">Alle Gebäude und Hörsäle am Campus Süd des KIT in Karlsruhe mit Nummer und Namen. Tippe auf ein Gebäude, um den Weg dorthin in 3D zu sehen und im Browser abzulaufen.</p>
<h2 id="buildings">Buildings</h2>
<ul>
{chr(10).join(rows)}
</ul>
<h2 id="halls">Lecture halls</h2>
<ul>
{chr(10).join(hall)}
</ul>
</main>
<footer>
<p>Unofficial student project, not affiliated with KIT. Something wrong or missing? <a href="https://github.com/BENEDICT9845/kit-campus-walk">Correct it on GitHub</a>; the project is open source.</p>
<p>Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Building names compared with KIT's public site plan.</p>
</footer>
</body></html>
'''
def sitemap():
    # the date changes only together with the pages
    day=datetime.date.today().isoformat()
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>{URL}</loc><lastmod>{day}</lastmod></url>
<url><loc>{URL}buildings/</loc><lastmod>{day}</lastmod></url>
</urlset>
'''
if __name__=='__main__':
    print('buildings/index.html','changed' if write('buildings/index.html',page()) else 'as before');write('sitemap.xml',sitemap())
