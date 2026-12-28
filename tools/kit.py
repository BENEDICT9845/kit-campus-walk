# Shared test helpers: local server, headless Chromium with software GL, calibrated photo cameras.
import asyncio,json,math,os,subprocess,sys,time,socket
import numpy as np
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));PORT=int(os.environ.get('KIT_PORT',8795))   # another port lets two tests run side by side
# calibrated reference cameras: x, z, heading of the pano centre, tilt (deg), eye height; h0 = heading assumed by ref/ cuts
POSE=dict(A=(133.38,83.54,359.45,-2.52,-0.19,1.63,358),E=(132.41,101.65,2.39,-2.52,-0.19,1.63,4),C=(129.07,130.06,16.46,-2.52,-0.19,1.63,12),B=(134.7,52.6,1.5,-2.52,-0.19,1.63,0),D=(134.2,68.0,3.5,-2.52,-0.19,1.63,2))
def photo_cam(n,b,up=8,fov=75,w=1100,h=825):
    # needs work/solve.py from the photo calibration, which is not part of the repository
    sys.path.insert(0,ROOT+'/work')
    from solve import Rm
    x,z,yaw,tx,tz,eye,h0=POSE[n];e=math.radians(up);br=math.radians(b-h0)
    fw=np.array([math.sin(br)*math.cos(e),math.sin(e),-math.cos(br)*math.cos(e)]);rt=np.array([math.cos(br),0,math.sin(br)]);upv=np.cross(rt,fw)
    R=Rm(yaw,tx,tz);vf=math.degrees(2*math.atan(math.tan(math.radians(fov/2))*h/w))
    return dict(pos=[x,eye,z],right=(R@rt).tolist(),up=(R@upv).tolist(),fwd=(R@fw).tolist(),fov=vf)
def serve():
    s=socket.socket()
    try:
        s.connect(('127.0.0.1',PORT));s.close();return None
    except OSError:pass
    p=subprocess.Popen([sys.executable,'-m','http.server',str(PORT),'--bind','127.0.0.1','-d',ROOT+'/site'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(0.8);return p
async def open_page(pw,w,h,mobile=False,dpr=1,debug=True,log=None,timeout=240000):
    b=await pw.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    c=await b.new_context(viewport={'width':w,'height':h},has_touch=mobile,is_mobile=mobile,device_scale_factor=dpr)
    g=await c.new_page();g.set_default_timeout(180000);log=log if log is not None else []
    # the 3 minutes above: a computer without a graphics card can need more than the usual 30 s for one picture
    g.on('console',lambda m:log.append((m.type,m.text[:400])) if m.type in('error','warning') and 'GPU stall' not in m.text and 'GL Driver Message' not in m.text else None)
    g.on('pageerror',lambda e:log.append(('pageerror',str(e)[:600])))
    await g.goto(f'http://127.0.0.1:{PORT}/index.html'+('#debug' if debug else ''))
    if debug:
        try: await g.wait_for_function('window.__kit',timeout=timeout)
        except Exception as e:
            print('LOAD FAILED',e);print(log);raise
    return b,c,g,log
HIDE='#start,#where,#tip,#perf,#stick,#hud{display:none!important}'
