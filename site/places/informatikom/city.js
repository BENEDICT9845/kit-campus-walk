// Surrounding buildings from the city's LoD2 model (true footprints, heights and roof shapes).
// One mesh, one material: the facade of each known building is drawn procedurally in the
// fragment shader from the wall coordinates (bay grids, window bands, plinths, roof tiles).
import * as T from 'three';
import { material } from '../../engine/shade.js';
import { b64 } from '../../engine/load.js';

const VS = /* glsl */`
attribute vec3 aN;attribute vec2 aU;attribute vec2 aS;attribute vec4 aF;
varying vec3 vP,vN;varying vec2 vU,vS;varying vec4 vF;
uniform float uPS;
void main(){vP=position*uPS;vN=aN;vU=aU*0.02;vS=aS;vF=aF;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;

const FS = /* glsl */`
varying vec3 vP,vN;varying vec2 vU,vS;varying vec4 vF;
uniform sampler2D uFar,uWide;uniform vec4 uBox;
float bw(float x,float a,float b,float w){w=max(w,0.0005);return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
// window field: st in metres, cell size, share of the cell that is window; fades to its mean far away
float win(vec2 s,vec2 cell,vec2 sh){vec2 g=s/cell,f=fract(g);vec2 a=(1.-sh)*0.5;
  float w=bw(f.x,a.x,1.-a.x,fwidth(g.x))*bw(f.y,a.y,1.-a.y,fwidth(g.y));
  return mix(w,sh.x*sh.y,smoothstep(0.4,1.0,max(fwidth(g.x),fwidth(g.y))));}
vec3 glassCol(vec3 N,vec2 id){
  vec3 v=normalize(vP-uCam),r=reflect(v,N);
  vec3 s=skyCol(vec3(r.x,abs(r.y)*0.9+0.05,r.z));
  float k=0.35+0.5*h1(id);
  return mix(vec3(0.05,0.07,0.085),s*0.62,0.25+0.45*k*smoothstep(-0.2,0.5,r.y));   // display colour
}
void main(){
  vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
  float roof=step(31.5,vS.x),k=vS.x-32.*roof,H=vS.y*0.25;
  float u=vU.x,W=vU.y,v=vP.y;vec2 st=vec2(u,v);
  vec4 n1=texture2D(uNoise,st*0.37),n2=texture2D(uNoise,st*0.045+0.3);
  vec3 base=vec3(0.62,0.60,0.56);float w=0.;vec2 cell=vec2(3.,3.5);float sh=shadow(vP,N);
  if(roof>0.5){
    float flt=step(0.97,N.y);
    vec3 a;
    if(vF.a>0.002){                       // house with a known roof colour (around.bin): tiles on slopes, windows in tall ones
      a=lin(vF.rgb);if(N.y<0.93){a*=0.8+0.3*step(0.5,fract(vP.y*3.3));a=mix(a,a*1.25,n2.g*0.5);
        vec2 dq=vec2((vP.x*N.z-vP.z*N.x)/max(length(N.xz),0.2)/3.3,vP.y-H-0.9);float dx=fwidth(dq.x),on=step(12.,H)*step(N.y,0.86)*(1.-smoothstep(0.3,0.8,dx))*step(0.42,h1(vec2(floor(dq.x),floor(H*4.))));
        a=mix(a,vec3(0.62,0.60,0.56),bw(fract(dq.x),0.3,0.7,dx)*bw(dq.y,0.,1.5,0.05)*on);a=mix(a,vec3(0.05,0.07,0.09),bw(fract(dq.x),0.37,0.63,dx)*bw(dq.y,0.2,1.3,0.05)*on);}
    }
    else if(k>2.5&&k<3.5){a=mix(vec3(0.185,0.058,0.042),vec3(0.27,0.092,0.062),n2.g);a*=0.8+0.3*step(0.5,fract(vP.y*3.3));a=mix(a,vec3(0.30,0.29,0.27),flt);}
    else if(k>3.5&&k<4.5){a=mix(vec3(0.075,0.08,0.095),vec3(0.12,0.125,0.14),n2.g)*(0.8+0.3*step(0.5,fract(vP.y*3.3)));
      // dormers on the steep mansard faces
      float steep=1.-smoothstep(0.55,0.75,N.y);vec2 dq=vec2(vP.x*N.z-vP.z*N.x,vP.y);
      float dw=bw(fract(dq.x/3.4),0.32,0.68,fwidth(dq.x)/3.4)*bw(dq.y,18.6,20.5,0.05)*steep;
      a=mix(a,vec3(0.72,0.72,0.70),dw);a=mix(a,vec3(0.10,0.13,0.16),bw(fract(dq.x/3.4),0.39,0.61,fwidth(dq.x)/3.4)*bw(dq.y,18.9,20.2,0.05)*steep);
      a=mix(a,vec3(0.20,0.19,0.18),flt);}
    else{vec2 uv=(vP.xz+300.)/600.;a=max(abs(vP.x),abs(vP.z))<297.?lin(texture2D(uFar,uv).rgb):lin(texture2D(uWide,(vP.xz-uBox.xy)*uBox.zw).rgb);a=mix(a,vec3(dot(a,vec3(0.33))),0.4);a=mix(a,vec3(0.30,0.29,0.28),0.35);}
    a*=0.9+0.2*n1.r;
    gl_FragColor=vec4(fin(shade(a,N,sh,1.),vP),1.);return;
  }
  if(vF.a>0.002){                       // house on or beyond the campus edge: real wall colour, windows by kind (around/build.py)
    float c=floor(vF.a*255.+0.5),shop=step(7.5,c),t=c-8.*shop,g0=shop>0.5?3.9:(t<1.5?1.2:0.5);base=lin(vF.rgb);vec3 pale=mix(base,vec3(0.74,0.72,0.67),0.55);
    float fl=t<1.5?3.75:(t<2.5?3.0:3.5),n=max(1.,floor((H-g0-0.5)/fl+0.5));cell=vec2(t<1.5?2.5:(t<2.5?2.9:1.8),max(2.4,(H-g0-0.4)/n));
    vec2 g=vec2(u+0.3,v-g0),q=g/cell,f=fract(q);float fx=fwidth(q.x),fy=fwidth(q.y),fine=1.-smoothstep(0.05,0.22,fx),on=step(g0,v)*step(v,H-0.35);
    if(t<1.5){                          // old town house: stone surrounds, cornices, plinth
      w=on*bw(f.x,0.30,0.70,fx)*bw(f.y,0.20,0.76,fy);float fr=on*bw(f.x,0.23,0.77,fx)*bw(f.y,0.13,0.84,fy)*(1.-w);base=mix(base,pale,fr*0.85);
      base=mix(base,vec3(0.72,0.72,0.70),w*fine*max(bw(f.x,0.482,0.518,fx),bw(f.y,0.55,0.585,fy)));w*=1.-fine*max(bw(f.x,0.482,0.518,fx),bw(f.y,0.55,0.585,fy));
      base=mix(base,pale,on*bw(f.y,0.955,1.,fy)*0.8);if(v<1.2)base=vec3(0.30,0.20,0.16);base=mix(base,pale*0.9,bw(v,H-0.45,H+0.02,0.04));}
    else if(t<2.5){w=on*bw(f.x,0.27,0.73,fx)*bw(f.y,0.24,0.74,fy);float fr=on*bw(f.x,0.245,0.755,fx)*bw(f.y,0.215,0.765,fy)*(1.-w);base=mix(base,vec3(0.70),fr*0.7);w*=1.-fine*bw(f.x,0.485,0.515,fx);if(v<0.5)base*=0.6;}
    else if(t<3.5){float b=on*bw(f.y,0.24,0.74,fy);w=b*bw(f.x,0.07,0.93,fx);w=mix(w,b*0.8,smoothstep(0.4,1.,fx));base*=1.-0.12*on*(1.-b);}
    else if(t<4.5){w=0.;base*=0.94+0.1*step(0.5,fract(u/1.4));}
    else if(t<5.5){                     // the palace: warm yellow with pale pilasters
      cell=vec2(4.1,5.2);q=vec2(u/4.1,(v-0.9)/5.2);f=fract(q);fx=fwidth(q.x);fy=fwidth(q.y);on=step(0.9,v)*step(v,max(5.5,min(H,14.)-0.8));w=on*bw(f.x,0.33,0.67,fx)*bw(f.y,0.14,0.72,fy);
      base=mix(base,vec3(0.78,0.75,0.68),max(on*bw(f.x,0.27,0.73,fx)*bw(f.y,0.08,0.78,fy)*(1.-w),step(0.9,f.x)));float gb=(1.-smoothstep(0.05,0.2,fx))*max(bw(f.x,0.485,0.515,fx),step(0.94,fract(f.y*7.)));base=mix(base,vec3(0.74),w*gb);w*=1.-gb;if(v<0.9)base=vec3(0.40,0.34,0.28);}
    else{w=0.;base*=0.55+0.45*bw(fract(u/5.),0.,0.16,fwidth(u)/5.);}      // the stadium: rows of supports
    if(shop>0.5&&v<3.9){float b=u/4.6,fb=fract(b),bx=fwidth(b),id=floor(b);w=bw(fb,0.07,0.93,bx)*bw(v,0.35,2.95,0.03);base=mix(vec3(0.20,0.19,0.18),base*0.8,0.4);
      vec3 sg=0.5+0.42*cos(6.283*(h1(vec2(id,floor(W*2.+0.25)))+vec3(0.,0.33,0.67)));base=mix(base,mix(vec3(0.6),sg*sg,0.6),bw(v,3.05,3.6,0.03)*bw(fb,0.07,0.93,bx)*step(0.3,h1(vec2(id+7.,floor(W*2.+0.25)))));
      // a lit shop behind the glass: back wall, ceiling lights, goods in the lower part
      vec3 room=mix(vec3(0.20,0.17,0.13),vec3(0.42,0.37,0.29),smoothstep(0.3,2.9,v))*(0.75+0.5*h1(vec2(id,3.)));room=mix(room,vec3(0.15,0.13,0.11)+0.16*h1(vec2(floor(u*2.2),floor(v*2.5)))*vec3(1.,0.85,0.7),step(v,1.6)*(1.-smoothstep(0.1,0.5,fwidth(u)*2.2)));
      base=mix(base,room,w);shop*=w;w*=0.5;cell=vec2(4.6,4.);}
    if(v>H+0.1&&t<4.5)w=0.;
  }
  else if(k<0.5){base=vec3(0.60,0.58,0.53);cell=vec2(2.7,3.4);w=H>4.5?win(st,cell,vec2(0.58,0.46)):0.;}
  else if(k<1.5){                       // 30.50 library tower: precast frame, deep bays
    cell=vec2(3.0,3.44);vec2 g=st/cell,f=fract(g);float fx=fwidth(g.x),fy=fwidth(g.y);float far=smoothstep(0.35,0.9,max(fx,fy));
    base=vec3(0.74,0.63,0.46);
    float rib=1.-bw(f.x,0.085,0.915,fx);float beam=1.-bw(f.y,0.07,0.93,fy);
    vec3 inner=vec3(0.50,0.41,0.29);                                       // recessed panel
    float wn=bw(f.x,0.14,0.86,fx)*bw(f.y,0.40,0.88,fy);
    vec3 c=mix(inner,base*1.08,max(rib,beam));
    c*=1.-0.5*bw(f.x,0.085,0.26,fx)*(1.-beam);c*=1.-0.4*bw(f.y,0.80,0.93,fy)*(1.-rib);                             // shadow inside the bay
    base=mix(c,mix(inner,base,0.5),far*0.6);w=wn*(1.-far)*0.4+far*0.12;
    if(v>H-2.6){base=vec3(0.74,0.63,0.46);w=0.;}
  }
  else if(k<2.5){                       // 30.51 library: white, big openings over a colonnade
    base=vec3(0.80,0.80,0.78);cell=vec2(5.75,4.55);
    if(v<4.7){vec2 g=vec2(u/5.75,v/4.7);float col=bw(fract(g.x),0.06,0.94,fwidth(g.x));w=col*step(v,4.25)*0.999;base=vec3(0.78,0.78,0.76);}
    else{vec2 s2=st-vec2(0.,4.7);w=win(s2,cell,vec2(0.80,0.52));vec2 f=fract(s2/cell);
      w*=1.-0.9*(bw(f.x,0.355,0.375,fwidth(s2.x)/cell.x)+bw(f.x,0.625,0.645,fwidth(s2.x)/cell.x))*(1.-smoothstep(0.02,0.1,fwidth(s2.x)/cell.x));
      if(v>H-1.0)w=0.;}
  }
  else if(k<3.5){                       // 01.12 Studentenhaus: white render, rows of tall windows, stone plinth
    base=v<1.2?vec3(0.50,0.46,0.40):vec3(0.82,0.81,0.77);cell=vec2(2.55,3.75);vec2 g=st-vec2(0.4,1.5);
    w=(v>1.5&&v<12.4)?win(g,cell,vec2(0.36,0.46)):0.;vec2 f=fract(g/cell);
    float fr=(bw(f.x,0.485,0.515,fwidth(g.x)/cell.x)+bw(f.y,0.55,0.58,fwidth(g.y)/cell.y))*(1.-smoothstep(0.03,0.12,fwidth(g.x)/cell.x));
    base=mix(base,vec3(0.86,0.85,0.82),w*fr);w*=1.-fr;
  }
  else if(k<4.5){                       // 50.20 former children's clinic: sandstone-coloured base, pale upper floors, mansard roof
    base=v<8.6?vec3(0.68,0.57,0.38):vec3(0.80,0.78,0.72);if(v<1.3)base=vec3(0.48,0.41,0.30);
    base=mix(base,base*0.8,bw(v,8.3,8.75,0.03));
    cell=vec2(3.4,4.1);vec2 g=st-vec2(0.3,1.7);w=(v>1.7&&v<12.6)?win(g,cell,vec2(0.42,0.56)):0.;vec2 f=fract(g/cell);
    float fr=(bw(f.x,0.48,0.52,fwidth(g.x)/cell.x)+bw(f.y,0.56,0.60,fwidth(g.y)/cell.y))*(1.-smoothstep(0.03,0.12,fwidth(g.x)/cell.x));
    base=mix(base,vec3(0.86,0.85,0.81),w*fr);w*=1.-fr;
    base=mix(base,vec3(0.84,0.82,0.76),bw(f.x,0.24,0.76,fwidth(g.x)/cell.x)*bw(f.y,0.17,0.83,fwidth(g.y)/cell.y)*(1.-w)*step(1.7,v)*step(v,12.6)*0.8);   // pale window surrounds
    // pilasters on the lower floors
    base*=1.-0.16*bw(fract(g.x/cell.x),0.86,0.98,fwidth(g.x)/cell.x)*step(v,8.3);
    if(v>12.9){                         // the LoD2 walls reach the ridge line; the upper part is really a tiled mansard with dormers
      base=mix(vec3(0.075,0.08,0.095),vec3(0.12,0.125,0.14),n2.g)*(0.8+0.3*step(0.5,fract(v*3.3)));
      vec2 dq=vec2(u-0.4,v);float dx=fwidth(dq.x)/3.4;
      float dm=bw(fract(dq.x/3.4),0.30,0.70,dx)*bw(v,13.3,15.6,0.05);
      base=mix(base,vec3(0.74,0.74,0.72),dm);
      w=bw(fract(dq.x/3.4),0.37,0.63,dx)*bw(v,13.65,15.25,0.05);cell=vec2(3.4,20.);
      base=mix(base,vec3(0.66,0.65,0.62),bw(v,12.85,13.2,0.04));
    }
  }
  else if(k<6.5){                       // 50.21 / 50.22: 1950s white blocks with ribbon windows
    base=vec3(0.80,0.80,0.77);cell=vec2(1.55,3.55);vec2 g=st-vec2(0.,1.1);
    float band=bw(fract(g.y/cell.y),0.22,0.72,fwidth(g.y)/cell.y);
    float lng=step(9.,W);
    w=lng*band*bw(fract(g.x/cell.x),0.06,0.94,fwidth(g.x)/cell.x)*step(1.1,v)*step(v,H-1.2);
    w=mix(w,lng*0.42*step(1.1,v)*step(v,H-1.2),smoothstep(0.4,1.0,fwidth(g.x)/cell.x));
    base=mix(base,vec3(0.47,0.49,0.50),lng*(1.-band)*bw(fract(g.y/cell.y),0.72,0.98,0.02)*0.0);
    if(lng<0.5){w=bw(u,W*0.5-1.1,W*0.5+1.1,0.03)*bw(v,H-2.6,H-1.5,0.03)*0.6;}
  }
  else if(k<7.5){base=vec3(0.52,0.54,0.55);cell=vec2(1.2,3.6);w=win(st,cell,vec2(0.62,0.62))*0.8;base*=0.9+0.2*step(0.5,fract(u/0.6));}
  else if(k<8.5){                       // tower block to the south: red brick, pale bands
    base=vec3(0.48,0.20,0.115);cell=vec2(3.1,2.9);vec2 f=fract(st/cell);
    base=mix(base,vec3(0.66,0.63,0.57),bw(f.y,0.0,0.16,fwidth(st.y)/cell.y));
    w=win(st,cell,vec2(0.52,0.46));
  }
  else if(k<9.5){base=vec3(0.56,0.54,0.50);cell=vec2(2.4,4.0);w=H>5.?win(st,cell,vec2(0.84,0.56)):0.;}
  else if(k<10.5){                      // Mensa extension (1989): banded brick, square windows in magenta frames
    float bnd=fract(v/1.2);base=mix(vec3(0.46,0.27,0.21),vec3(0.58,0.40,0.31),step(0.34,bnd));
    base=mix(base,vec3(0.33,0.15,0.13),bw(bnd,0.30,0.38,fwidth(v)/1.2));
    vec2 bq=vec2(u/0.25+0.5*floor(v/0.0833),v/0.0833);float jf=1.-smoothstep(0.15,0.5,max(fwidth(bq.x),fwidth(bq.y)));
    base*=1.-0.2*jf*max(step(0.90,fract(bq.y)),step(0.955,fract(bq.x)));
    cell=vec2(3.6,3.9);vec2 g=st-vec2(0.9,0.75);vec2 f=fract(g/cell);float fx=fwidth(g.x)/cell.x,fy=fwidth(g.y)/cell.y;
    float on=step(0.75,v)*step(v,10.6);
    float outer=bw(f.x,0.24,0.76,fx)*bw(f.y,0.24,0.72,fy)*on,inner=bw(f.x,0.275,0.725,fx)*bw(f.y,0.27,0.69,fy)*on;
    float cross=max(bw(f.x,0.485,0.515,fx),bw(f.y,0.465,0.495,fy))*(1.-smoothstep(0.02,0.08,fx));
    base=mix(base,vec3(0.47,0.075,0.27),max(outer-inner,inner*cross));w=inner*(1.-cross);
    w=mix(w,0.2*on,smoothstep(0.4,1.0,max(fx,fy)));
  }
  else if(k<11.5){                      // Mensa hall (1962): pale panels over a glazed ground floor  [fronts approximate]
    base=vec3(0.76,0.76,0.74);cell=vec2(2.4,3.4);vec2 g=vec2(u,v);
    if(v<3.5){vec2 f=fract(g/vec2(2.4,3.5));float fx=fwidth(u)/2.4;w=bw(f.x,0.04,0.96,fx)*bw(v,0.35,3.25,0.03);base=vec3(0.30,0.31,0.32);}
    else{base=mix(base,vec3(0.70,0.70,0.69),step(0.5,fract(u/1.2))*0.35);float fy=fwidth(v);w=bw(v,4.7,6.9,fy)*bw(fract(u/2.4),0.05,0.95,fwidth(u)/2.4);}
  }
  else if(k<12.5){                      // 30.95 Audimax: pale drum with small square windows, glazed foyer under the canopy  [approximate]
    base=vec3(0.80,0.80,0.78);cell=vec2(1.5,4.4);
    vec2 dc=vP.xz-vec2(-62.,-105.);float rd=length(dc);
    if(abs(rd-19.)<2.2){float ua=atan(dc.y,dc.x)*19.;vec2 g=vec2(ua,v);cell=vec2(3.3,3.1);vec2 f=fract((g-vec2(0.,4.2))/cell);
      float fx=fwidth(ua)/cell.x,fy=fwidth(v)/cell.y;
      w=bw(f.x,0.32,0.68,fx)*bw(f.y,0.2,0.6,fy)*step(4.2,v)*step(v,10.4);
      base*=1.-0.10*bw(fract(v/3.1),0.0,0.03,fwidth(v)/3.1);}
    else if(v<4.5&&(N.z>0.6||N.x>0.6)){vec2 f=fract(vec2(u/1.5,v/4.5));float fx=fwidth(u)/1.5;
      w=bw(f.x,0.04,0.96,fx)*bw(v,0.12,4.3,0.03)*(1.-bw(v,2.42,2.52,0.02)*(1.-smoothstep(0.02,0.08,fx)));base=vec3(0.22,0.23,0.24);}
    else{base*=1.-0.06*step(0.5,fract(u/3.0));}
  }
  else if(k<13.5){                      // dark metal-clad institute blocks with ribbon windows
    base=vec3(0.115,0.12,0.125)*(0.9+0.2*step(0.5,fract(u/0.9)));cell=vec2(1.3,3.7);vec2 g=st-vec2(0.,1.0);
    float band=bw(fract(g.y/cell.y),0.2,0.66,fwidth(g.y)/cell.y);
    w=band*bw(fract(g.x/cell.x),0.05,0.95,fwidth(g.x)/cell.x)*step(1.0,v)*step(v,H-0.8)*0.9;
    w=mix(w,0.4*band*step(1.0,v)*step(v,H-0.8),smoothstep(0.4,1.0,fwidth(g.x)/cell.x));
  }
  else if(k<14.5){                      // Studentenhaus entrance hall: white render, three arched glass doors in the middle of the south front
    base=v<0.5?vec3(0.50,0.47,0.42):vec3(0.84,0.83,0.79);cell=vec2(3.5,6.);
    if(N.z>0.7&&W>18.){float du=u-W*0.5;float q=du/3.5+1.5;float f=fract(q)-0.5;float inr=step(0.,q)*step(q,3.);
      float ax=abs(f)*3.5;float top=3.0+sqrt(max(1.15*1.15-ax*ax,0.));
      float door=step(ax,1.15)*step(v,top)*step(0.05,v)*inr;float fr=door*(1.-step(ax,1.02)*step(v,top-0.13));
      float mull=door*max(step(abs(ax-0.0),0.04),bw(v,2.95,3.05,0.01));
      base=mix(base,vec3(0.36,0.42,0.44),max(fr,mull));w=door*(1.-max(fr,mull));cell=vec2(3.5,9.);
      float sgn=bw(v,4.55,4.95,0.02)*step(abs(du),4.6);base=mix(base,vec3(0.80,0.79,0.75),sgn);}
    else{vec2 g=st-vec2(0.8,1.0);cell=vec2(3.2,6.);w=bw(fract(g.x/cell.x),0.3,0.7,fwidth(g.x)/cell.x)*bw(v,1.0,3.4,0.03);}
  }
  else if(k>19.5&&k<20.5){              // high-rise west of Durlacher Tor: pale front, salmon panels between the window bands
    base=mix(vec3(0.80,0.78,0.74),vec3(0.74,0.50,0.43),bw(fract(u/3.3),0.12,0.88,fwidth(u)/3.3)*bw(fract((v-1.2)/3.05),0.48,0.98,fwidth(v)/3.05));
    cell=vec2(3.3,3.05);vec2 g=st-vec2(0.,1.2);w=(v>1.2&&v<H-1.0)?bw(fract(g.x/cell.x),0.16,0.84,fwidth(g.x)/cell.x)*bw(fract(g.y/cell.y),0.10,0.46,fwidth(g.y)/cell.y):0.;
    w=mix(w,0.25*step(1.2,v)*step(v,H-1.0),smoothstep(0.4,1.0,fwidth(g.x)/cell.x));
  }
  else if(k>20.5&&k<21.5){              // low red-brown concrete building at the Durlacher Tor stop
    base=vec3(0.36,0.17,0.15)*(0.93+0.12*step(0.5,fract(v/1.6)));cell=vec2(4.,9.);w=bw(v,0.3,2.6,0.03)*bw(fract(u/6.0),0.62,0.92,fwidth(u)/6.0)*0.8;
  }
  else if(k>21.5&&k<22.5){base=vec3(0.66,0.66,0.64)*(0.95+0.08*step(0.5,fract(u/2.4)));cell=vec2(4.,9.);w=0.;}   // plain concrete: bridge decks, piers
  else if(k>22.5&&k<23.5){base=vec3(0.42,0.20,0.17);cell=vec2(4.,9.);w=0.;}                                        // red-brown railing
  else{                                 // other campus buildings: five plain types, chosen per building  [fronts approximate]
    float t=k-15.;
    if(t<0.5){base=vec3(0.66,0.65,0.61);cell=vec2(1.5,3.5);vec2 g=st-vec2(0.,1.0);float band=bw(fract(g.y/cell.y),0.24,0.70,fwidth(g.y)/cell.y);
      w=band*bw(fract(g.x/cell.x),0.06,0.94,fwidth(g.x)/cell.x)*step(1.0,v)*step(v,H-0.9);w=mix(w,0.42*band*step(1.0,v)*step(v,H-0.9),smoothstep(0.4,1.0,fwidth(g.x)/cell.x));}
    else if(t<1.5){base=vec3(0.40,0.22,0.165);cell=vec2(2.6,3.6);w=(v>1.2&&v<H-1.0)?win(st-vec2(0.3,1.2),cell,vec2(0.46,0.50)):0.;
      base=mix(base,vec3(0.63,0.60,0.54),bw(fract((v-1.2)/3.6),0.90,1.0,fwidth(v)/3.6)*0.8);}
    else if(t<2.5){base=v<1.1?vec3(0.52,0.50,0.46):vec3(0.83,0.82,0.78);cell=vec2(2.9,3.6);w=(v>1.4&&v<H-1.2)?win(st-vec2(0.4,1.4),cell,vec2(0.40,0.50)):0.;}
    else if(t<3.5){base=vec3(0.47,0.49,0.50)*(0.92+0.16*step(0.5,fract(u/1.25)));cell=vec2(2.5,3.7);w=(v>0.9&&v<H-0.8)?win(st-vec2(0.,0.9),cell,vec2(0.82,0.50))*0.85:0.;}
    else{base=v<1.4?vec3(0.46,0.42,0.35):vec3(0.64,0.60,0.52);cell=vec2(3.1,4.0);w=(v>1.6&&v<H-1.4)?win(st-vec2(0.4,1.6),cell,vec2(0.40,0.55)):0.;}
  }
  if(W<1.4)w=0.;w*=smoothstep(0.2,0.5,min(u,W-u));
  base*=0.90+0.14*n2.g+0.08*(n1.r-0.5);
  base*=1.-0.18*smoothstep(0.55,0.95,texture2D(uNoise,vec2(u*0.23,v*0.035)).a)*smoothstep(H*0.3,H,v);   // rain streaks from the top
  float ao=mix(0.62,1.,smoothstep(0.,2.6,v));
  vec3 L=tone(shade(base,N,sh,ao));
  vec3 G=glassCol(N,floor(st/cell))*(0.35+0.65*ao)*(0.6+0.4*sh);
  gl_FragColor=vec4(haze(mix(L,G,clamp(w,0.,1.)),vP),1.);
}`;

export function buildCity(data, farTex, part) {
  const c = part || data.city, g = new T.BufferGeometry();
  const arr = (v, C) => (typeof v === 'string' ? b64(v, C) : v);          // base64 text (core file) or typed arrays (binary bundle)
  g.setAttribute('position', new T.BufferAttribute(arr(c.p, Int16Array), 3));
  g.setAttribute('aN', new T.BufferAttribute(arr(c.n, Int8Array), 3, true));
  g.setAttribute('aU', new T.BufferAttribute(arr(c.u, Int16Array), 2));
  g.setAttribute('aS', new T.BufferAttribute(arr(c.s, Uint8Array), 2));
  if (c.f) g.setAttribute('aF', new T.BufferAttribute(c.f, 4, true));     // wall and roof colour; the core and campus parts get theirs from around.bin later
  g.setIndex(new T.BufferAttribute(arr(c.i, c.wide ? Uint32Array : Uint16Array), 1));
  const mat = material({ name: 'city', vs: VS, fs: FS, side: T.DoubleSide, uniforms: { uFar: { value: farTex }, uPS: { value: c.ps || 0.02 } } });
  mat.defaultAttributeValues.aF = [0, 0, 0, 0];
  const m = new T.Mesh(g, mat); m.frustumCulled = false; m.name = 'city';
  // the depth pass needs the same int16 scaling
  m.userData.depthMat = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: `void main(){gl_Position=projectionMatrix*viewMatrix*vec4(position*${(c.ps || 0.02).toFixed(4)},1.);}`, fragmentShader: `void main(){gl_FragColor=vec4(1.);}` });
  return m;
}
