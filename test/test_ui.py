# Interface and behaviour tests in headless Chromium (software GL). Run from the project folder: python3 test/test_ui.py
# One part only, for example to run parts side by side (each with its own KIT_PORT): python3 test/test_ui.py phone | small | laptop | campus
import asyncio,sys,json,math,os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'tools'))
from kit import *
from playwright.async_api import async_playwright
OUT=ROOT+'/shots/';os.makedirs(OUT,exist_ok=True)
SMALL="[...document.querySelectorAll('body *')].filter(e=>e.offsetParent&&e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType==3&&n.nodeValue.trim())&&parseFloat(getComputedStyle(e).fontSize)<13).map(e=>e.id||e.className||e.tagName)"
SIZES=dict(phone=(390,844,True,2),small=(360,640,True,2),laptop=(1280,800,False,1));PARTS=sys.argv[1:] or [*SIZES,'campus']
assert all(p in SIZES or p=='campus' for p in PARTS),'parts: phone small laptop campus'
async def until(g,test,why,secs=90):
    # a slow computer draws few pictures, so wait for what should happen instead of for a fixed time
    for _ in range(secs*4):
        s=await g.evaluate('__state()')
        if test(s):return s
        await g.wait_for_timeout(250)
    raise AssertionError(why)
async def sources(g,button):
    # one tap away from the start screen and from inside the app: who made the data, and under which licence
    await g.click(button);txt=await g.inner_text('#about');assert all(w in txt for w in('OpenStreetMap','Stadt Karlsruhe','LGL-BW','Panoramax','Open source','not affiliated with KIT')),txt
    assert not await g.evaluate(SMALL);await g.click('#aboutX');assert not await g.evaluate("document.getElementById('about').open")
# nothing cut off at the edges, nothing on top of each other
START_FITS='''()=>{const R=[...document.querySelectorAll('#start>:not(picture):not(#note)')].map(e=>[e.id||e.tagName,e.getBoundingClientRect()]);
 return R.every(([n,r])=>r.top>=0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight)&&R.every(([n,a],i)=>R.every(([m,b],j)=>j<=i||a.bottom<=b.top+1||b.bottom<=a.top+1||a.right<=b.left+1||b.right<=a.left+1))}'''
turned=lambda a:lambda s:abs(s['bearing']-a['bearing'])>5
moved=lambda a:lambda s:math.hypot(s['x']-a['x'],s['z']-a['z'])>0.3
# a connection that breaks for a moment, one that stays away, and a program file that does not arrive
async def connection(pw):
    for what,often,ok in(("nav.json",1,True),("nav.json",99,False),("engine/walk.js",99,False)):
        n=[0]
        async def lose(r):
            n[0]+=1
            await (r.abort("connectionreset") if n[0]<=often else r.continue_())
        b=await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None,args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]);g=await b.new_page(viewport={"width":360,"height":640});await g.route("**/*"+what,lose)
        await g.goto(f"http://127.0.0.1:{PORT}/index.html");await g.wait_for_function("!document.getElementById('go').disabled",timeout=120000);t=await g.inner_text("#go");m=await g.inner_text("#note");print("connection",what,often,"asked",n[0],t,"|",m)
        assert t==("Start walking" if ok else "Try again") and (ok or "interrupted" in m),(what,t,m);await b.close()
async def main():
    srv=serve();res={}
    async with async_playwright() as pw:
        for W,H,mob,dpr in[SIZES[p] for p in PARTS if p in SIZES]:
            log=[];b,c,g,log=await open_page(pw,W,H,mobile=mob,dpr=dpr,debug=False,log=log);tag=f'{W}x{H}'
            await g.wait_for_timeout(400);await g.screenshot(path=f'{OUT}start_{tag}.jpg',type='jpeg',quality=85)
            txt=await g.inner_text('#start');assert 'Find your building' in txt and 'not affiliated with KIT' in txt and 'OpenStreetMap' in txt and ('Left thumb' in txt)==mob and ('W A S D' in txt)!=mob,txt
            assert await g.evaluate(START_FITS),'the start screen does not fit'
            await sources(g,'#bInfo')
            if mob:
                # the plain list for search engines: every building, and its links open the app with that building
                n=len(json.load(open(ROOT+'/site/places/campus/nav.json'))['dest']);q=await c.new_page();await q.goto(f'http://127.0.0.1:{PORT}/buildings/');assert await q.locator('#buildings+ul li').count()==n,'run python3 tools/pages.py'
                assert await q.get_attribute('a:has-text("Audimax")','href')=='../#to=30.95' and await q.evaluate('document.documentElement.scrollWidth<=innerWidth');await q.close()
            await g.wait_for_function("!document.getElementById('go').disabled",timeout=240000)
            await g.click('#go');await g.wait_for_timeout(2500)
            s0=await g.evaluate('__state()');r={'start':s0};assert s0['view']=='person','the app must open behind the walking person'
            assert await g.locator('#bLook').is_visible() and await g.get_attribute('#bView','aria-pressed')=='false'
            await g.click('#bView');assert (await g.evaluate('__state()'))['view']=='eyes' and await g.get_attribute('#bView','aria-pressed')=='true';await g.click('#bView')
            await sources(g,'#bAbout')
            await g.screenshot(path=f'{OUT}view_{tag}.jpg',type='jpeg',quality=85)
            if mob:
                cd=await c.new_cdp_session(g);T=lambda t,pts:cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
                await T('touchStart',[(W*0.6,H*0.4)])
                for i in range(1,9):await T('touchMove',[(W*0.6-i*12,H*0.4+i*3)]);await g.wait_for_timeout(60)
                await T('touchEnd',[]);await g.wait_for_timeout(900);s1=await until(g,turned(s0),'look did not turn');r['look']=s1
                await T('touchStart',[(70,H*0.8)]);await T('touchMove',[(70,H*0.8-25)]);await T('touchMove',[(70,H*0.8-48)]);await g.wait_for_timeout(300)
                r['stick']=await g.evaluate("getComputedStyle(document.getElementById('stick')).display")
                s2=await until(g,moved(s1),'stick did not walk');await T('touchEnd',[]);r['walk']=s2
            else:
                await g.mouse.move(700,400);await g.mouse.down();await g.mouse.move(520,430,steps=6);await g.mouse.up();await g.wait_for_timeout(800)
                s1=await until(g,turned(s0),'look did not turn')
                await g.keyboard.down('KeyW');s2=await until(g,moved(s1),'the keys did not walk');await g.keyboard.up('KeyW');r['keys']=s2
                await g.set_viewport_size({'width':900,'height':700});await g.wait_for_timeout(1500)
            # search -> route
            await g.click('#qTo');await g.wait_for_timeout(600);r['rows']=await g.evaluate("document.querySelectorAll('#res .row').length");assert r['rows']>100
            r['small_sheet']=await g.evaluate(SMALL);await g.screenshot(path=f'{OUT}search_{tag}.jpg',type='jpeg',quality=85)
            await g.fill('#qi','3095');await g.wait_for_timeout(500);first=await g.inner_text('#res .row');assert 'Audimax' in first,first
            await g.click('#res .row');await g.wait_for_function("/ m/.test(document.getElementById('eta').innerText)",timeout=90000);await g.wait_for_timeout(1500)
            r['turn']=(await g.inner_text('#turn')).replace('\n',' | ');r['eta']=(await g.inner_text('#eta')).replace('\n',' | ');assert ' m' in r['eta'] and 'Audimax' in r['eta']
            await g.screenshot(path=f'{OUT}route_{tag}.jpg',type='jpeg',quality=85)
            await g.click('#mini');await g.wait_for_timeout(1200);r['steps']=await g.evaluate("document.querySelectorAll('#steps li').length");assert r['steps']>=3
            r['small_map']=await g.evaluate(SMALL);await g.screenshot(path=f'{OUT}map_{tag}.jpg',type='jpeg',quality=85);await g.click('#mBack')
            r['perf']=await g.inner_text('#perf');r['overflow']=await g.evaluate('document.documentElement.scrollWidth-innerWidth')
            r['small_text']=await g.evaluate(SMALL)
            r['errors']=[l for l in log if l[0] in('error','pageerror')];res[tag]=r;print(tag,json.dumps(r));assert not r['errors'],r['errors'];assert r['overflow']<=0 and not r['small_text'] and not r['small_sheet'] and not r['small_map']
            await b.close()
        if 'small' in PARTS:await connection(pw)
        if 'campus' not in PARTS:
            if srv:srv.terminate()
            print('ALL OK');return
        # ---- with the loop stopped: exact checks
        b,c,g,log=await open_page(pw,390,844,mobile=True,dpr=1)
        wide=await g.evaluate('__kit.wide()');print('wide',wide);assert wide and wide['trees']>1000
        await g.evaluate('__kit.enter()')
        cd=await c.new_cdp_session(g);T=lambda t,pts:cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
        a=await g.evaluate('__kit.state()');await T('touchStart',[(150,560)]);await T('touchEnd',[])
        bb=await g.evaluate('()=>{for(let i=0;i<200;i++)__kit.step(0.05);return __kit.state()}');print('tap walk',a,bb);assert math.hypot(bb['x']-a['x'],bb['z']-a['z'])>1,'tap did not walk'
        # the approved spot: label and drawing load in all directions
        worst={'calls':0,'triangles':0};labels=set()
        for br in range(0,360,30):
            for pit in(-25,5,40):
                await g.evaluate('v=>__kit.set(v)',{'x':133.38,'z':83.54,'bearing':br,'pitch':pit});i=await g.evaluate('__kit.frame(0)');worst={k:max(worst[k],i[k]) for k in worst};labels.add(i['label'])
        print('forecourt worst',worst,'labels',sorted(labels));assert 'InformatiKOM 1' in labels and any(l.startswith('KIT-Bibliothek') for l in labels)
        # every destination: reachable, door point walkable, directions end with an arrival
        chk=await g.evaluate('''()=>{const n=__kit.world.nav,o={n:0,bad:[],unwalk:[],len:{}};for(const d of n.data.dest){const r=n.route({x:137,z:100},d.node);if(!r){o.bad.push(d.id);continue}
          const s=n.directions(r,d);if(!s.length||s[s.length-1].kind!=="arrive")o.bad.push(d.id);const p=n.nodePos(d.node);if(!n.region.ok(p.x,p.z))o.unwalk.push(d.id);o.n++;o.len[d.id]=Math.round(r.len)}return o}''')
        print('destinations',chk['n'],'bad',chk['bad'],'door not walkable',chk['unwalk'],'Audimax',chk['len']['30.95'],'Gerthsen',chk['len'].get('30.21'));assert chk['n']>=140 and not chk['bad'] and not chk['unwalk'] and 300<chk['len']['30.95']<380
        # lecture halls are found by their official names and by the short forms on timetables
        for q,want in(('HS 37','20.40'),('hs37','20.40'),('Hörsaal 101','10.50'),('hs 101','10.50'),('HSaF','50.35'),('plank','40.32'),('50.19','KOM'),('3095','30.95')):
            got=await g.evaluate("q=>__kit.world.nav.search(q,1).map(d=>d.id)[0]",q);assert got==want,('search',q,got,want)
        # no route may touch a building, whatever building it starts from
        chk=await g.evaluate('''()=>{const n=__kit.world.nav,D=n.data.dest,o={n:0,bad:[],doors:{}};for(const d of D)o.doors[d.door]=(o.doors[d.door]||0)+1;
          for(let k=0;k<D.length;k+=6){const s=n.nodePos(D[k].node);for(const d of D){const r=n.route(s,d.node);o.n++;if(!r){o.bad.push(D[k].id+'>'+d.id+' none');continue}for(let i=1;i<r.pts.length;i++)if(!n.ground.clear(...r.pts[i-1],...r.pts[i])){o.bad.push(D[k].id+'>'+d.id);break}}}
          o.problems=n.data.problems;return o}''')
        print('routes checked for buildings',chk['n'],'bad',chk['bad'][:5],'doors',chk['doors']);assert not chk['bad'] and not chk['problems'],chk
        # the same routes on foot, with walls: every door can really be walked to
        foot=await g.evaluate('''()=>{const k=__kit,n=k.world.nav,st=k.walker.st,bad=[];st.run=true;dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));
          for(const d of n.data.dest){st.x=137;st.z=100;st.vx=st.vz=0;k.walker.stop();const r=n.route({x:137,z:100},d.node),end=r.pts[r.pts.length-1];let h=0,t=0,ok=false;
            while(t<r.len/2+30){const l=n.locate(r,st.x,st.z,h);h=l.i;if(Math.hypot(end[0]-st.x,end[1]-st.z)<3){ok=true;break}const q=n.pointAt(r,l.s+2.5);st.bearing=Math.atan2(q[0]-st.x,-(q[1]-st.z));k.walker.step(0.05);t+=0.05}
            if(!ok)bad.push(d.id)}
          dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));st.run=false;return bad}''')
        print('not reachable on foot',foot);assert not foot
        # placed inside a building: one is brought back outside
        for x,z in ((-60,-90),(40,155),(170,70),(-40,120)):
            await g.evaluate('v=>__kit.set(v)',{'x':x,'z':z});q=await g.evaluate('()=>{const k=__kit,s=k.walker.st,was=k.world.nav.ground.ok(s.x,s.z);for(let i=0;i<6;i++)k.ui.tick(0.3);return [was,k.world.nav.ground.ok(s.x,s.z),k.state(),document.getElementById("tip").textContent]}')
            print('inside',(x,z),q);assert q[1] and (q[0] or 'back outside' in q[3]),'locked in a building'
        # open ground between the paths is walkable, and the message only comes at the real edge
        q=await g.evaluate('''()=>{const n=__kit.world.nav;let free=0,far=0;for(let x=-800;x<680;x+=5)for(let z=-700;z<340;z+=5)if(n.region.ok(x,z)&&n.ground.ok(x,z)){free++;const e=n.nearestEdge(x,z,3);if(e&&e.d>8)far++}return [free*25/1e4,far*25/1e4]}''')
        print('walkable hectares',q[0],'of which away from paths',q[1]);assert q[0]>50 and q[1]>10
        async def push(x,z,br,n=300):
            await g.evaluate('v=>__kit.set(v)',{'x':x,'z':z,'bearing':br,'pitch':0});return await g.evaluate("n=>{const k=__kit;k.ui.clearRoute();k.ui.toast('');dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));for(let i=0;i<n;i++)k.step(0.05);dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));return [k.state(),document.getElementById('tip').textContent]}",n)
        e=await push(-300,-200,0,700);print('edge',e);assert 'map ends here' in e[1] and await g.evaluate('!!__kit.world.guide.hinting')
        e=await push(-20,-10,180,1000);print('building',e);assert 'in the way' in e[1] and await g.evaluate('!!__kit.world.guide.hinting'),'no open way shown'
        # people and cyclists: present, never inside buildings
        q=await g.evaluate('''()=>{const k=__kit;k.set({x:-40,z:-40});let bad=0,n=0;for(let i=0;i<2000;i++){k.world.life.update(0.05,i*0.05,k.walker.st);if(i%20==0)for(const f of k.world.life.figures()){n++;if(!k.world.nav.ground.ok(f.x,f.z))bad++}}return [n,bad]}''')
        print('figures seen, in buildings',q);assert q[0]>500 and q[1]==0
        # the preview walks the whole way to the Audimax; drawing load is sampled on the way
        await g.evaluate('v=>__kit.set(v)',{'x':137,'z':100,'bearing':22,'pitch':3});await g.evaluate("__kit.ui.setDest(__kit.ui.byId.get('30.95'),true)")
        await g.click('#bPrev');along=[]
        for k in range(14):
            st=await g.evaluate('()=>{for(let i=0;i<160;i++)__kit.step(0.05);const f=__kit.frame(1);return Object.assign(__kit.state(),f,{auto:!!__kit.walker.st.auto})}')
            along.append((st['x'],st['z'],st['calls'],st['triangles']));worst={k_:max(worst[k_],st[k_]) for k_ in worst}
            if not st['auto']:break
        end=await g.evaluate('__kit.state()');door=await g.evaluate("__kit.world.nav.nodePos(__kit.ui.dest.node)");dd=math.hypot(end['x']-door['x'],end['z']-door['z'])
        print('preview ended',end,'metres from door',round(dd,1),'|',(await g.inner_text('#turn')).replace('\n',' | '));assert dd<6,'preview did not arrive'
        assert 'You are at Audimax' in await g.inner_text('#turn')
        # a long route: the preview is flown through in well under a minute, and "To door" jumps straight to the entrance
        await g.evaluate('v=>__kit.set(v)',{'x':137,'z':100,'bearing':22,'pitch':3});await g.evaluate("__kit.ui.setDest(__kit.ui.byId.get('30.21'),true)")
        await g.click('#bPrev');secs=0
        for k in range(12):
            au=await g.evaluate('()=>{for(let i=0;i<100;i++)__kit.step(0.05);__kit.frame(1);return !!__kit.walker.st.auto}');secs+=5
            if not au:break
        tx=await g.inner_text('#turn');print('long preview',secs,'s |',tx.replace('\n',' | '));assert secs<=60 and 'You are at' in tx,'long preview too slow or did not arrive'
        await g.evaluate('v=>__kit.set(v)',{'x':137,'z':100,'bearing':22,'pitch':3});await g.evaluate("__kit.ui.setDest(__kit.ui.byId.get('10.50'),true)");await g.click('#bSkip');await g.evaluate('__kit.frame(0.3)')
        tx=await g.inner_text('#turn');print('to door |',tx.replace('\n',' | '));assert 'You are at' in tx,'To door did not arrive'
        sg=await g.evaluate("({n:__kit.world.signs.count,m:!!__kit.scene?.getObjectByName?.('signs')})");print('signs',sg);assert sg['n']>=140
        # other parts of the campus
        for i in ('30.21','10.50','50.34','11.40','20.40','40.40','10.21'):
            p=await g.evaluate("i=>{const n=__kit.world.nav,d=n.data.dest.find(d=>d.id==i),p=n.nodePos(d.node);return [p.x,p.z,Math.atan2(d.x-p.x,-(d.z-p.z))*180/Math.PI]}",i)
            for off in(0,120,240):
                await g.evaluate('v=>__kit.set(v)',{'x':p[0],'z':p[1],'bearing':p[2]+off,'pitch':5});f=await g.evaluate('__kit.frame(0)');worst={k_:max(worst[k_],f[k_]) for k_ in worst}
        print('worst anywhere',worst);assert worst['calls']<=100 and worst['triangles']<=250000,worst
        # the walking person: a switch (off here only because the tools measure from the eye; the app itself opens with it), and own eyes again for the last steps to a door
        VIEW="()=>{const k=__kit;return {on:k.avatar.s.on,dist:k.avatar.s.dist,shown:k.avatar.group.visible&&k.avatar.body.visible,pressed:document.getElementById('bView').getAttribute('aria-pressed')}}"
        await g.evaluate('v=>__kit.set(v)',{'x':137,'z':100,'bearing':22,'pitch':3});v=await g.evaluate(VIEW);assert not v['on'] and not v['shown'],v
        await g.evaluate("__kit.ui.clearRoute()");await g.click('#bView');f=await g.evaluate('()=>{for(let i=0;i<60;i++)__kit.step(0.05);return __kit.frame(0)}');v=await g.evaluate(VIEW);print('person',v,f);assert v['on'] and v['shown'] and v['dist']>2 and v['pressed']=='false',v
        assert f['calls']<=100 and f['triangles']<=250000,f
        logo=await g.evaluate('''()=>{let v=null;__kit.avatar.group.traverse(o=>{if(o.name==='badge')v=o.visible});return v}''');print('logo on the bag',logo);assert logo is not False,'the logo file is there but not shown'
        await g.evaluate("__kit.ui.setDest(__kit.ui.byId.get('30.95'),true)");await g.click('#bSkip');await g.evaluate('()=>{for(let i=0;i<60;i++)__kit.step(0.05)}');v=await g.evaluate(VIEW);print('at the door',v);assert not v['shown'],'the person hides the door'
        await g.evaluate("__kit.ui.clearRoute()");await g.click('#bView');v=await g.evaluate(VIEW);assert not v['on'] and not v['shown'],v
        # your look: opens from the person view, turns the camera round, keeps the choice, and gives the view back
        LOOK="()=>{const k=__kit;return {open:k.look.isOpen,id:k.avatar.look.id,saved:localStorage.getItem('kit-look'),bearing:k.state().bearing,button:!document.getElementById('bLook').hidden}}"
        v=await g.evaluate(LOOK);assert not v['open'] and not v['button'],v
        await g.click('#bView');before=await g.evaluate(LOOK);await g.click('#bLook');n=await g.locator('#lookList button').count();assert n>=4
        for i in range(n):
            await g.locator('#lookList button').nth(i).click();f=await g.evaluate('()=>{__kit.step(0.05);return __kit.frame(0)}');v=await g.evaluate(LOOK);assert v['open'] and v['saved']==v['id'],v;assert f['calls']<=100 and f['triangles']<=250000,f
        print('looks',n,v,f)
        await g.click('#lookOk');v=await g.evaluate(LOOK);assert not v['open'] and abs(v['bearing']-before['bearing'])<0.2,(before,v)
        await g.click('#bLook');await g.evaluate("__kit.setView('eyes')");v=await g.evaluate(LOOK);assert not v['open'] and not v['button'],v
        # the bicycle: gets its own view, is faster than running, steers, brakes in front of the door, and gives the old view back
        BIKE='''([x,z,br,keys,n])=>{const k=__kit,st=k.walker.st;if(x!==null)k.walker.teleport(x,z,br);for(const c of ['KeyW','KeyA','KeyD','KeyS'])dispatchEvent(new KeyboardEvent(keys.includes(c)?'keydown':'keyup',{code:c}));let top=0,lean=0;for(let i=0;i<n;i++){k.step(1/30);top=Math.max(top,st.speed);lean=Math.max(lean,Math.abs(st.lean))}return {x:st.x,z:st.z,top,lean,v:st.speed,ride:st.ride,view:k.avatar.s.on,ok:k.world.nav.ground.ok(st.x,st.z)}}'''
        await g.evaluate("__kit.ui.clearRoute()");await g.click('#bBike');v=await g.evaluate(BIKE,[107,150,0,['KeyW'],90]);print('bike',v);assert v['ride'] and v['view'] and 6.5<v['top']<7.5 and v['ok'],v
        v=await g.evaluate(BIKE,[None,0,0,['KeyW','KeyD'],20]);assert v['lean']>0.1 and v['ok'],v
        v=await g.evaluate(BIKE,[None,0,0,[],90]);assert v['v']<0.1,v
        for x,z,br in((137,100,1.05),(134,95,4.71),(60,72,0)):
            v=await g.evaluate(BIKE,[x,z,br,['KeyW'],240]);assert v['ok'],('the bicycle got into a building',v)
        near=await g.evaluate('''()=>{const k=__kit,r=(k.ui.setDest(k.ui.byId.get('30.95'),true),k.ui.route),e=r.pts.at(-1),n=k.world.nav,p=n.pointAt(r,r.len-22);k.walker.teleport(p[0],p[1],Math.atan2(e[0]-p[0],-(e[1]-p[1])));dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));let best=99,v=0;for(let i=0;i<500;i++){k.step(1/30);const d=Math.hypot(k.walker.st.x-e[0],k.walker.st.z-e[1]);if(d<best){best=d;v=k.walker.st.speed}}dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));return {best,v}}''')
        print('bike at the door',near);assert near['v']<3.2 and near['best']<9,near
        await g.evaluate("__kit.ui.setDest(__kit.ui.byId.get('30.21'),true)");await g.click('#bPrev');n=await g.evaluate("()=>{const k=__kit,st=k.walker.st;let i=0;for(;i<9000&&st.auto;i++){k.step(1/30);if(i%9==0)k.ui.tick(0.3)}k.frame(0.3);return [i/30,document.getElementById('turnT').textContent,st.speed]}");print('bike preview',n);assert n[0]<60 and 'You are at' in n[1],n
        await g.click('#bBike');v=await g.evaluate(BIKE,[137,100,0,[],1]);assert not v['ride'] and not v['view'],v
        # small reactions: birds leave the ground when somebody comes close, and now and then a passer-by waves
        f=await g.evaluate('''()=>{const k=__kit,L=k.world.life,F=L.flock,st=k.walker.st;let t=0,w=0;const up=()=>{t+=1/20;L.update(1/20,t,st);w+=L.waving()};k.walker.teleport(-40,-40,0);for(let i=0;i<3000&&F.state.mode!=='sit';i++)up();const sat=F.state.mode;st.x=F.state.x;st.z=F.state.z+3;up();const then=F.state.mode;for(let i=0;i<120;i++)up();const later=F.state.mode;for(let i=0;i<9000&&!w;i++){const l=L.figures().filter(q=>!q.bike),f=l[(i/100|0)%l.length];if(i%100==0&&f){k.walker.teleport(f.x+4,f.z+3,0);st.bearing=Math.atan2(-4,3);k.walker.place()}up()}return [sat,then,later,w]}''');print('reactions',f);assert f[:2]==['sit','fly'] and f[2]!='fly' and f[3]>0,f
        # the KIT letters at the library stand in the way like a wall, and can be walked around
        for x,z,br in((92,102,4.7),(76,103,1.58)):
            v=await g.evaluate(BIKE,[x,z,br,['KeyW'],150]);await g.evaluate(BIKE,[None,0,0,[],60]);print('letters',v);assert 85<v['x']<87 if x>85 else 82<v['x']<84.5,('walked through the KIT letters',v)
        f=await g.evaluate("()=>{__kit.set({x:97,z:101.7,bearing:269,pitch:0.05});return __kit.frame(0.1)}");print('letters, drawing load',f);assert f['calls']<=100 and f['triangles']<=250000,f
        # walls: holding "forward" must never end inside InformatiKOM or on the road away from the crossing
        for x,z,br in((137,100,60),(137,100,20),(134,95,270),(134,70,270),(60,72,0),(-20,10,90)):
            await g.evaluate('v=>__kit.set(v)',{'x':x,'z':z,'bearing':br,'pitch':0})
            d=await g.evaluate("()=>{const k=__kit;dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));for(let i=0;i<800;i++)k.step(0.05);dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));const s=k.state();return [s.x,s.z]}")
            print('push',(x,z,br),'->',d);inside=await g.evaluate("p=>{const n=__kit.world.nav;return n.data.dest.filter(d=>n.polyDist(d.p,p[0],p[1])===0&&d.id!=='KOM').map(d=>d.id)}",d)
            assert not(148<d[0]<205 and 46<d[1]<86),'walked into InformatiKOM'
            if (x,z,br)==(134,95,270):assert d[0]<112,'the road could not be crossed'
            if inside:print('  note: ended inside outline of',inside)
        print('info',await g.evaluate('JSON.stringify(__kit.info())'));print('log',[l for l in log if l[0]!='warning'])
        await b.close()
    if srv:srv.terminate()
    print('ALL OK')
asyncio.run(main())
