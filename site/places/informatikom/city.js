// Surrounding buildings from the city's LoD2 model (true footprints, heights and roof shapes).
// One mesh, one material: the facade of each known building is drawn procedurally in the
// fragment shader from the wall coordinates (bay grids, window bands, plinths, roof tiles).
import * as T from 'three';
import { material } from '../../engine/shade.js';
import { b64 } from '../../engine/load.js';
import { FRONTS } from './fronts.js';

// Style codes (aS.x): 0 to 31 walls, 32 to 63 their roofs. From 64 on: campus buildings with their own front from
// data/campus_fronts.json, walls 64 + row, roofs 160 + row; the row holds colours and measures (tools/campus_fronts.py).
export const isRoof = s => (s > 63 ? s > 159 : s > 31);
let fronts = null;
function frontTex() {
  if (!fronts) { const d = b64(FRONTS, Uint8Array); fronts = new T.DataTexture(d, 8, d.length / 32); fronts.needsUpdate = true; }
  return fronts;
}

const VS = /* glsl */`
attribute vec3 aN;attribute vec2 aU;attribute vec2 aS;attribute vec4 aF;
varying vec3 vP,vN;varying vec2 vU,vS;varying vec4 vF;
uniform float uPS;
void main(){vP=position*uPS;vN=aN;vU=aU*0.02;vS=aS;vF=aF;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;

const FS = /* glsl */`
varying vec3 vP,vN;varying vec2 vU,vS;varying vec4 vF;
uniform sampler2D uFar,uWide,uFr;uniform vec4 uBox;
vec4 fr(float r,int i){return texelFetch(uFr,ivec2(i,int(r+0.5)),0);}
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
  float own=step(63.5,vS.x),roof=own>0.5?step(159.5,vS.x):step(31.5,vS.x),k=own>0.5?vS.x-64.-96.*roof:vS.x-32.*roof,H=vS.y*0.25;
  // the small additions to W here and to the storeys below: a wall exactly between two numbers of windows would flicker
  float u=vU.x,W=vU.y+0.0023,v=vP.y;vec2 st=vec2(u,v);
  vec4 n1=texture2D(uNoise,st*0.37),n2=texture2D(uNoise,st*0.045+0.3);
  vec3 base=vec3(0.62,0.60,0.56);float w=0.;vec2 cell=vec2(3.,3.5);float sh=shadow(vP,N);
  if(roof>0.5){
    float flt=step(0.97,N.y);
    vec3 a;vec4 rc=own>0.5?fr(k,6):vec4(vF.rgb,0.);float rk=floor(rc.a*255.+0.5);
    if(own>0.5&&rk>2.5)a=lin(rc.rgb);     // metal or felt in a known colour
    else if(own>0.5?rk>0.5:vF.a>0.002){                       // house with a known roof colour (around.bin): tiles on slopes, windows in tall ones
      a=lin(rc.rgb);if(N.y<0.93){a*=0.8+0.3*step(0.5,fract(vP.y*3.3));a=mix(a,a*1.25,n2.g*0.5);
        vec2 dq=vec2((vP.x*N.z-vP.z*N.x)/max(length(N.xz),0.2)/3.3,vP.y-H-0.9);float dx=fwidth(dq.x),on=max(step(12.,H),own)*step(N.y,0.86)*(1.-smoothstep(0.3,0.8,dx))*(own>0.5?step(1.5,rk):step(0.42,h1(vec2(floor(dq.x),floor(H*4.)))));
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
  if(own>0.5){                          // campus building with its own front, drawn from its row in fronts.js
    vec4 A=fr(k,0),B=fr(k,1),C=fr(k,2),D=fr(k,3)*255.,X=fr(k,4),E=fr(k,5)*255.,Z=fr(k,7);
    float mt=floor(A.a*255.+0.5),fl=floor(B.a*255.+0.5),gk=floor(C.a*255.+0.5),pl=D.z*0.05,gh=E.x*0.05,ar=floor(E.y+0.5),mu=floor(E.w+0.5);
    float shut=mod(fl,2.),cour=mod(floor(fl/2.),2.),corn=mod(floor(fl/4.),2.),dark=mod(floor(fl/8.),2.),strip=mod(floor(fl/16.),2.),pil=mod(floor(fl/32.),2.),blank=step(W,Z.a*63.75);
    vec3 trim=lin(B.rgb),low=lin(C.rgb);base=lin(mix(A.rgb,Z.rgb,blank));
    float y0=gk==1.||gk==3.?gh:pl,yr=H-y0-D.w*0.05,n=max(1.,floor(yr/max(D.y*0.025,1.)+0.5013)),nx=max(1.,floor((W-0.6)/(D.x*0.05)+0.5));
    cell=vec2(max(W-0.6,0.5)/nx,max(yr,1.5)/n);
    vec2 q=vec2((u-0.3)/cell.x,(v-y0)/cell.y),f=fract(q);float fx=fwidth(q.x),fy=fwidth(q.y),fine=1.-smoothstep(0.05,0.2,fx),row=floor(q.y),px=fwidth(u)+0.0005,py=fwidth(v)+0.0005;
    float on=step(0.,q.x)*step(q.x,nx)*step(0.,q.y)*step(q.y,n)*(1.-blank)*step(1.6,yr);
    // the material: 1 ashlar, 2 brick, 3 panels, 4 ribbed sheet, 5 glass panels, 6 ashlar on rough blocks up to gh
    if(gk==2.&&v<gh)base=low;
    if((mt==1.||mt==6.)&&px<0.4){float big=mt==6.&&v<gh?1.:0.;vec2 bq=vec2(u,v)/mix(vec2(0.9,0.42),vec2(1.3,0.62),big);bq.x+=0.5*mod(floor(bq.y),2.);float jf=1.-smoothstep(0.12,0.45,max(px/0.9,py/0.42));
      base*=1.+jf*(0.20*h1(floor(bq))-0.10-(0.13+0.2*big)*max(step(0.93,fract(bq.y)),step(0.965,fract(bq.x))));}
    else if(mt==2.&&px<0.3){vec2 bq=vec2(u/0.25+0.5*floor(v/0.0833),v/0.0833);float jf=1.-smoothstep(0.15,0.5,max(px/0.25,py/0.0833));
      base*=1.-0.2*jf*max(step(0.88,fract(bq.y)),step(0.95,fract(bq.x)));base*=1.+(0.12*h1(floor(vec2(u/0.5,v/0.25)))-0.06)*(1.-smoothstep(0.2,0.6,px*2.));}
    else if(mt==3.||mt==5.){base*=0.97+0.06*h1(floor(q));base*=1.-0.35*fine*max(1.-bw(f.x,0.008,0.992,fx),1.-bw(f.y,0.008,0.992,fy));}
    else if(mt==4.)base*=1.-0.22*step(0.6,fract(u/0.3))*(1.-smoothstep(0.2,0.6,px/0.3));
    // rows of windows, with round tops where the building has them
    float hw=(X.y-X.x)*0.5*cell.x,dx=(f.x-(X.x+X.y)*0.5)*cell.x,isA=ar==1.||(ar==2.&&row<0.5)||(ar==3.&&row>n-1.5)?1.:0.;
    float s=E.z*0.01,cy=f.y*cell.y,yb=X.z*cell.y,yt=X.w*cell.y-isA*(hw-sqrt(max(hw*hw-dx*dx,0.))),yo=X.w*cell.y+s-isA*(hw+s-sqrt(max((hw+s)*(hw+s)-dx*dx,0.))),near=1.-smoothstep(0.25,0.7,fx);
    w=on*bw(dx,-hw,hw,px)*bw(cy,yb,yt,py);
    base=mix(base,trim,on*bw(dx,-hw-s,hw+s,px)*bw(cy,yb-s,yo,py)*step(0.02,s)*near);
    if(shut>0.5)base=mix(base,trim*(1.-0.15*step(0.5,fract(v*9.))*fine),on*bw(cy,yb,X.w*cell.y,py)*bw(abs(dx),hw+0.06,hw*1.85,px)*near);
    if(w>0.&&fx<0.16){                  // glazing bars, only where they are wide enough to see
      float nm=mod(mu,8.)+1.,ny=floor(mu/8.)+1.,bx=0.035*nm/max(hw*2.,0.1),bar=1.-bw(dx,-hw+0.06,hw-0.06,px)*bw(cy,yb+0.06,yt-0.06,py);
      if(nm>1.5)bar=max(bar,bw(fract((dx/max(hw,0.05)*0.5+0.5)*nm+0.5),0.5-bx,0.5+bx,px*nm/max(hw*2.,0.1))*step(hw*2./nm*0.5,hw-abs(dx)));
      if(ny>1.5){float wy=(cy-yb)/max(X.w*cell.y-yb,0.1),by=0.035*ny/max(X.w*cell.y-yb,0.1);bar=max(bar,bw(fract(wy*ny+0.5),0.5-by,0.5+by,py*ny/max(X.w*cell.y-yb,0.1))*step(0.5/ny,wy)*step(wy,1.-0.5/ny));}
      bar*=w*(1.-smoothstep(0.04,0.16,fx));base=mix(base,dark>0.5?vec3(0.10,0.105,0.11):vec3(0.76,0.76,0.73),bar);w*=1.-bar;}
    w=mix(w,on*(X.y-X.x)*(X.w-X.z),smoothstep(0.4,1.,max(fx,fy)));
    if(cour>0.5&&fy<0.4)base=mix(base,trim*0.94,(1.-w)*on*step(0.5,q.y)*step(q.y,n-0.5)*bw(fract(f.y+0.5),0.5-0.13/cell.y,0.5+0.13/cell.y,fy)*(1.-smoothstep(0.1,0.4,fy)));
    if(pil>0.5)base=mix(base,trim,on*(1.-w)*(1.-bw(f.x,0.06,0.94,fx)));
    if(corn>0.5){base=mix(base,trim,bw(v,H-0.5,H+0.1,0.03));base*=1.-0.35*bw(v,H-0.68,H-0.5,0.03);}
    if(gk==1.&&v<gh){float b=u/max(cell.x,2.2),bw_=fwidth(b);w=bw(fract(b),0.04,0.96,bw_)*bw(v,0.15,gh-0.45,0.03)*step(0.2,H-gh);w*=1.-bw(v,2.35,2.45,0.02)*(1.-smoothstep(0.05,0.2,bw_));base=v>gh-0.45?base:low;}   // glazed ground floor
    if(gk==3.&&v<gh){float b=u/max(cell.x*2.,5.);base=mix(low*0.45,base,max(1.-bw(fract(b),0.06,0.94,fwidth(b)),step(gh-0.5,v)));w=0.;}      // set back behind columns
    if(strip*blank>0.5&&W>5.){w=bw(u,W*0.5-1.1,W*0.5+1.1,px)*bw(v,max(y0,1.),H-0.6,0.03);float r=bw(f.y,0.,0.12,fy)*0.8;base=mix(base,trim,w*r);w*=1.-r;}   // stair window from bottom to top
    if((gk==0.||gk==2.)&&v<pl)base=low*(0.94+0.12*h1(floor(vec2(u/1.1,1.))));
    if(mt==5.)w=max(w,0.22);
    if(v>H+0.1)w=0.;                    // gables
  }
  else if(vF.a>0.002){                       // house on or beyond the campus edge: real wall colour, windows by kind (around/build.py)
    float c=floor(vF.a*255.+0.5),shop=step(7.5,c),t=c-8.*shop,g0=shop>0.5?3.9:(t<1.5?1.2:0.5);base=lin(vF.rgb);vec3 pale=mix(base,vec3(0.74,0.72,0.67),0.55);
    float fl=t<1.5?3.75:(t<2.5?3.0:3.5),n=max(1.,floor((H-g0-0.5)/fl+0.5013));cell=vec2(t<1.5?2.5:(t<2.5?2.9:1.8),max(2.4,(H-g0-0.4)/n));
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
  else if(k<1.5){                       // 30.50 library tower: washed concrete panels between thin upright fins, two rows of windows half way up (photo of 2012)
    cell=vec2(2.1,3.44);vec2 g=st/cell,f=fract(g);float fx=fwidth(g.x),fy=fwidth(g.y),far=smoothstep(0.35,0.9,max(fx,fy)),row=floor(g.y);
    vec3 pan=vec3(0.43,0.335,0.205)*(0.86+0.28*texture2D(uNoise,st*0.9).g)*(0.95+0.1*h1(floor(g)));
    float fin=1.-bw(f.x,0.075,0.925,fx),seam=1.-bw(f.y,0.03,0.97,fy);
    base=mix(pan,vec3(0.10,0.085,0.07),seam*(1.-far));base*=1.-0.35*bw(f.x,0.075,0.17,fx)*(1.-far);
    float on=step(6.5,row)*step(row,8.5)+step(row,0.5);w=on*bw(f.x,0.1,0.9,fx)*bw(f.y,0.30,0.86,fy);w=mix(w,0.4*on,far);
    base=mix(base,vec3(0.60,0.59,0.55),mix(fin,0.15,far));
  }
  else if(k<2.5){                       // 30.51 library: pale stone, big openings over a colonnade
    base=vec3(0.72,0.655,0.53);cell=vec2(5.75,4.55);vec2 bq=vec2(u/0.6+0.5*mod(floor(v/0.25),2.),v/0.25);float jf=1.-smoothstep(0.12,0.45,max(fwidth(bq.x),fwidth(bq.y)));
    base*=1.+jf*(0.08*h1(floor(bq))-0.04-0.12*max(step(0.92,fract(bq.y)),step(0.97,fract(bq.x))));
    float east=step(0.7,N.x);vec2 s2=vec2(u-0.6,v-(east>0.5?10.6:1.1)),q=s2/vec2(5.75,east>0.5?4.4:4.75),f=fract(q);cell.y=4.6;float fx=fwidth(q.x),fy=fwidth(q.y);
    if(east>0.5&&v<9.9){float c=bw(fract(u/5.75),0.09,0.91,fwidth(u)/5.75);base=mix(base,vec3(0.17,0.155,0.13),c*step(v,9.3));w=c*max(bw(v,0.2,3.6,0.03),bw(v,5.2,8.2,0.03))*bw(fract(u/1.44),0.08,0.92,fwidth(u)/1.44)*0.8;}   // open two-storey hall
    else{w=bw(f.x,0.12,0.90,fx)*bw(f.y,0.24,0.88,fy)*step(east>0.5?10.6:1.1,v)*step(v,east>0.5?19.4:H-1.2);w*=1.-step(45.,vP.x)*(1.-east);      // the long sides are blank next to the entrance
      w*=1.-(bw(f.x,0.36,0.40,fx)+bw(f.x,0.62,0.66,fx))*(1.-smoothstep(0.02,0.1,fx));}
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
  else if(k<11.5){                      // Mensa hall (1962): pale panels over a glazed ground floor  [fronts approximate]
    base=vec3(0.76,0.76,0.74);cell=vec2(2.4,3.4);vec2 g=vec2(u,v);
    if(v<3.5){vec2 f=fract(g/vec2(2.4,3.5));float fx=fwidth(u)/2.4;w=bw(f.x,0.04,0.96,fx)*bw(v,0.35,3.25,0.03);base=vec3(0.30,0.31,0.32);}
    else{base=mix(base,vec3(0.70,0.70,0.69),step(0.5,fract(u/1.2))*0.35);float fy=fwidth(v);w=bw(v,4.7,6.9,fy)*bw(fract(u/2.4),0.05,0.95,fwidth(u)/2.4);}
  }
  else if(k<12.5){                      // 30.95 Audimax: white drum, glass foyer up to the canopy, metal slats above it (photo of 2009, aerial photo)
    vec2 dc=vP.xz-vec2(-61.9,-105.);float rd=length(dc);
    if(abs(rd-18.7)<0.5&&(H>12.||dc.y<0.)){
      float an=mod(degrees(atan(dc.y,dc.x)),360.),m=radians(an)*18.8,px=fwidth(vP.x)+fwidth(vP.z)+0.001;base=vec3(0.84,0.84,0.82);cell=vec2(4.7,9.);
      base*=1.-0.10*bw(fract(m/4.69),0.,0.01,px/4.69)*(1.-smoothstep(0.1,0.4,px))-0.06*bw(v,7.45,7.5,0.03);
      float q=(m-48.96)/4.69;w=bw(fract(q),0.,0.6,px/4.69)*step(0.,q)*step(q,4.)*bw(v,0.1,7.2,0.03);                       // tall windows to the south-west
      float b=bw(fract(q/0.6*3.),0.,0.05,px)+bw(fract(v/2.4),0.,0.035,fwidth(v)/2.4);base=mix(base,vec3(0.10,0.14,0.14),w);w*=1.-min(b,1.);
      base=mix(base,vec3(0.05),bw(fract((an-74.)/4.4),0.1,0.8,px*0.3)*step(74.,an)*step(an,87.2)*bw(v,11.7,12.5,0.03));}   // three vents
    else{
      float px=fwidth(u)+0.0005,f=u/1.65,post=1.-bw(fract(f),0.022,0.978,px/1.65),thick=1.-bw(fract(f*0.2),0.012,0.988,px/8.25);cell=vec2(1.65,2.1);
      float bar=max(max(bw(v,2.62,2.72,0.02),bw(v,4.74,4.82,0.02)),bw(v,6.4,6.47,0.02));post=mix(post,0.05,smoothstep(0.05,0.3,px/1.65));
      base=vec3(0.13,0.14,0.145);w=bw(v,0.08,7.95,0.03)*(1.-max(max(post,thick),bar*(1.-smoothstep(0.1,0.5,px))));
      if(v>8.05){w=0.;base=vec3(0.17,0.18,0.185);float sl=(v-9.1)/0.27;                                          // closed band, then five slats
        if(v>9.1)base=mix(vec3(0.045),vec3(0.27,0.28,0.285),mix(bw(fract(sl),0.18,0.92,fwidth(sl)),0.7,smoothstep(0.4,1.,fwidth(sl))));base*=1.-0.3*thick;}}
  }
  else if(k<13.5){                      // dark metal-clad institute blocks with ribbon windows
    base=vec3(0.115,0.12,0.125)*(0.9+0.2*step(0.5,fract(u/0.9)));cell=vec2(1.3,3.7);vec2 g=st-vec2(0.,1.0);
    float band=bw(fract(g.y/cell.y),0.2,0.66,fwidth(g.y)/cell.y);
    w=band*bw(fract(g.x/cell.x),0.05,0.95,fwidth(g.x)/cell.x)*step(1.0,v)*step(v,H-0.8)*0.9;
    w=mix(w,0.4*band*step(1.0,v)*step(v,H-0.8),smoothstep(0.4,1.0,fwidth(g.x)/cell.x));
  }
  else if(k<14.5){                      // Studentenhaus entrance hall: white render, glass porch with three double doors, tall windows (photos of 2013)
    base=v<0.35?vec3(0.50,0.49,0.46):vec3(0.84,0.82,0.76);cell=vec2(2.64,9.);float px=fwidth(u)+0.0005,south=step(0.7,N.z)*step(18.,W),du=u-W*0.5,ad=abs(du);
    float sx,on;if(south>0.5){float q=(ad-5.9)/2.63+0.5;sx=(fract(q)-0.5)*2.63;on=step(0.,q)*step(q,3.);}else{float n=max(1.,floor((W-1.)/2.9)),q=(u-0.5)/((W-1.)/n);sx=(fract(q)-0.5)*(W-1.)/n;on=step(0.,q)*step(q,n);}
    base=mix(base,vec3(0.42,0.415,0.40),on*bw(abs(sx),-1.,0.69,px)*bw(v,0.3,2.76,0.02));
    w=on*bw(abs(sx),-1.,0.53,px)*bw(v,0.48,2.6,0.02);float b=w*bw(abs(sx),-1.,0.05,px);base=mix(base,vec3(0.33,0.36,0.39),b);w-=b;
    if(south>0.5){float edge=ad<2.3?6.:(ad<4.6?5.3:4.72);base=mix(base,vec3(0.40,0.39,0.37),bw(v,edge-0.1,edge,0.015));base*=1.-0.25*bw(v,edge-0.2,edge-0.1,0.03);
      if(ad<4.2&&v<3.55){float q=du/2.64+1.5,f=(fract(q)-0.5)*2.64,af=abs(f),dr=step(af,1.)*step(0.,q)*step(q,3.),arch=step(length(vec2(af,max(0.,v-2.35))),0.86);
        float fm=max(max(step(3.33,v),step(4.08,ad)),dr*max(step(0.93,af),max(step(af,0.05)*step(v,2.3),max(bw(v,2.24,2.36,0.015),bw(v,1.05,1.12,0.015)))));
        base=mix(vec3(0.62,0.62,0.58),vec3(0.30,0.375,0.40),fm);w=(1.-fm)*mix(0.35,mix(0.55,1.,arch),dr);}}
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
  const mat = material({ name: 'city', vs: VS, fs: FS, side: T.DoubleSide, uniforms: { uFar: { value: farTex }, uFr: { value: frontTex() }, uPS: { value: c.ps || 0.02 } } });
  mat.defaultAttributeValues.aF = [0, 0, 0, 0];
  const m = new T.Mesh(g, mat); m.frustumCulled = false; m.name = 'city';
  // the depth pass needs the same int16 scaling
  m.userData.depthMat = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: `void main(){gl_Position=projectionMatrix*viewMatrix*vec4(position*${(c.ps || 0.02).toFixed(4)},1.);}`, fragmentShader: `void main(){gl_FragColor=vec4(1.);}` });
  return m;
}
