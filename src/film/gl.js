// Kleines WebGL2-Gerüst: Programme, Texturen, Zeichenbefehle für gemalte Ebenen.
export const BASE_W = 440, BASE_H = 956, CX = 220, CY = 478;

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec4 uView; // s, Breite, Höhe (CSS-px), Zeit
uniform vec4 uCam;  // x, Höhe, z, Brennweite
uniform vec4 uPan;  // Fluchtpunkt x, Horizont y, Nacht, Dämmerungstiefe
`;
const VERT = HEAD + `
vec2 proj(vec3 p){ float d=max(p.z-uCam.z,.05); return uPan.xy+uCam.w*vec2(p.x-uCam.x,uCam.y-p.y)/d; }
vec4 clip(vec2 b){ b=(b-vec2(220.,478.))*uView.x; return vec4(2.*b.x/uView.y,-2.*b.y/uView.z,0.,1.); }
`;
const FRAG = HEAD + `
uniform vec2 uRes; out vec4 o;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 base(){ return (gl_FragCoord.xy/uRes-.5)*vec2(uView.y,-uView.z)/uView.x+vec2(220.,478.); }
float vig(){ vec2 q=gl_FragCoord.xy/uRes-.5; return 1.-dot(q,q)*vec2(.62).x; }
float dith(){ return (hash(gl_FragCoord.xy)-.5)/200.; }
`;

/* Himmel der blauen Stunde und der Nacht */
const SKY = FRAG + `
uniform sampler2D uN, uMilky; uniform vec4 uSky; // Milchstraße, Glut, Wolken, gespiegelt
vec3 ramp(float h){
  vec3 c=mix(vec3(.945,.66,.49),vec3(.80,.52,.55),smoothstep(0.,58.,h));
  c=mix(c,vec3(.50,.37,.55),smoothstep(35.,165.,h));
  c=mix(c,vec3(.235,.27,.445),smoothstep(120.,320.,h));
  c=mix(c,vec3(.13,.29,.36),smoothstep(270.,620.,h));
  return c; }
void main(){
  vec2 b=base(); float h=uPan.y-b.y; if(uSky.w>.5) h=-h; h=abs(h);
  float x=b.x-uPan.x, night=uPan.z;
  vec3 c=vec3(0);
  if(night<.999){
    float dawn=uPan.w;
    vec3 day=mix(vec3(.99,.74,.55),vec3(.97,.67,.60),smoothstep(0.,80.,h)); day=mix(day,vec3(.72,.60,.70),smoothstep(60.,230.,h)); day=mix(day,vec3(.40,.53,.68),smoothstep(170.,420.,h)); day=mix(day,vec3(.22,.42,.54),smoothstep(380.,760.,h));
    c=mix(ramp(h),day,dawn);
    float g=exp(-pow((x-60.)/330.,2.)-h/105.); c+=vec3(.30,.15,.05)*g*uSky.y;
    // Wolkenbänder, von unten angeleuchtet
    vec2 q=vec2(x*.00050+uView.w*.0009+.21,h*.0036);
    float n=texture(uN,q).b*.62+texture(uN,q*vec2(2.7,2.1)+.37).b*.38;
    float n2=texture(uN,(q+vec2(0.,.020))*1.).b*.62+texture(uN,(q+vec2(0.,.020))*vec2(2.7,2.1)+.37).b*.38;
    float band=smoothstep(26.,90.,h)*(1.-smoothstep(250.,470.,h));
    float m=smoothstep(.49,.86,n)*band*uSky.z, lit=smoothstep(-.03,.12,n-n2);
    vec3 cl=mix(mix(vec3(.36,.29,.47),vec3(.66,.52,.62),dawn),mix(mix(vec3(.98,.66,.52),vec3(.72,.48,.60),smoothstep(60.,300.,h)),vec3(1.,.82,.70),dawn),lit);
    c=mix(c,cl,m*.80);
    // Sonne: steigt hinter dem Segel aus dem Dunst
    vec2 sq=vec2(x-12.,h-mix(-46.,84.,dawn)); float sd=length(sq);
    vec3 su=dawn*(vec3(1.,.52,.26)*exp(-sd/125.)*.46+vec3(1.,.70,.46)*exp(-sd*sd/2600.)*.42); c=1.-(1.-min(c,1.))*(1.-min(su,1.)); c=mix(c,vec3(1.,.93,.80),(1.-smoothstep(23.,27.,sd))*smoothstep(.05,.35,dawn));
  }
  if(night>.001){
    vec3 nc=mix(vec3(.052,.165,.215),vec3(.020,.060,.115),smoothstep(0.,420.,h));
    nc=mix(nc,vec3(.014,.034,.075),smoothstep(360.,1000.,h));
    nc+=vec3(.05,.16,.16)*exp(-h/46.)*.8;
    vec2 u=vec2(x/1400.+.5,h/1500.);
    vec3 mk=texture(uMilky,u).rgb; nc+=mk*uSky.x*smoothstep(4.,120.,h);
    c=mix(c,nc,night);
  }
  o=vec4(c*vig()+dith(),1.);
}`;

/* Meer */
const SEA = FRAG + `
uniform sampler2D uN, uR; uniform vec4 uSea; // Unruhe, Meeresleuchten, Fahrt, Spiegelschärfe
uniform vec4 uBoat; // x, z, Richtung x, Richtung z (wohin das Kielwasser zieht)
uniform vec4 uWake; // Stärke, Zeitweg, Schaum hell, Laternenschein
uniform vec4 uRing[2]; // x,z,Alter,Stärke
uniform vec4 uGlowA; // x,z,Radius,Stärke (warmes Licht auf dem Wasser)
void main(){
  vec2 b=base(); float dy=b.y-uPan.y; if(dy<.4) discard;
  float f=uCam.w, d=f*uCam.y/dy, t=uView.w, night=uPan.z;
  vec2 p=vec2(uCam.x+(b.x-uPan.x)*d/f, uCam.z+d);
  vec2 q=p+vec2(t*.10,-t*.07);
  vec4 a1=texture(uN,q*.031+vec2(t*.004,t*.007));
  vec4 a2=texture(uN,mat2(.8,.6,-.6,.8)*q*.093+vec2(-t*.011,t*.013));
  vec4 a3=texture(uN,mat2(.6,-.8,.8,.6)*q*.31+vec2(t*.021,-t*.017));
  float cl=smoothstep(22.,5.,d);
    vec2 s=((a1.rg-.5)*1.05+(a2.rg-.5)*.95+(a3.rg-.5)*.70*(1.-.55*cl))*uSea.x;
  float hgt=(a1.b+a2.b+a3.b)*.3333;
  float ringL=0.;
  for(int i=0;i<2;i++){ vec4 r=uRing[i]; if(r.w>.001){
    vec2 e=p-r.xy; float l=length(e)+1e-4, fr=r.z*.62; float w=exp(-pow((l-fr*.62)/(.10+fr*.36),2.))*r.w*exp(-r.z*.55);
    float ph=(l-fr)*26./(1.+r.z*.35); s+=e/l*cos(ph)*w*.16; ringL+=sin(ph)*w; } }
  // Kielwasser
  vec2 wd=uBoat.zw; vec2 e=p-uBoat.xy; float al=dot(e,wd), ac=e.x*wd.y-e.y*wd.x;
  float foam=0., glow=0., arm=0., web=0.;
  if(uWake.x>.001 && al>-6.){
    float back=max(al,0.), wid=.55+back*.055, aw=abs(ac+sin(back*.16+t*.25)*back*.012);
    vec2 fq=vec2(ac,al-uWake.y);
    vec2 wp=(a2.rg-.5)*.9+(a3.rg-.5)*.45;
    vec4 w1=texture(uN,(fq+wp*1.6)*vec2(.15,.085)), w2=texture(uN,(fq-wp)*vec2(.40,.24)+.31);
    float turb=w1.a*.62+w2.a*.62; web=turb;
    float core=exp(-pow(aw/wid,2.))*smoothstep(-.6,.8,al);
    float dec=exp(-back*.045);
    float al2=al+4.1, sp=.62+max(al2,0.)*.30; // V-Wellen
    float ridge=exp(-pow((aw-sp)/(.16+max(al2,0.)*.028),2.))*smoothstep(0.,1.2,al2)*exp(-max(al2,0.)*.06);
    float ridge2=exp(-pow((aw-sp*.62)/(.14+max(al2,0.)*.025),2.))*smoothstep(1.,4.,al2)*exp(-max(al2,0.)*.07)*.6;
    arm=ridge+ridge2;
    float hl=smoothstep(-4.1,-3.7,al)*(1.-smoothstep(3.5,6.,al)), hw=.05+.045*(al+4.1); hl*=exp(-pow((aw-hw)/(.07+.030*(al+4.1)),2.));
    foam=smoothstep(.34,.80,turb*(.45+.75*core))*core*dec+smoothstep(.40,.86,turb*.62+arm*.38)*arm*.9+smoothstep(.22,.62,turb*.5+hl*.42)*hl;
    glow=core*dec*(.34+1.7*turb*turb)+arm*(.22+1.5*turb*turb)+hl*.8;
    s+=vec2(ac>0.?1.:-1.,.35)*arm*.10*uWake.x+(w2.rg-.5)*core*dec*.5*uWake.x;
    foam*=uWake.x; glow*=uWake.x;
  }
  float sm=dy/sqrt(dy*dy+f*f);
  float near=smoothstep(0.,420.,dy);
  vec2 off=vec2(2.*s.x*dy*.9, 2.*s.y*f*(.050+.13*near));
  vec2 bb=b+off; { float v=bb.y-uPan.y; bb.y=uPan.y+sqrt(v*v+min(dy*dy,320.)); }
  vec2 k=uView.x/vec2(uView.y,-uView.z); vec2 uv=(bb-vec2(220.,478.))*k+.5;
  float lod=mix(1.,3.0,near)+cl*1.3; float sp2=(3.+dy*(.06+.07*cl))*k.y;
  vec3 r=textureLod(uR,uv,lod).rgb*.5+textureLod(uR,uv+vec2(0.,sp2),lod).rgb*.25+textureLod(uR,uv-vec2(0.,sp2),lod).rgb*.25;
  r=mix(r,r*r*1.55,near*.75*(1.-night));
  float F=.10+.90*pow(1.-sm,mix(3.0,2.5,night));
  vec3 deep=mix(vec3(.085,.215,.285),vec3(.010,.056,.088),night);
  deep=mix(deep,vec3(.17,.20,.33),(1.-night)*exp(-dy/260.)*.7); deep=mix(deep,mix(vec3(.12,.36,.43),vec3(.40,.44,.52),exp(-dy/200.)),uPan.w*(1.-night)*.85);
  deep+=(hgt-.5)*mix(vec3(.16,.16,.22),vec3(.0,.10,.12),night)*(.5+near);
  vec3 c=mix(deep,r*mix(vec3(1.02,.94,.93),vec3(.95),night),clamp(F*(1.-.60*cl*smoothstep(60.,300.,dy)*(1.-night))-s.y*.9,.04,1.));
  float dusk=1.-night;
  if(cl*dusk>.01){ // Nahaufnahme am Abend: ruhige Dünung, Himmelsglanz auf den Rücken, Lampengold in feinen Schlieren
    vec4 r1=texture(uN,p*vec2(.13,.78)+vec2(t*.012,t*.034)+a1.rg*.07), r2=texture(uN,p*vec2(.27,1.7)+vec2(-t*.019,t*.046)+.3);
    float w=r1.b*.62+r2.b*.38, bk=1.-smoothstep(150.,640.,dy)*.65;
    c=mix(c,c*.80,smoothstep(.50,.36,w)*cl*dusk); vec2 g=(p-uGlowA.xy)/(uGlowA.z*.75); float gg=exp(-dot(g,g));
    c=mix(c,mix(vec3(.47,.37,.50),vec3(1.,.60,.33),clamp(gg*1.3,0.,1.)),smoothstep(.55,.70,w)*(.34+.42*gg)*bk*cl*dusk); }
  // Schimmer der Wellenkämme im Abendlicht
  float cr=smoothstep(.10,.34,-s.y+(hgt-.5)*.7);
  c+=mix(vec3(.55,.36,.38),vec3(.03,.10,.13),night)*cr*(.10+.10*near);
  c+=(max(ringL,0.)*1.15+min(ringL,0.)*.30)*mix(vec3(.62,.44,.34),vec3(.1,.3,.3),night)*.62;
  if(uGlowA.w>0.){ vec2 g=(p-uGlowA.xy)/uGlowA.z; float gg=exp(-dot(g,g)*vec2(1.).x)*uGlowA.w*(1.-.9*cl*dusk); c+=vec3(1.,.62,.30)*gg*(.10+.9*smoothstep(.0,.22,s.x*.4+s.y+.06)); }
  vec3 fc=mix(vec3(.93,.80,.79),vec3(.45,.95,.88),night);
  c=mix(c,fc,clamp(foam*uWake.z,0.,.9));
  if(uSea.y>.001){
    vec3 teal=vec3(.03,.50,.56), hot=vec3(.50,1.,.90);
    c+=uSea.y*(teal*glow*.78+hot*pow(clamp(glow*.74,0.,1.05),3.2)*.70);
    float crest=smoothstep(.05,.36,-s.y/max(uSea.x,.1)*.55+(hgt-.5)*1.1), pool=smoothstep(.40,.72,a1.b*.6+a2.b*.4);
    float am=exp(-abs(ac)*.13)*.8+exp(-d*.10)*.5;
    c+=uSea.y*teal*(crest*(.10+.45*am*pool)+.16*am*pool*pool);
    c+=uSea.y*vec3(.0,.120,.140)*exp(-abs(ac)*.12)*exp(-abs(al)*.022);
  }
  float hz=exp(-dy/mix(16.,9.,night)); vec3 hc=mix(mix(vec3(.88,.58,.50),vec3(1.,.76,.58),uPan.w),vec3(.06,.19,.225),night);
  c=mix(c,hc,hz*mix(.62,.5,night));
  o=vec4(c*vig()+dith(),1.);
}`;

/* Gemalte Ebene */
const SPV = VERT + `
uniform vec4 uRect; uniform vec4 uPos; // Anker x,y,z, Drehung
uniform vec4 uMod; // Maßstab x, y, Biegung, Spiegel(-1/1)
out vec2 vU; out vec2 vW;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); vU=vec2(c.x,1.-c.y);
  vec2 l=mix(uRect.xy,uRect.zw,c)*uMod.xy; l.x+=uMod.z*l.y;
  float a=uPos.w,ca=cos(a),sa=sin(a); vec2 w=uPos.xy+vec2(l.x*ca-l.y*sa,l.x*sa+l.y*ca); vW=w;
  gl_Position=clip(proj(vec3(w.x,w.y*uMod.w,uPos.z))); }`;
const SPF = FRAG + `
in vec2 vU; in vec2 vW; uniform sampler2D uT, uN;
uniform vec4 uAmb;   // Umgebungslicht, Deckkraft
uniform vec4 uHaze;  // Dunst
uniform vec4 uFx;    // Unschärfe, Schein, Wasserlinie(1/0), Lichtspiel
uniform vec4 uRim;   // Streiflicht rgb, Weite
uniform vec4 uLamp[3];
uniform vec4 uRun;   // Lauflicht: Stärke, Frequenz, Phase, Additiv
void main(){
  // Unschärfe ohne Ruck: Sie beginnt bei der Stufe, die der Browser für diese Größe ohnehin nähme, und die Nachbarn kommen nach und nach dazu.
  vec2 ts=vec2(textureSize(uT,0)), dx=dFdx(vU)*ts, dy=dFdy(vU)*ts; float own=max(0.,.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1e-8)));
  vec4 c=texture(uT,vU,max(0.,uFx.x-own));
  float nb=smoothstep(1.,2.,uFx.x)*.6; if(nb>0.){ vec2 e=exp2(uFx.x)*.5/ts; c=c*(1.-nb)+nb*.25*(textureLod(uT,vU+e,uFx.x)+textureLod(uT,vU-e,uFx.x)+textureLod(uT,vU+vec2(e.x,-e.y),uFx.x)+textureLod(uT,vU+vec2(-e.x,e.y),uFx.x)); }
  vec3 L=uAmb.rgb;
  for(int i=0;i<3;i++){ if(uLamp[i].w>0.){ vec2 e=(vW-uLamp[i].xy)/uLamp[i].z; L+=vec3(1.,.66,.34)*uLamp[i].w/(1.+dot(e,e)*3.2)*smoothstep(1.9,.4,length(e)); } }
  vec3 r=c.rgb*L;
  if(uFx.w>0.){ float t=uView.w; float n=texture(uN,vW*vec2(.12,.34)+vec2(t*.021,t*.033)).b+texture(uN,vW*vec2(.17,.46)-vec2(t*.027,-t*.019)).b; float k=smoothstep(.0,1.,1.-abs(n-1.)*3.4); k*=k*.8; r+=c.rgb*vec3(1.,.74,.5)*k*uFx.w*smoothstep(1.35,0.,vW.y); }
  if(uRim.w>0.){ vec2 px=uRim.w/vec2(textureSize(uT,0)); float a2=textureLod(uT,vU+px*vec2(0.,-1.),1.5).a*.5+textureLod(uT,vU+px*vec2(-.8,-.2),1.5).a*.5; r+=uRim.rgb*c.a*clamp(1.-a2,0.,1.); }
  vec3 hh=max(r-.70*c.a,0.); r=r-hh+hh/(1.+hh*2.0);
  r=mix(r,uHaze.rgb*c.a,uHaze.a);
  if(uRun.x>0.) r*=1.+uRun.x*sin(vU.x*uRun.y-uRun.z);
  if(uFx.y>0.){ vec3 g=textureLod(uT,vU,3.).rgb*.25+textureLod(uT,vU,4.).rgb*.35+textureLod(uT,vU,5.2).rgb*.55; r+=g*uFx.y; }
  float a=uAmb.a; if(uFx.z>0.){ float wl=(vW.y+.012*sin(vW.x*5.+uView.w*1.7)+.008*sin(vW.x*11.-uView.w*2.3)); a*=smoothstep(-.012,.012,wl); }
  o=vec4(r*vig(),c.a*(1.-uRun.w))*a;
}`;
/* Weicher Lichtschein ohne Textur */
const GLF = FRAG + `
in vec2 vU; in vec2 vW; uniform vec4 uAmb; uniform vec4 uFx;
void main(){ vec2 q=vU*2.-1.; float r=length(q); float g=pow(max(1.-r,0.),uFx.x); g=g*.75+.25*pow(max(1.-r,0.),uFx.x*4.); o=vec4(uAmb.rgb*g*uAmb.a+dith()*step(r,1.)*uAmb.a,0.); }`;

/* Bugwelle und Schaum an der Bordwand */
const FOF = FRAG + `
in vec2 vU; in vec2 vW; uniform sampler2D uN; uniform vec4 uAmb; uniform vec4 uPos; uniform vec4 uFx; // Fahrt, Weg, Nacht
void main(){ float al=vW.x-uPos.x, y=vW.y, st=al-4.2;
  float h=.40*exp(-pow((al+3.45)/.42,2.))+.17*exp(-pow((al+2.3)/1.1,2.))+.055+.20*exp(-pow((al-4.6)/.8,2.)); h*=smoothstep(-4.15,-3.75,al)*exp(-max(st,0.)*.16);
  vec2 q=vec2((al-uFx.y)*.10,y*.55-uView.w*.05); float n=texture(uN,q).a*.6+texture(uN,q*2.6+.4).a*.55; h*=uFx.x*(.55+.85*n);
  float a=smoothstep(h+.02,h*.45,y)*smoothstep(-.05,.0,y)*smoothstep(.12,.50,n+.25*exp(-pow((al+3.4)/.6,2.)))*smoothstep(.0,.05,h);
  o=vec4(uAmb.rgb*(.72+.5*n)*a*vig(),a*(1.-.55*uFx.z))*uAmb.a; }`;

/* Netz: Segel, Leinen, Linie am Himmel */
const MSV = VERT + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aU; uniform vec4 uPos; uniform vec4 uMod; uniform vec4 uKind;
out vec4 vU; out vec2 vW; out vec2 vR;
void main(){ vU=aU; vec2 l=aP.xy; float a=uPos.w,ca=cos(a),sa=sin(a); vec2 w=uPos.xy+vec2(l.x*ca-l.y*sa,l.x*sa+l.y*ca); vW=w;
  vR=vec2(aU.x,aP.z); if(uKind.x>1.5) gl_Position=clip(vec2(uPan.x+l.x,uPan.y-l.y*uMod.w)); else gl_Position=clip(proj(vec3(w.x,w.y*uMod.w,uPos.z))); }`;
const MSF = FRAG + `
in vec4 vU; in vec2 vW; in vec2 vR; uniform sampler2D uT; uniform vec4 uAmb, uKind, uTint, uBack; uniform vec4 uLamp[3];
void main(){
  if(uKind.x<.5){ // Tuch
    vec4 c=texture(uT,vU.xy); vec3 L=uAmb.rgb*vU.z;
    for(int i=0;i<3;i++){ if(uLamp[i].w>0.){ vec2 e=(vW-uLamp[i].xy)/uLamp[i].z; L+=vec3(1.,.66,.34)*uLamp[i].w/(1.+dot(e,e)*3.2)*smoothstep(1.9,.4,length(e)); } }
    L+=uBack.rgb*uBack.a*(.55+.45*vU.w)*vU.z; c.rgb*=L; vec3 hh=max(c.rgb-.74,0.); c.rgb=c.rgb-hh+hh/(1.+hh*2.); vec2 fw=fwidth(vR)*1.3, ed=min(vR,1.-vR)/max(fw,1e-5); o=vec4(c.rgb*vig(),c.a)*uAmb.a*clamp(min(ed.x,ed.y),0.,1.);
  } else if(uKind.x<1.5){ // Seil
    float v=vU.y, sh=sqrt(max(1.-v*v,0.)); float tw=.5+.5*sin(vU.x*uKind.y+v*1.9); vec3 c=uTint.rgb*(.42+.58*sh)*(.70+.36*tw); vec3 L=uAmb.rgb;
    for(int i=0;i<3;i++){ if(uLamp[i].w>0.){ vec2 e=(vW-uLamp[i].xy)/uLamp[i].z; L+=vec3(1.,.66,.34)*uLamp[i].w/(1.+dot(e,e)*3.2)*smoothstep(1.9,.4,length(e)); } }
    float a=smoothstep(1.,.72,abs(v))*uAmb.a; o=vec4(c*L*vig(),1.)*a;
  } else { // Lichtlinie
    float v=abs(vU.y), cut=smoothstep(uKind.y,uKind.y-.004,vU.x); float head=exp(-pow((vU.x-uKind.y)/.018,2.))*uKind.z;
    float core=smoothstep(.17,.05,v), gl=pow(1.-v,3.)*.30; o=vec4(uTint.rgb*(core*(.8+head*1.6)+gl*(1.+3.*head))*cut*uAmb.a,0.);
  }
}`;

/* Sterne, Funken */
const PTV = VERT + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aU; uniform vec4 uKind; uniform vec4 uMod; uniform float uPx; uniform vec4 uPos;
out vec4 vC; 
vec3 col(float k){ return k<.6?mix(vec3(.82,.91,1.),vec3(1.,.97,.90),k/.6):mix(vec3(1.,.97,.90),vec3(1.,.74,.52),(k-.6)/.4); }
void main(){ float t=uView.w; vec2 b; float s=aU.x, br=1.;
  if(uKind.x<.5){ b=vec2(uPan.x+aP.x,uPan.y-aP.y*uMod.w); float tw=.5+.5*sin(t*(1.1+aU.y*2.6)+aU.y*61.); br=mix(1.,tw,.45*uKind.z)*uKind.y; br*=smoothstep(0.,150.,aP.y); vC=vec4(col(aU.z)*aU.w*br,0.); if(uMod.w<0.) b.x+=sin(aP.y*.09+t*1.3)*2.2; }
  else if(uKind.x<1.5){ // Funken im Kielwasser
    float z=mod(aP.z+uKind.z,uPos.w); float w=.35+z*.10; vec3 p=vec3(uPos.x+aP.x*w,.02,uPos.z-z); b=proj(p); float dd=p.z-uCam.z; float life=fract(aU.y*7.+t*(.35+aU.y*.5)); br=pow(sin(life*3.1416),6.)*uKind.y*exp(-z*.035); s=aU.x*clamp(uCam.w/dd*.022,.6,4.5)*step(.5,dd); vC=vec4(mix(vec3(.30,.95,.86),vec3(.85,1.,.95),aU.z)*br,0.); }
  else { // Punkte der Karte: erscheinen der Reihe nach
    b=vec2(uPan.x+aP.x,uPan.y-aP.y); float a=smoothstep(aP.z,aP.z+.05,uKind.y); float pop=exp(-pow((uKind.y-aP.z-.03)/.035,2.)); br=a*(.82+.18*sin(t*1.4+aU.y*40.))+pop*1.1; s=aU.x*(1.+pop*.9); vC=vec4(mix(vec3(.75,.90,1.),vec3(1.,.86,.58),aU.z)*aU.w*br*uKind.z,0.); }
  if(uKind.x<.5&&uMod.w<0.&&uPos.w>.5){ float yy=aP.y; float dm=smoothstep(uPos.y*.6,uPos.y*1.4,abs(aP.x-uPos.x)+max(0.,yy-uPos.z)); vC.rgb*=dm*exp(-yy*.0042)*(.35+.65*smoothstep(-.2,.7,sin(t*1.7+aU.y*50.+yy*.1))); s*=.85; }
  gl_Position=br<.004?vec4(9.):clip(b); gl_PointSize=max(s*uPx,1.); }`;
const PTF = FRAG + `
in vec4 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); float g=exp(-r*7.)+.16*exp(-r*2.2)-.018; if(g<=0.) discard; o=vec4(vC.rgb*g,0.); }`;

/* Milchstraße: einmal beim Laden gerechnet */
const MWF = FRAG + `
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<7;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
void main(){ vec2 u=gl_FragCoord.xy/uRes; vec2 p=vec2((u.x-.5)*1400.,u.y*1500.);
  float ax=p.y*.20+18.*sin(p.y*.0042)-6.; float ac=(p.x-ax)*.98, al=p.y; vec2 q=vec2(ac,al)/150.;
  vec2 w=vec2(fbm(q*1.1+3.),fbm(q*1.1+11.))-.5;
  float wd=92.+al*.055+50.*(fbm(vec2(al/210.,4.))-.5); float g=exp(-pow(abs(ac)/wd,1.9)*1.25), wide=exp(-pow(abs(ac)/(wd*2.5),2.));
  float cl=fbm(q*2.1+w*1.7), fine=fbm(q*6.+w*2.6+5.);
  float dust=smoothstep(.44,.70,fbm(vec2(ac/44.,al/120.)+w*2.6+20.)+.17*exp(-pow((ac+16.*sin(al/90.))/20.,2.)));
  float br=g*(.50+.85*smoothstep(.28,.76,cl))*(.55+.90*fine); vec2 hp=floor(gl_FragCoord.xy); float sp=pow(hash(hp+.5),26.)*g+pow(hash(hp*1.7+9.),60.)*wide;
  vec3 warm=vec3(1.,.80,.62), cool=vec3(.42,.66,.82), rose=vec3(.72,.46,.62);
  vec3 c=mix(cool,warm,smoothstep(.15,.85,g*(.55+.6*cl)))*br*.56+sp*vec3(.80,.78,.74)*.30;
  c+=rose*g*smoothstep(.52,.80,fbm(q*2.7+w+40.))*.20; c+=vec3(.05,.16,.21)*wide*(.45+.8*cl);
  c*=1.-.80*dust*min(g*1.4,1.); c+=vec3(.012,.035,.055)*fbm(q*.7+60.);
  o=vec4(c+(hash(gl_FragCoord.xy)-.5)/170.,1.); }`;
const FSV = `#version 300 es
void main(){ vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; gl_Position=vec4(v,0,1); }`;
const BLF = FRAG + `uniform sampler2D uT; uniform float uA; void main(){ o=vec4(texture(uT,gl_FragCoord.xy/uRes).rgb,1.)*uA; }`;

/** Wirft, wenn es kein WebGL2 gibt oder ein Shader nicht übersetzt; `step` läuft nach jedem Programm. */
export async function makeGL(canvas, keep, step) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: keep, powerPreference: 'high-performance' });
  if (!gl || gl.isContextLost()) throw new Error('WebGL2 fehlt');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s)); return s; };
  const prog = (v, f) => {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Programm: ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    gl.useProgram(p); if (u.uT) gl.uniform1i(u.uT, 0); if (u.uN) gl.uniform1i(u.uN, 1); if (u.uR) gl.uniform1i(u.uR, 0); if (u.uMilky) gl.uniform1i(u.uMilky, 0);
    return { p, u };
  };
  const P = {}; for (const [k, v, f] of [['sky', FSV, SKY], ['sea', FSV, SEA], ['spr', SPV, SPF], ['glow', SPV, GLF], ['foam', SPV, FOF], ['mesh', MSV, MSF], ['pts', PTV, PTF], ['blit', FSV, BLF]]) { P[k] = prog(v, f); await step(); }
  const vao = gl.createVertexArray();
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  function texture(src, { repeat = false, mips = true, w, h, an = 1 } = {}) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    if (src instanceof Uint8Array) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); }
    else if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (aniso && an > 1) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, an);
    if (!src && mips) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  const target = (w, h, mips) => { const tex = texture(null, { w, h, mips }); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); } }; };

  // Netze und Punkte
  const mesh = (idx, dyn = true) => { const v = gl.createVertexArray(), b = gl.createBuffer(), ib = idx && gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); } gl.bindVertexArray(null); return { v, b, n: idx ? idx.length : 0, idx: !!idx, set(a, count) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); if (!idx) this.n = count ?? a.length / 7; return this; } }; };

  let F = null, cur = null; // aktueller Rahmen, aktives Programm
  const use = (q) => { if (cur === q) return; cur = q; gl.useProgram(q.p); const u = q.u; if (q.frame !== F) { q.frame = F; if (u.uView) gl.uniform4fv(u.uView, F.view); if (u.uCam) gl.uniform4fv(u.uCam, F.cam); if (u.uPan) gl.uniform4fv(u.uPan, F.pan); if (u.uRes) gl.uniform2fv(u.uRes, F.res); } };
  // Uniforme nur setzen, wenn sie sich geändert haben: spart die Hälfte der Aufrufe
  const set4 = (q, k, a, b, c, d) => { const m = q.last ??= {}, l = m[k]; if (l && l[0] === a && l[1] === b && l[2] === c && l[3] === d) return; if (l) { l[0] = a; l[1] = b; l[2] = c; l[3] = d; } else m[k] = [a, b, c, d]; gl.uniform4f(q.u[k], a, b, c, d); };
  const setA = (q, k, v) => set4(q, k, v[0], v[1], v[2], v[3]), setL = (q, v) => { if (v === LAMP0 && q.dark) return; q.dark = v === LAMP0; gl.uniform4fv(q.u.uLamp, v); };
  const NO = [0, 0, 0, 0], LAMP0 = new Float32Array(12), ONE = [1, 1, 1, 1];
  const G = {
    gl, texture, target, mesh, noise: null,
    begin(frame) { F = frame; cur = null; gl.bindFramebuffer(gl.FRAMEBUFFER, frame.fb ?? null); gl.viewport(0, 0, frame.res[0], frame.res[1]); if (frame.clear) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } /* sonst schiene das vorige Bild durch, und die Grafik des iPhones müsste es erst laden */ gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.noise); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(vao); },
    blend(on) { if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND); },
    /** nur Zeilen über bzw. unter dem Horizont rechnen */
    band(top) { const [w, h] = F.res, y = Math.round(h * (.5 - (F.pan[1] - CY) * F.view[0] / F.view[2])); gl.enable(gl.SCISSOR_TEST); top ? gl.scissor(0, Math.max(0, y - 2), w, Math.max(0, h - Math.max(0, y - 2))) : gl.scissor(0, 0, w, Math.max(0, Math.min(h, y + 2))); },
    sky(milky, sky) { G.band(F.flip > 0); G.blend(false); use(P.sky); gl.bindTexture(gl.TEXTURE_2D, milky); gl.uniform4fv(P.sky.u.uSky, sky); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); G.blend(true); },
    sea(refl, o) { G.band(false); G.blend(false); use(P.sea); const u = P.sea.u; gl.bindTexture(gl.TEXTURE_2D, refl); gl.uniform4fv(u.uSea, o.sea); gl.uniform4fv(u.uBoat, o.boat); gl.uniform4fv(u.uWake, o.wake); gl.uniform4fv(u.uRing, o.ring); gl.uniform4fv(u.uGlowA, o.glow ?? NO); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); G.blend(true); },
    sprite(t, x, y, z, o = {}) {
      use(P.spr); const q = P.spr; gl.bindTexture(gl.TEXTURE_2D, t.tex);
      const r = t.rect, a = o.amb ?? ONE; set4(q, 'uRect', r[0], r[1], r[2], r[3]); set4(q, 'uPos', x, y, z, o.rot ?? 0); set4(q, 'uMod', o.sx ?? 1, o.sy ?? 1, o.skew ?? 0, F.flip);
      set4(q, 'uAmb', a[0], a[1], a[2], o.a ?? 1); setA(q, 'uHaze', o.haze ?? NO); set4(q, 'uFx', o.blur ?? 0, o.glow ?? 0, o.water ? 1 : 0, o.caus ?? 0); setA(q, 'uRim', F.flip < 0 ? NO : o.rim ?? NO); setL(q, o.lamps ?? LAMP0); set4(q, 'uRun', o.run ?? 0, o.runF ?? 0, o.runP ?? 0, o.add ? 1 : 0);
      gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    glow(x, y, z, rx, ry, c, a, pow = 2.4) { if (a <= .002) return; use(P.glow); const q = P.glow; set4(q, 'uRect', -rx, -ry, rx, ry); set4(q, 'uPos', x, y, z, 0); set4(q, 'uMod', 1, 1, 0, F.flip); set4(q, 'uAmb', c[0], c[1], c[2], a); set4(q, 'uFx', pow, 0, 0, 0); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    foam(x, z, amount, way, night, c) { use(P.foam); const u = P.foam.u; gl.uniform4f(u.uRect, -4.4, -.06, 22, .8); gl.uniform4f(u.uPos, x, 0, z, 0); gl.uniform4f(u.uMod, 1, 1, 0, F.flip); gl.uniform4f(u.uAmb, c[0], c[1], c[2], 1); gl.uniform4f(u.uFx, amount, way, night, 0); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    drawMesh(m, x, y, z, o = {}) {
      use(P.mesh); const u = P.mesh.u; if (o.tex) gl.bindTexture(gl.TEXTURE_2D, o.tex); const a = o.amb ?? ONE;
      gl.uniform4f(u.uPos, x, y, z, o.rot ?? 0); gl.uniform4f(u.uMod, 1, 1, 0, F.flip); gl.uniform4fv(u.uKind, o.kind ?? NO); gl.uniform4f(u.uAmb, a[0], a[1], a[2], o.a ?? 1); gl.uniform4fv(u.uTint, o.tint ?? ONE); gl.uniform4fv(u.uBack, o.back ?? NO); gl.uniform4fv(u.uLamp, o.lamps ?? LAMP0);
      gl.bindVertexArray(m.v); if (m.idx) gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); else gl.drawArrays(gl.TRIANGLE_STRIP, 0, m.n);
    },
    points(m, kind, pos = NO, flip = F.flip) { use(P.pts); const u = P.pts.u; gl.uniform4fv(u.uKind, kind); gl.uniform4f(u.uMod, 1, 1, 0, flip); gl.uniform4fv(u.uPos, pos); gl.uniform1f(u.uPx, F.res[0] / F.view[1] * Math.max(.8, F.view[0])); gl.bindVertexArray(m.v); gl.drawArrays(gl.POINTS, 0, m.n); },
    blit(tex, a) { G.blend(true); use(P.blit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(P.blit.u.uA, a); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    /** Milchstraße in eine Textur rechnen */
    milky(w, h) { const q = prog(FSV, MWF), t = target(w, h, false); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(q.p); gl.uniform2f(q.u.uRes, w, h); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteProgram(q.p); return t.tex; },
  };
  return G;
}

/** Kachelbares Wellenfeld: RG Steigung, B Höhe, A verwirbelter Schaum. Fließkomma, damit Nahaufnahmen keine Stufen zeigen. */
export function noiseTex(gl, n, rnd, aniso) {
  const T = 2 * Math.PI, C = Float32Array.from({ length: n }, (_, i) => Math.cos(T * i / n)), q = n * .75;
  const field = (count, k0, k1, sx, pw, grad) => { const H = new Float32Array(n * n), GX = grad && new Float32Array(n * n), GZ = grad && new Float32Array(n * n); let c = 0, m = 0, g = 0;
    while (c < count) { const kx = Math.round((rnd() - .5) * 2 * k1 * sx), kz = Math.round((rnd() - .5) * 2 * k1), k = Math.hypot(kx / sx, kz); if (k < k0 || k > k1) continue; c++; const a = Math.pow(k, -pw), ph = Math.floor(rnd() * n);
      for (let y = 0, e = 0; y < n; y++) for (let x = 0; x < n; x++, e++) { const i = (((kx * x + kz * y + ph) % n) + n) % n; H[e] += a * C[i]; if (grad) { const s = a * C[(i + q) % n]; GX[e] -= s * kx; GZ[e] -= s * kz; } } }
    for (let e = 0; e < n * n; e++) { m = Math.max(m, Math.abs(H[e])); if (grad) g = Math.max(g, Math.abs(GX[e]), Math.abs(GZ[e])); } return { H, GX, GZ, m, g }; };
  const w = field(54, 1.5, 20, .65, 1.35, true), r = [field(16, 2, 6, 1, .5), field(20, 6, 13, 1, .5), field(24, 13, 26, 1, .5)];
  let D = new Float32Array(n * n * 4); for (let e = 0; e < n * n; e++) { let a = 0; [.5, .32, .24].forEach((v, i) => { const z = 1 - Math.min(1, Math.abs(r[i].H[e]) / r[i].m * 2.6); a += v * z * z; }); D.set([.5 + .5 * w.GX[e] / w.g, .5 + .5 * w.GZ[e] / w.g, .5 + .5 * w.H[e] / w.m, a], e * 4); }
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  for (let l = 0, m = n; ; l++) { gl.texImage2D(gl.TEXTURE_2D, l, gl.RGBA16F, m, m, 0, gl.RGBA, gl.FLOAT, D); if (m === 1) break; const h = m / 2, E = new Float32Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < 4; c++) { const a = (2 * y * m + 2 * x) * 4 + c; E[(y * h + x) * 4 + c] = (D[a] + D[a + 4] + D[a + m * 4] + D[a + m * 4 + 4]) / 4; } D = E; m = h; }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const ex = gl.getExtension('EXT_texture_filter_anisotropic'); if (ex) gl.texParameterf(gl.TEXTURE_2D, ex.TEXTURE_MAX_ANISOTROPY_EXT, aniso); return t;
}
