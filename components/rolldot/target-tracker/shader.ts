/** Covers the whole canvas with one triangle. */
export const FULL = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

/**
 * A heavy glass with a liquid in it. Every ray of light is followed through the wall, the liquid and out again at the back,
 * and it bends at each of them. Lengths are in radii of the glass, which stands on y = 0.
 */
export const GLASS = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform vec4 uView;    // height in the middle, units per pixel, half the picture in pixels
uniform vec2 uEye;     // height and distance
uniform vec4 uGlass;   // floor, line, top, inner radius
uniform float uTurn;   // how far the glass is turned
uniform float uLevel,uCrest,uTip,uBulge,uPuddle,uDry,uSheen,uDark,uBare,uLong;
uniform vec2 uRipple,uRing,uTilt,uDent;
uniform vec4 uDrop;    // height, radius, top of the neck, its radius
uniform vec3 uStream;  // radius, lower end, upper end
uniform vec4 uRun[3];  // angle, lower end, width, seed
uniform vec3 uAccent,uRoom,uInk,uInkWet;
uniform sampler2D uLabel,uNumber,uRaw;
uniform vec4 uLabelAt,uNumberAt; // half the arc, low, high, level of detail
uniform vec2 uJitter;
uniform int uMode;     // 0 one look, 1 one more where the first picture is restless, 2 one of many
out vec4 o;
const float GLASS=1.5,LIQUID=1.34;

float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float boxy(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
// From 1 down to 0 between a and b.
float fall(float a,float b,float x){return 1.-smoothstep(a,b,x);}
float rod(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x));}

// ---- shapes ----
float sdGlass(vec3 p){
 float r=length(p.xz),H=uGlass.z*.5;
 // Between the floor and the rim there are only the two sides of the wall.
 if(p.y>.43&&p.y<uGlass.z-.2)return r<uGlass.w?min(uGlass.w-r,p.y-.25):max(r-1.,uGlass.w-r);
 float body=boxy(vec2(r,p.y-H),vec2(1.,H),p.y<H?.13:.06);
 // The floor inside is a shallow bowl, as in a heavy tumbler.
 float hole=boxy(vec2(r,p.y-uGlass.x-3.-.05*r*r),vec2(uGlass.w,3.),.17);
 return -smin(-body,hole,.05);
}
float surface(vec2 q){
 float r=length(q),e=uGlass.w;
 float h=uLevel+.004*exp(-(e-r)/.03)+dot(uTilt,q);
 h+=uRipple.x*cos(13.*r-uRipple.y)*exp(-1.5*r);
 if(uRing.x!=0.){float g=(r-uRing.y)/.12,a=atan(q.x,q.y);h+=uRing.x*(1.+.45*sin(a*3.+1.1)+.3*sin(a*5.))*exp(-g*g);}
 float w=r/e;w*=w;h+=uCrest*w*w*(.88+.12*(.878*(q.y*q.y-q.x*q.x)-.959*q.x*q.y)/max(r*r,1e-4));
 float d=r/uDent.y;h+=uDent.x*exp(-d*d);
 return h;
}
float sdThin(vec3 p){
 float r=length(p.xz),d=1e3;
 if(uStream.x>0.){
  float s=uStream.x*(1.+.14*sin(p.y*8.+uRipple.y*.8)+.5*fall(0.,.25,uStream.z-p.y)*step(.01,uTip+.05-uStream.z));
  d=max(r-s,max(uStream.y-p.y,p.y-uStream.z))*.8;
 }
 if(uDrop.y>0.){
  vec3 q=p-vec3(0,uDrop.x,0);q.y/=uLong;float e=(length(q)-uDrop.y)*.9;
  if(uDrop.w>0.){float h=clamp((p.y-uDrop.x)/(uDrop.z-uDrop.x),0.,1.);float w=mix(uDrop.y*.8,uDrop.w,smoothstep(0.,.62,h));
   e=smin(e,length(vec2(r,p.y-clamp(p.y,uDrop.x,uDrop.z)))*.9-w*.9,.035);}
  d=min(d,e);
 }
 return d;
}
float sdLiquid(vec3 p){
 float r=length(p.xz),d=max(p.y-uLevel-.16,r-uGlass.w-.03);
 if(p.y<uLevel-.16)d=max(p.y-uLevel+.09,r-uGlass.w-.03);
 else if(d<.06)d=max((p.y-surface(p.xz))*.78,r-uGlass.w-.03);
 d=max(d,uGlass.x-.1-p.y); // and none of it below the floor
 if(r<.4)d=smin(d,sdThin(p),.06);
 return d;
}
float sdPipe(vec3 p){
 float r=length(p.xz),h=p.y-uTip;
 if(h<-.2||r>.5)return max(r-.18,-h);
 float w=mix(.062,.17,smoothstep(.10,.55,h));
 return max(max((r-w)*.8,.012-h)-.012,-max(r-.040,h-.3));
}
float around(float a){return a>3.14159?a-6.28318:a<-3.14159?a+6.28318:a;}
// What has run over: opaque enough to be a skin on the glass.
float sdSkin(vec3 p){
 float r=length(p.xz),d=1e3;
 if(p.y<uGlass.z-.25&&abs(r-1.)>.24)return abs(r-1.)-.18;
 float a=around(atan(p.x,p.z)+uTurn),torn=0.;
 for(int i=0;i<3;i++){
  vec4 k=uRun[i];k.z*=1.-uDry;if(k.z<.0015)continue;
  if(abs(a-k.x)>.6){d=min(d,abs(a-k.x)*.8-.3);continue;}
  torn=max(torn,fall(.08,.55,abs(a-k.x))*smoothstep(0.,.3,uGlass.z-k.y));
  float y=p.y,along=k.x+.045*sin(y*4.3+k.w)+.02*sin(y*9.7+k.w*2.3);
  float s=fall(0.,.34,uGlass.z-y),foot=fall(0.,.15,y),fat=k.z*(.78+.22*sin(y*6.1+k.w*3.1)+1.2*s*s+2.2*foot*foot*foot);
  float e=length(vec2((a-along)*.95,(r-.995)*(1.25+1.6*s)))-fat;
  e=max(e,k.y-y);vec3 b=vec3((a-k.x-.045*sin(k.y*4.3+k.w)-.02*sin(k.y*9.7+k.w*2.3))*.95,(r-.995)*1.2,(y-k.y)*.8);
  if(k.y>.04)e=smin(e,length(b)-k.z*1.22,.05);
  e=-smin(-e,uGlass.z+.012-y,.06);
  d=smin(d,e*.7,.05);
 }
 if(uBulge>0.){
  // It stands above the rim, held by its own skin, and goes over where it tears.
  float R=mix(.962,1.03,torn),q=min(r/R,1.);q*=q;q*=q;
  float cap=(p.y-uGlass.z-uBulge*sqrt(1.-q*q)+.004)*.62,low=uGlass.z-.03-.06*torn-p.y;
  d=smin(d,-smin(-max(cap,low),R-r,.05),.07);
 }
 return d;
}
vec3 normalOf(vec3 p,int kind){
 if(kind==0&&p.y>.44&&p.y<uGlass.z-.21)return normalize(vec3(p.x,0,p.z));
 vec3 n=vec3(0);
 for(int i=min(0,uMode);i<4;i++){
  vec3 e=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.,q=p+e*.0016;
  n+=e*(kind==0?sdGlass(q):kind==1?sdLiquid(q):kind==2?sdPipe(q):sdSkin(q));
 }
 return normalize(n);
}

// ---- light ----
float fill(){return clamp((uLevel-uGlass.x)/(uGlass.y-uGlass.x),0.,1.2);}
float halo(vec2 q){vec2 g=(q-vec2(0,.75*uGlass.y))/vec2(3.4,max(1.7,uGlass.y));return exp(-dot(g,g));}
vec3 wall(vec2 q){return uRoom*mix(.68+.40*halo(q),.07+1.0*halo(q),uDark);}
/** The studio. \`soft\` blurs it, for light that has gone through a lot of glass. */
vec3 studio(vec3 d,float soft){
 float a=atan(d.x,d.z),k=1./(1.+soft*5.);
 vec3 c=vec3(mix(.60+.45*smoothstep(-.2,1.,d.y),.014+.05*smoothstep(-.2,1.,d.y),uDark));
 float s=.03+soft;
 float left=rod(a,-2.12,-1.78,s)*rod(d.y,-.5,.62,.06+soft)+.30*rod(a,-1.50,-1.44,.015+soft)*rod(d.y,-.4,.5,.06+soft);
 float right=rod(a,1.93,2.05,.02+soft)*rod(d.y,-.5,.75,.05+soft);
 float rims=rod(a,-2.45,-2.2,.05+soft)+rod(a,2.15,2.45,.05+soft);rims*=rod(d.y,-.4,.8,.08+soft);
 c+=k*(mix(vec3(.75),vec3(2.7,2.6,2.5),uDark)*left+mix(.8,3.,uDark)*right);
 c+=mix(1.,2.1,uDark)*smoothstep(.84,.97,d.y);
 if(uDark>.5)c+=k*2.1*rims;else c*=1.-.72*rims;
 return c;
}
/** The glass as a polished table sees it: simple, and enough for a blurred picture. */
vec4 mirrored(vec3 p,vec3 d){
 float A=dot(d.xz,d.xz),B=dot(p.xz,d.xz),C=dot(p.xz,p.xz)-1.,D=B*B-A*C;
 float near=sqrt(max(dot(p.xz,p.xz)-B*B/A,0.));
 float in_=fall(.86,1.02,near);if(in_<=0.||B>0.)return vec4(0);
 float y=p.y+d.y*(-B-sqrt(max(D,0.)))/A;
 float wet=smoothstep(uGlass.x-.05,uGlass.x+.05,y)*(1.-smoothstep(uLevel-.03,uLevel+.05,y));
 vec3 c=mix(vec3(mix(.45,.05,uDark)),uAccent*(.35+.45*(1.-near)),wet);
 return vec4(c,in_*(1.-smoothstep(uGlass.z-.05,uGlass.z+.1,y)));
}
vec3 gloss(vec3 p,vec3 d){
 vec3 c=d.z<-.02?wall((p+d*((-5.-p.z)/d.z)).xy)*1.25+studio(d,.1)*.25:studio(d,.03);
 vec4 m=mirrored(p,d);return mix(c,m.rgb,m.a);
}
/** How far a point on the table is inside the puddle. It grows where the liquid comes down. */
float outline(vec2 q){
 float s=length(q)-1.-.10*uPuddle;
 for(int i=0;i<3;i++){
  vec4 k=uRun[i];if(k.z<=0.)continue;float a=k.x-uTurn;vec2 c=q-vec2(sin(a),cos(a)*1.15)*(1.+.12*uPuddle);
  s=smin(s,length(c*vec2(.82,1.))-uPuddle*(.12+7.*k.z),.5);
 }
 return uPuddle*(.05*sin(q.x*3.1+1.)+.035*sin(q.x*5.3-q.y*4.+.4))-s;
}
float thick(float f){float x=1.-clamp(f/.13,0.,1.);return f<=0.?-1.:.05*sqrt(1.-x*x*x);}
/** The liquid on the table, thick and round at its edge. */
vec4 pool(vec3 ro,vec3 rd,out float t){
 t=1e3;if(uPuddle<=0.||rd.y>=0.)return vec4(0);
 const float H=.05;float a=(H-ro.y)/rd.y,b=-ro.y/rd.y,f=0.;vec3 p=ro+rd*b;
 if(outline(p.xz)<-.4||p.z<-3.)return vec4(0);
 float was=a,now=a;bool hit=false;
 for(int i=0;i<9&&!hit;i++){was=now;now=mix(a,b,(float(i)+.5)/8.6);p=ro+rd*now;hit=p.y<thick(outline(p.xz));}
 if(!hit)return vec4(0);
 for(int i=0;i<6;i++){float m=(was+now)*.5;p=ro+rd*m;if(p.y<thick(outline(p.xz)))now=m;else was=m;}
 t=now;p=ro+rd*t;f=outline(p.xz);
 vec2 e=vec2(.008,0);float h=thick(f);
 vec2 g=-vec2(thick(outline(p.xz-e.xy))-h,thick(outline(p.xz-e.yx))-h)/.008;if(h<0.||dot(g,g)>40.)g=-normalize(p.xz)*6.;
 float r=length(p.xz),lip=1.-clamp((r-1.)/.07,0.,1.); // it climbs the glass a little
 vec3 n=normalize(vec3(-g.x+p.x*lip*.9,1.,-g.y+p.z*lip*.9));
 float F=.03+.97*pow(1.-clamp(-dot(n,rd),0.,1.),5.);
 float lit=.20+.34*clamp(dot(n,normalize(vec3(-.55,.6,.6))),0.,1.)+.30*(1.-n.y);
 vec2 w=p.xz-vec2(-1.1,1.1);lit*=.62+.75*exp(-dot(w,w)*.55);
 vec3 c=uAccent*lit*(.35+.65*smoothstep(0.,.45,r-.95))*mix(1.5,1.,uDark);
 c+=.9*pow(clamp(dot(reflect(rd,n),normalize(vec3(-.55,.6,.58))),0.,1.),40.);
 return vec4(c+F*gloss(p,reflect(rd,n)),1);
}
/** The wall as light finds it that came through glass. */
vec3 card(vec2 q,float wet){
 // A card cut to the line lets no light through above it, so the gap below it shines. Once the line is under, its edge is soft.
 float hot=rod(q.x,-1.7,1.7,.9)*(1.-smoothstep(uGlass.y-.05,uGlass.y+.01+.75*smoothstep(.02,.2,uLevel-uGlass.y),q.y))*mix(.3,1.,smoothstep(0.,uGlass.y,q.y));
 float dry=mix(.09,.62,pow(smoothstep(uGlass.y-.34,uGlass.y-.03,q.y),1.6)*fall(.22,.62,uGlass.y-uLevel));
 vec3 lamp=mix(vec3(1.05),vec3(1.,.96,.9),uDark);
 return mix(mix(vec3(.55)*uRoom/.82,lamp,.45+.55*hot),uRoom*(.06+.55*halo(q))+lamp*hot*mix(dry,2.5,wet),uDark);
}
/** What is behind the glass. \`seen\` is 1 for the eye and 0 for light that came through glass, \`wet\` through the liquid as well. */
vec4 behind(vec3 p,vec3 d,float seen,float wet){
 vec3 lamp=mix(vec3(1.05),vec3(1.,.96,.9),uDark);
 if(d.y<-.0001){
  float t=-p.y/d.y;vec3 q=p+d*t;
  if(t>0.&&q.z>-5.){
   float r=length(q.xz);
   float shade=.82*exp(-max(r-.84-uPuddle*.3,0.)*3.4)+.25*exp(-max(r-.9,0.)*1.1);
   float away=exp(-dot(q.xz-vec2(0,-1.2),q.xz-vec2(0,-1.2))*.06);
   vec2 k=(q.xz-vec2(0,1.55))/vec2(.66,.95);
   float glow=exp(-dot(k,k)*1.5)+.30*exp(-pow(abs(length((q.xz-vec2(0,1.05))/vec2(1.,1.25))-.62)*5.,2.));
   glow*=min(1.,fill()*1.3)*smoothstep(.0,.15,fill())*(1.-uPuddle);
   float fo=fall(-4.6,seen<.5?.2:-1.,q.z);
   if(seen<.5){vec3 c=uRoom*mix(.62,.5,uDark)*(.25+1.1*away)*(1.-shade*.7)*(1.+wet*mix(1.2,2.5,uDark));
    return vec4(mix(c,lamp*mix(.60,mix(.06,.62,wet),uDark),fo),1);}
   vec3 m=vec3(0);float ma=0.;if(seen>.5&&uBare<.5){vec4 x=mirrored(q,vec3(d.x,-d.y,d.z));ma=x.a*mix(.10,.16,uDark)*exp(-max(r-1.,0.)*.8);m=x.rgb;}
   vec3 g=uAccent*glow*mix(.20,.34,uDark);
   if(uBare>.5)return vec4(g*.8,clamp(shade*.75*(1.-fo),0.,1.));
   vec3 c=uRoom*mix(.62,.5,uDark)*(.25+1.1*away)*(1.-shade*min(1.,1.))+g;
   c=mix(c,m,ma);
   return vec4(mix(c,wall(vec2(q.x,0)),fo),1);
  }
 }
 if(d.z<-.02){
  vec2 q=(p+d*((-5.-p.z)/d.z)).xy;
  if(seen>.5)return uBare>.5?vec4(0):vec4(wall(q),1);
  return vec4(card(q,wet)+studio(d,.12)*mix(.18,.3,uDark),1);
 }
 return vec4(studio(d,seen>.5?.02:.1),1);
}
float fresnel(float c,float a,float b){float r=(a-b)/(a+b);r*=r;return r+(1.-r)*pow(1.-clamp(c,0.,1.),5.);}
vec3 tone(vec3 c){float m=max(c.r,max(c.g,c.b)),t=m<.6?m:.6+.4*(1.-exp(-(m-.6)/.4));return mix(c*(t/max(m,1e-4)),vec3(t),clamp((m-1.6)*.16,0.,.7));}
float printed(sampler2D s,vec4 at,vec2 q){vec2 k=vec2(q.x/at.x*.5+.5,(q.y-at.y)/(at.z-at.y));return k.x<=0.||k.x>=1.||k.y<=0.||k.y>=1.?0.:textureLod(s,k,at.w).a;}
/** A soft patch around the title. Where the level is low, the far side of the line would run through its words like a strike. */
float aura(vec2 q){if(q.y<=uGlass.y)return 0.;vec4 at=uLabelAt;at.w+=log2(.05/uView.y);return clamp(printed(uLabel,at,q)*5.,0.,1.)*smoothstep(.02,.06,q.y-uGlass.y)*smoothstep(.2,.3,(uGlass.y-uLevel)/(uGlass.y-uGlass.x));}
float words(vec2 q){return q.y>uGlass.y?printed(uLabel,uLabelAt,q):printed(uNumber,uNumberAt,q);}

vec3 skin(vec3 p,vec3 n,vec3 rd){
 float F=.03+.97*pow(1.-clamp(-dot(n,rd),0.,1.),5.);
 float l=.40+.50*clamp(dot(n,normalize(vec3(-.5,.75,.6))),0.,1.)+.25*clamp(-dot(n,rd),0.,1.)*(1.-clamp(n.y,0.,1.));
 return uAccent*l*mix(1.15,1.,uDark)+F*studio(reflect(rd,n),.04)+.9*pow(clamp(dot(reflect(rd,n),normalize(vec3(-.55,.55,.62))),0.,1.),60.);
}

vec4 trace(vec2 f){
 vec3 ro=vec3(0,uEye),rd=normalize(vec3((f.x-uView.z)*uView.y,uView.x+(f.y-uView.w)*uView.y,0.)-ro);
 float Q=uRun[0].z>0.?1.28:uBulge>0.?1.10:1.006;
 float A=dot(rd.xz,rd.xz),B=dot(ro.xz,rd.xz),D=B*B-A*(dot(ro.xz,ro.xz)-Q);
 float tp;vec4 wet4=pool(ro,rd,tp);
 vec3 p=ro;bool out_=D<0.;
 if(!out_){p=ro+rd*((-B-sqrt(D))/A);out_=p.y<0.||(p.y>uGlass.z+.2&&rd.y>=0.&&length(ro.xz-rd.xz*B/A)>.3);}
 // The puddle in front of the glass hides its foot.
 if(wet4.a>0.&&!out_&&tp<distance(p,ro)+.02)out_=true;
 if(out_){vec4 c=behind(ro,rd,1.,0.);c.rgb=tone(mix(c.rgb,wet4.rgb,wet4.a));c.a=max(c.a,wet4.a);return c;}
 vec3 col=vec3(0),thr=vec3(1);float wet=0.,hidden=0.;int m=0,ev=0,bounced=0;bool through=false;
 vec3 sg=-log(clamp(uAccent,.012,.97))*.62;
 float strong=mix(11.,1.,smoothstep(0.,.42,uLevel-uGlass.x)); // a shallow rest keeps its color
 bool spilt=uBulge>0.||uRun[0].z>0.;
 for(int i=0;i<130;i++){
  float g=1e3,l=1e3,s=1e3,k=1e3,d;
  if(m==1){g=sdGlass(p);d=-g;}
  else if(m==2){g=sdGlass(p);l=sdLiquid(p);d=min(g,-l);}
  else{g=sdGlass(p);l=sdLiquid(p);s=sdPipe(p);if(spilt)k=sdSkin(p);d=min(min(g,l),min(s,k));}
  if(d>.0011){
   d=max(d,.0016);p+=rd*d;
   if(m==2){
    bool thin=p.y>uLevel+.05;float x=thin?8.:strong;wet=max(wet,smoothstep(0.,.25,wet+d));
    col+=thr*(1.-exp(-1.15*d*x))*(thin?2.8:.8+.2*strong)*uAccent*.2*(.5+.5*smoothstep(uGlass.x-.1,uGlass.y,p.y))*mix(1.9,1.,uDark);
    thr*=exp(-(sg*(thin?.45:1.)+.22)*d*x);
   }else if(m==1)thr*=exp(-vec3(.17,.09,.115)*d);
   else if(dot(p.xz,p.xz)>Q+.03&&dot(p.xz,rd.xz)>0.||p.y>uGlass.z+2.||p.y<0.)break;
   continue;
  }
  if(m==0&&s<=d+.0001){vec3 n=normalOf(p,2);vec3 r=reflect(rd,n);col+=thr*(studio(r,.03)*.8+mix(.28,.11,uDark)*(1.15-.9*n.x-.5*abs(n.x-.1))+.02)*(.62+.38*fresnel(-dot(n,rd),1.,2.5));return vec4(tone(col),1);}
  if(m==0&&k<=d+.0001){vec3 n=normalOf(p,3);if(dot(n,rd)>0.)n=-n;col+=thr*skin(p,n,rd);return vec4(tone(col),1);}
  if(ev>=9)break;
  bool hard=m==1||g<(m==2?-l:l);vec3 n=normalOf(p,hard?0:1);if(dot(n,rd)>0.)n=-n;
  int nx;if(m==1)nx=sdLiquid(p-n*.007)<0.?2:0;else nx=hard?1:2-m;
  float a=m==0?1.:m==1?GLASS:LIQUID,b=nx==0?1.:nx==1?GLASS:LIQUID;
  float rad=length(p.xz);
  if(spilt&&m==1&&nx==0&&sdSkin(p-n*.03)<0.){col+=thr*uAccent*.34;return vec4(tone(col),1);}
  // Under its foot the glass stands on the table: one clear reflection, and no more.
  if(m==1&&nx==0&&p.y<.05&&n.y>.6){if(bounced>0){col+=thr*uRoom*.25;return vec4(tone(col),1);}bounced++;thr*=.82;col+=thr*uAccent*mix(.22,.13,uDark)*smoothstep(0.,.5,fill())*exp(-rad*rad*1.2);rd=reflect(rd,n);p+=n*.006;ev++;continue;}
  if(abs(rad-1.)<.012&&(m!=1&&nx==1||m==1&&nx!=1)){
   bool front=m!=1&&ev<2&&p.z>0.;float foot=uView.y*.75;
   float mark=1.-smoothstep(.0072-foot*.5,.0072+foot*.5,abs(p.y-uGlass.y-.0078));
   float al=mark*(front?1.:.5-.5*hidden);vec3 ink=uInk;
   if(front){
    vec2 q=vec2(atan(p.x,p.z)+uTurn,p.y);hidden=aura(q);float x=words(q),y=words(q+vec2(.005,-.005)),z=words(q-vec2(.0035,-.0035));
    vec3 t=refract(rd,n,1./GLASS);vec3 w=p+t*((1.-uGlass.w)/max(.2,-dot(t,n)));
    ink=mix(uInk,uInkWet,fall(-foot,foot,w.y-surface(w.xz*min(1.,uGlass.w/length(w.xz)))));
    ink*=1.-.24*clamp(x-z,0.,1.);
    thr*=1.-.30*clamp(y-x,0.,1.)*(1.-al);al=max(al,x);
   }
   col+=thr*al*ink*(.97+.06*dot(n,normalize(vec3(-.6,.5,.7))));thr*=1.-al;
   if(al>.995)return vec4(tone(col),1);
  }
  vec3 tr=refract(rd,n,a/b);float F=fresnel(-dot(n,rd),a,b);
  if(dot(tr,tr)<.5){
   if(++bounced>(p.y<.55?1:2)){ // lost in the glass, soonest in its thick foot: what is left is a calm glow
    vec3 c=mix(vec3(mix(.55,.05,uDark)),uAccent*.45,smoothstep(.02,.3,fill())*smoothstep(-.5,.5,rd.y));
    col+=thr*c;return vec4(tone(col),1);}
   rd=reflect(rd,n);p+=n*.005;
  }else{
   vec3 r=reflect(rd,n);vec3 e=studio(r,ev==0?0.:.05+.05*float(ev));
   if(ev==0){float q=(atan(r.x,r.z)+r.y*.8-uSheen)/.22;e+=mix(2.2,3.2,uDark)*exp(-q*q)*smoothstep(-.5,.1,r.z);}
   col+=thr*F*(ev==0?1.:.6)*e;thr*=1.-F;rd=tr;p-=n*.005;m=nx;
  }
  ev++;if(max(thr.r,max(thr.g,thr.b))<.006)break;
 }
 if(m==0){
  vec4 c=ev==0?behind(ro,rd,1.,0.):behind(p,rd,0.,wet);
  float tq;vec4 x=pool(p,rd,tq);if(x.a>0.)c=vec4(mix(c.rgb,x.rgb,x.a),max(c.a,x.a));
  return vec4(tone(col+thr*c.rgb),ev==0?c.a:1.);
 }
 return vec4(tone(col+thr*uAccent*.12),1);
}
vec3 code(vec3 c){return mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
vec3 decode(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
float grain(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x)-.5;}
void main(){
 vec2 f=gl_FragCoord.xy;vec4 c=vec4(0);int n=1;
 if(uMode==1){
  ivec2 i=ivec2(f);c=texelFetch(uRaw,i,0);vec4 lo=c,hi=c;ivec2 end=textureSize(uRaw,0)-1;
  for(int k=0;k<4;k++){vec4 x=texelFetch(uRaw,clamp(i+ivec2(k==0?1:k==1?-1:0,k==2?1:k==3?-1:0),ivec2(0),end),0);lo=min(lo,x);hi=max(hi,x);}
  vec4 w=hi-lo;n=max(max(w.r,w.g),max(w.b,w.a))>.075?1:0;
  if(n>0)c=vec4(decode(c.rgb),c.a);
 }
 for(int k=0;k<n;k++)c+=trace(f+(uMode!=1?uJitter:vec2(.25)));
 if(uMode==2){o=c;return;}
 if(uMode==0){o=vec4(code(c.rgb),c.a);return;}
 if(n>0){c/=2.;c.rgb=code(c.rgb);}
 o=vec4(c.rgb+grain(f)*(1.4/255.)*c.a,c.a);
}`;

/** Turns the sum of many pictures into one. */
export const DEVELOP = `#version 300 es
precision highp float;precision highp sampler2D;
uniform sampler2D uRaw;out vec4 o;
float grain(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x)-.5;}
void main(){vec4 c=texelFetch(uRaw,ivec2(gl_FragCoord.xy),0);vec3 k=max(c.rgb,0.);
 k=mix(12.92*k,1.055*pow(k,vec3(1./2.4))-.055,step(.0031308,k));
 // Never quite clear, so that an empty canvas can be told from a finished picture.
 o=vec4(k+grain(gl_FragCoord.xy)*(1.4/255.)*c.a,clamp(c.a,1./255.,1.));}`;
