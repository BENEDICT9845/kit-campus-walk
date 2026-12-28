# How even are the frames? Plays a run and a route preview at 60 frames per second on a phone-sized view and
# lists the work of every frame: script time, triangles (shadow maps included), data sent to the graphics chip,
# shader compiles. Drawing itself is counted but skipped, because software graphics would hide the differences. Jitter on phones comes from single frames that do far more than their neighbours.
# Usage: python3 tools/smooth.py [--load | --walk] [--slow N]   (N: processor slowdown, 4 by default, roughly a low-cost phone)
import asyncio,json,sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
from playwright.async_api import async_playwright

HOOK='''()=>{const G=__kit.engine.gl.getContext(),o=window.__w={bytes:0,links:0,tris:0,draws:0};
 const wrap=(n,f)=>{const a=G[n].bind(G);G[n]=(...v)=>{const r=f(...v);if(r!==0||o.paint)return a(...v)}};
 const len=(d)=>typeof d==='number'?d:d&&d.byteLength||0;
 wrap('bufferData',(t,d)=>{o.bytes+=len(d)});wrap('bufferSubData',(t,off,d,s,l)=>{o.bytes+=l?l*d.BYTES_PER_ELEMENT:len(d)});
 wrap('linkProgram',()=>{o.links++});
 wrap('drawElements',(m,c)=>{o.tris+=c/3;o.draws++;return 0});wrap('drawArrays',(m,f,c)=>{o.tris+=c/3;o.draws++;return 0});
 wrap('drawElementsInstanced',(m,c,t,f,n)=>{o.tris+=c/3*n;o.draws++;return 0});wrap('drawArraysInstanced',(m,f,c,n)=>{o.tris+=c/3*n;o.draws++;return 0});}'''
PLAY='''async ([to,mode,view])=>{const k=__kit,o=__w,F=[],st=k.walker.st;
 k.walker.stop();k.set({x:137,z:100,bearing:22,pitch:0});if((view==='bike')!==st.ride)document.getElementById('bBike').click();if(view!=='bike')k.setView(view);k.ui.clearRoute();k.ui.setDest(k.ui.byId.get(to),true);for(let i=0;i<60;i++)k.tick(1/60);
 if(mode==='run')k.walker.follow(k.ui.route.pts,view==='bike'?7:4.6);else document.getElementById('bPrev').click();
 for(let i=0;i<4000&&st.auto;i++){o.bytes=o.links=o.tris=o.draws=0;const x=st.x,z=st.z,a=performance.now();k.tick(1/60);F.push([performance.now()-a,o.tris,o.bytes,o.links,o.draws,x,z]);if(i%30==0)await new Promise(r=>setTimeout(r,0))}
 return F}'''
def report(name,F):
    q=lambda v,p:sorted(v)[min(len(v)-1,int(len(v)*p))]
    js=[f[0] for f in F];tri=[f[1] for f in F];by=[f[2] for f in F]
    d=sum(((a[5]-b[5])**2+(a[6]-b[6])**2)**.5 for a,b in zip(F,F[1:]))
    r=dict(frames=len(F),metres=round(d),script_ms=[round(q(js,p),1) for p in(.5,.99,1)],triangles_k=[round(q(tri,p)/1e3) for p in(.5,.99,1)],sent_kb=[round(q(by,p)/1e3) for p in(.5,.99,1)],
      compiles=sum(f[3] for f in F),heavy=sum(t>max(1.6*q(tri,.5),2e5) for t in tri),late=sum(t>16 for t in js))
    print(f'{name:20}',json.dumps(r));return r
NODRAW='''()=>{for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const p=WebGL2RenderingContext.prototype,a=p[n];p[n]=function(...v){if(!window.__nodraw)return a.apply(this,v)}};
 let k;Object.defineProperty(window,'__kit',{get:()=>k,set(v){k=v;window.__nodraw=true;v.engine.gl.getContext().readPixels(0,0,1,1,6408,5121,new Uint8Array(4));const gaps=window.__gaps=[];let last=performance.now();v.setView('person');v.start();const f=(t)=>{const n=performance.now();gaps.push(n-last);last=n;if(!window.__stopgaps)requestAnimationFrame(f)};requestAnimationFrame(f)}})}'''
async def loading(pw,slow):
    # the wider campus arrives while the visitor may already be walking: how long does it hold up a frame?
    import kit
    b=await pw.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    c=await b.new_context(viewport={'width':200,'height':430},has_touch=True,is_mobile=True);g=await c.new_page();await g.add_init_script('('+NODRAW+')()')
    await (await c.new_cdp_session(g)).send('Emulation.setCPUThrottlingRate',{'rate':slow})
    await g.goto(f'http://127.0.0.1:{kit.PORT}/index.html#debug');await g.wait_for_function('window.__kit',timeout=120000);await g.evaluate('__kit.wide()')
    G=await g.evaluate('()=>{window.__stopgaps=true;return __gaps}');G.sort(reverse=True)
    print('loading       ',json.dumps(dict(frames=len(G),seconds=round(sum(G)/1000,1),longest_waits_ms=[round(x) for x in G[:6]],over_50ms=sum(x>50 for x in G))));await b.close();return G
async def main():
    slow=float(sys.argv[sys.argv.index('--slow')+1]) if '--slow' in sys.argv else 4;srv=serve();out={}
    async with async_playwright() as pw:
        if '--walk' not in sys.argv: await loading(pw,slow)
        if '--load' in sys.argv: srv and srv.terminate();return
        b,c,g,log=await open_page(pw,200,430,mobile=True)
        await g.evaluate('__kit.wide()');await g.evaluate('__kit.enter()');await g.evaluate(HOOK)
        await (await c.new_cdp_session(g)).send('Emulation.setCPUThrottlingRate',{'rate':slow})
        for to,mode,view in (('30.95','run','eyes'),('30.95','run','person'),('30.95','run','bike'),('30.21','preview','bike'),('30.95','preview','person'),('30.21','preview','person'),('01.12','preview','person'),('30.21','preview','eyes')):
            out[mode+to+view]=report(mode+' '+to+('' if view=='eyes' else ' '+view),await g.evaluate(PLAY,[to,mode,view]))
        for l in log[:5]:print(l)
        await b.close()
    if srv:srv.terminate()
    # no single frame may do much more than the usual one (below 200,000 triangles it is light work anyway), and no shader may be built on the way
    bad=[k for k,r in out.items() if r['heavy'] or r['compiles'] or r['sent_kb'][2]>400]
    if any(l[0]=='error' for l in log): bad.append('errors in the browser console')
    print('EVEN' if not bad else 'NOT EVEN: '+', '.join(bad));return not bad
if __name__=='__main__':sys.exit(0 if asyncio.run(main())!=False else 1)
