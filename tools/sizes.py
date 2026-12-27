# Run after any data rebuild: packs campus.bin and writes the real file sizes into the place module
# (used for the loading bar). python3 tools/sizes.py
import re,os,gzip
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for C in('site/places/campus/campus.bin','site/places/campus/around.bin'):open(C+'z','wb').write(gzip.compress(open(C,'rb').read(),9,mtime=0))
f='site/places/informatikom/index.js';s=open(f).read()
def fix(m):
    p=m.group(1);return f"['{p}', {os.path.getsize('site/'+p)}"
s2=re.sub(r"\['(places/[^']+)', \d+",fix,s);open(f,'w').write(s2);print(re.findall(r"\['places/[^\]]+",s2))
