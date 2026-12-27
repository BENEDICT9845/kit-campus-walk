# Writes the real file sizes into the place module (used for honest loading progress). Run after any data rebuild.
import re,os
f='site/places/informatikom/index.js';s=open(f).read()
def fix(m):
    p=m.group(1);return f"['{p}', {os.path.getsize('site/'+p)}]"
s2=re.sub(r"\['(places/[^']+)', \d+\]",fix,s);open(f,'w').write(s2);print(re.findall(r"\['places/[^\]]+\]",s2))
