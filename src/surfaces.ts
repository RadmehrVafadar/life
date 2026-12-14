import * as T from 'three'
import { irradianceGLSL, loadIrradiance } from './irradiance.ts'
import { daylight, defaultHour } from './day.ts'
import { decodeContact } from './contact.ts'
import { lakeNormals } from './water.ts'
import { crossingGLSL } from './crossing.ts'

export const sunVector = new T.Vector3(-0.808, 0.29, 0.588).normalize()

// Shared scene-linear display transform for direct (XR) and HDR offscreen rendering.
export const response = /* glsl */ `
vec3 film(vec3 x) {
  x = max(x - 0.002, vec3(0.0));
  vec3 fit = x*(2.18*x+0.20)/(x*(2.12*x+0.90)+0.18);
  float luma=dot(fit,vec3(.2126,.7152,.0722));
  return clamp(mix(vec3(luma),fit,1.07),0.,1.);
}
`
const vertex = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 tile;
varying vec3 vTile, vNormalW, vPos, vInk;
void main(){
  vTile=tile; vInk=color;
  vec4 worldPosition=modelMatrix*vec4(position,1.);
  vPos=worldPosition.xyz;
  vec3 transformedNormal=normalize(normalMatrix*normal);
  vNormalW=normalize(mat3(modelMatrix)*normal);
  vec4 mvPosition=viewMatrix*worldPosition;
  gl_Position=projectionMatrix*mvPosition;
  #include <shadowmap_vertex>
}
`
const shared = /* glsl */ `
uniform sampler2D uSky;
uniform vec3 uSun,uBeam,uBounce,uHaze;
uniform float uDay,uDusk,uLamps,uHigh;
vec3 sky(vec3 d){
  float heading=atan(d.z,d.x);
  float elevation=asin(clamp(d.y,-1.,1.));
  vec2 uv=vec2(fract(heading/6.2831853+.21),0.5+elevation/3.14159265);
  vec3 cloud=textureLod(uSky,uv,0.0).rgb;
  float focus=max(dot(d,uSun),0.);
  float horizon=exp(-abs(d.y)*4.8);
  vec3 warm=mix(vec3(1.,.42,.15),vec3(1.,.93,.83),smoothstep(-.06,.46,uSun.y));
  vec3 blue=mix(vec3(.98,1.12,1.36),vec3(.88,1.16,1.58),uHigh);
  vec3 air=cloud*blue*uDay;
  air+=vec3(.006,.012,.036)*(1.-uDay)*(.5+cloud.r*1.45);
  air+=vec3(.036,.034,.041)*(1.-uDay)*horizon;
  air+=vec3(.93,.192,.064)*uDusk*(.09+1.45*pow(focus,6.))*(.12+horizon)*(.32+cloud.r);
  air+=warm*(.26*pow(focus,12.)+2.5*pow(focus,370.)+32.*smoothstep(.99991,.99997,focus))*smoothstep(-.058,.05,uSun.y);
  return air;
}
`
const localGlass = /* glsl */ `
uniform samplerCube uStreetView;
uniform vec3 uProbeOrigin;
uniform float uLocal;
vec3 localGlass(vec3 p,vec3 direction,float level){
 // Box projection places the reflection on the opposite side of the street.
 vec3 r=direction+clamp((p-uProbeOrigin)*vec3(.016,.012,.016),vec3(-.52),vec3(.52));
 return textureLod(uStreetView,r,level).rgb;
}
`

const fragment = /* glsl */ `
#include <common>
#include <shadowmap_pars_fragment>
uniform bool receiveShadow;
#include <shadowmask_pars_fragment>
${irradianceGLSL}
${shared}
${localGlass}
uniform sampler2D uStreet,uFacade,uShops,uMirror,uCondos,uWindows;
uniform sampler2D uRetail,uWind;
uniform mat4 uMirrorView;
uniform float uTime,uCheap,uReflect;
varying vec3 vPos,vNormalW,vInk,vTile;
${crossingGLSL}

float hash(vec2 p) {
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise2d(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 atlas(sampler2D sheet, vec2 uv, float index){
 vec2 origin=vec2(mod(index,2.),1.-floor(index*.5))*.5;
 // Gradients come from continuous coordinates to avoid gray borders across repeats.
 return textureGrad(sheet, origin + .004 + fract(uv)*.492,dFdx(uv)*.492,dFdy(uv)*.492).rgb;
}
vec3 specularGGX(vec3 n, vec3 l, vec3 v, float r, float f0){
 vec3 h=normalize(l+v);
 float nv=max(.01,dot(n,v)),nl=max(.01,dot(n,l)),nh=max(dot(n,h),0.);
 float a=r*r, a2=a*a, denom=nh*nh*(a2-1.)+1.;
 float D=a2/max(denom*denom,.000001);
 float k=(r+1.)*(r+1.)*.125;
 float G=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
 float F=f0+(1.-f0)*pow(1.-max(0.,dot(h,v)),5.);
 return vec3(min(12.,D*F*G));
}
float sunlight(float nl,float dist){
 if(nl<=0.||uSun.y<=0.)return 0.;
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
   if(uCheap>.5){
    if(dist>144.)return 1.;
    vec3 p=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
    p.z+=directionalLightShadows[0].shadowBias;
    if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
    return texture(directionalShadowMap[0],p);
   }
 #endif
 return getShadowMask();
}
void main(){
 if(uReflect<-.5&&vPos.y<.18)discard;
 vec3 n=normalize(vNormalW);
 if(!gl_FrontFacing)n=-n;
 vec3 eye=cameraPosition-vPos;
 float dist=length(eye);
 vec3 V=eye/dist;
 vec2 uv=vTile.xy;
 vec3 albedo=vInk;
 vec3 emit=vec3(0.);
 float kind=floor(vTile.z+.5);
 bool distant=uCheap>.5&&dist>86.;
 float gloss=.018, rough=.81, wet=0.;
 float ao=1.;
 if(kind>=1.&&kind<=4. || kind==21.||kind==45.){
   float id=kind==21.||kind==45.?1.:kind-1.;
   vec3 base=atlas(uStreet,uv,id);
   float stain=distant?.5:noise2d(vPos.xz*.36);
   float grit=distant?.5:noise2d(vPos.xz*3.7);
   albedo*=base*(.71+.29*stain+.18*grit);
   if(kind==1.){
     // A thin film of binder takes the edge off isolated bright stones.
     // This soft compression keeps nearby aggregate visible at low sun.
     albedo=albedo/(1.+max(vec3(0.),albedo-.067)*3.3);
     if(!distant){
       vec2 coarse=mat2(.8,.6,-.6,.8)*uv*1.46;
       albedo=mix(albedo,atlas(uStreet,coarse,0.)*vInk*(.77+.31*stain),.23);
       // A second, wider footprint integrates the bright chips in the binder.
       // Preserve the metre-scale repairs separately from the stone grain.
       vec3 binder=vec3(.079,.077,.075)*(.72+.36*stain+.21*grit);
       albedo=mix(albedo,binder*vInk,.37);
     }
     // Oil-dark aggregate with shallow wet spots. Break up their boundaries
     // with the measured texture and fine noise instead of a hard mask.
     float pool=distant?0.:noise2d(vec2(vPos.x*.41,vPos.z*.58))*.56+stain*.37+grit*.17;
     float scuff=distant?.5:noise2d(vPos.xz*12.);
     pool+=(scuff-.5)*.082+clamp(.08-base.r,-.12,.1)*.34;
     wet=smoothstep(.59,.88,pool)*(1.-smoothstep(30.,94.,dist))*vInk.g;
     rough=mix(.71,.24,wet);
     albedo*=1.-wet*.43;
     gloss=.011+wet*wet*mix(.026,.10,max(0.,uReflect));
   }
   if(kind==3.&&!distant){
     // Vertical runoff sits in wall space, independent of each bay's tiled UVs.
     vec2 wall=vec2(dot(vPos.xz,vec2(n.z,-n.x)),vPos.y);
     float damp=noise2d(wall*vec2(.78,.101))*.64+noise2d(wall*vec2(4.8,.24))*.36;
     float runoff=smoothstep(.48,.89,damp);
     float splash=(1.-smoothstep(.12,1.34,wall.y+.37*grit));
     float wash=noise2d(wall*.187);
     albedo*=vec3(.9,.89,.88)+wash*.25-vec3(.32,.29,.24)*runoff-.33*splash;
     rough-=.13*runoff;
   }
   if((kind==2.||kind==21.)&&!distant){
     vec2 p=mat2(.956,.294,-.294,.956)*vPos.xz;
     p/=kind==21.?vec2(.36,.18):vec2(1.55,1.8);
     if(kind==21.)p.x+=.5*mod(floor(p.y),2.);
     vec2 seam=abs(fract(p+.5)-.5);
     vec2 line=1.-smoothstep(vec2(0.),fwidth(p)+.005,seam);
     float join=max(line.x,line.y)*(1.-smoothstep(10.,60.,dist));
     albedo*= (1.-.45*join)*(.90+.18*hash(floor(p)));
     rough=.7;gloss=.019;
   }
   if(dist<55.&&n.y>.9){
     // Solve for a world-space height gradient. Raw screen derivatives
     // would rotate with the viewer and grow on the far side of each eye.
     vec2 dx=dFdx(vPos.xz),dy=dFdy(vPos.xz);
     float area=dx.x*dy.y-dx.y*dy.x;
     vec2 slope=vec2(dy.y,-dy.x)*dFdx(base.r)+vec2(-dx.y,dx.x)*dFdy(base.r);
     float footprint=max(length(dx),length(dy));
     slope*=sign(area)*mix(kind==1.?.0022:.0045,.001,wet)/max(abs(area),.0000005);
     slope*= (1.-smoothstep(.018,.108,footprint))/max(1.,length(slope)*9.);
     n=normalize(n-vec3(slope.x,.0,slope.y));
   }
 }else if((kind>=5.&&kind<=8.)||(kind>=23.&&kind<=26.)){
   vec3 tex=kind>22.?atlas(uCondos,uv,kind-23.):atlas(uFacade,uv,kind-5.);
   vec2 cell=uv*3.;
   vec2 p=abs(fract(cell)-.5);
   float frame=kind<=6.?.34:.431;
   float pane=(1.-smoothstep(frame,frame+.025,p.x))*(1.-smoothstep(.30,.37,p.y));
   vec2 wall=vec2(dot(vPos.xz,vec2(.239,.714)),vPos.y);
   float room=hash(floor(cell)+floor(wall.y*.154)*.174+floor(dot(vPos.xz,n.xz)*.5));
   float metal=step(6.9,kind);
   albedo*=tex*mix(1.,.68+room*.66,pane)*(1.13+.13*metal);
   emit+=tex*vec3(1.,.75,.45)*pane*step(.60,room)*smoothstep(.06,.3,tex.r-tex.b)*1.5;
   float occupied=smoothstep(.53,.6,room)*mix(.28,1.,hash(floor(cell*vec2(.27,1.))));
   float shade=mix(.21,1.,step(fract(cell.y),.36+room*.58));
   float split=mix(.26,1.,smoothstep(.0,.017+fwidth(cell.x),abs(fract(cell.x*3.)-.5)));
   emit+=uLamps*occupied*pane*shade*split*(vec3(.04)+tex*.57)*mix(vec3(1.,.56,.28),vec3(.70,.84,1.),step(.84,room));
   gloss=mix(.009+.022*metal,.053+.104*metal,pane);
   rough=mix(.75-.32*metal,.18,pane);
   ao*=.63+.37*smoothstep(0.,3.,vPos.y);
 }else if(kind==48.||kind==49.){
   // Clear transoms and recessed stone bays on street-facing ground floors.
   // Parallax is limited to the glazed area inside the metal frames.
   bool masonry=kind==49.;
   float course=masonry?3.:2.;
   float id=hash(vec2(floor(dot(vPos.xz,n.xz)*1.7),floor(uv.x)));
   vec2 q=fract(uv);
   float margin=masonry?.195:.031, sill=masonry?.238:.083;
   vec2 pane=min(q,1.-q);
   vec2 edge=vec2(pane.x-margin,min(q.y-sill,.884-q.y));
   vec2 width=max(fwidth(uv),.002);
   vec2 glass=smoothstep(-width*.5,width*.5,edge);
   float bar=min(abs(q.y-.667),abs(q.x-.5));
   float frame=smoothstep(.008,.012+max(width.x,width.y),bar);
   float opening=glass.x*glass.y;
   float mid=opening*frame;
   vec2 at=vec2(uv.x/course,q.y)*vec2(.92,1.5);
   vec3 cladding=atlas(uStreet,at,masonry?3.:1.);
   vec3 interior=vec3(.038,.048,.052)*(.55+.6*id);
   if(!distant){
     vec2 off=vec2(dot(V,vec3(n.z,0.,-n.x)),V.y)*.22;
     vec2 view=vec2(.17+.51*q.x+id*.11,.07+q.y*.78)-off;
     interior=atlas(uRetail,view,floor(id*3.99))*.21;
   }
   float recess=smoothstep(-.041,.002,min(edge.x,edge.y));
   albedo*=mix(mix(cladding*(masonry?.95:.66),vec3(.048),recess),interior,mid);
   emit+=interior*mid*(.175+uLamps*step(.53,id)*1.09);
   ao*=.38+.62*smoothstep(.025,.24,q.y);
   gloss=mix(.016,.225,mid);
   rough=mix(.77,.17,mid);
 }else if((kind>=9.&&kind<=12.)||(kind>=27.&&kind<=30.)){
   vec2 at=vec2(.003+fract(uv.x)*.994,(12.-kind)*.25+.002+clamp(uv.y,0.,1.)*.194);
   vec3 tex=textureGrad(uShops,at,dFdx(uv)*vec2(1.,.25),dFdy(uv)*vec2(1.,.25)).rgb;
   if(kind>26.){
     at.y=(30.-kind)*.25+.004+clamp(uv.y,0.,1.)*.242;
     tex=textureGrad(uWindows,at,dFdx(uv)*vec2(1.,.25),dFdy(uv)*vec2(1.,.25)).rgb;
   }
   float roomLight=.58+.55*hash(vec2(floor(dot(vPos.xz,n.xz)),kind));
   albedo*=tex*.78;
   emit+=tex*roomLight*(.13+.48*smoothstep(.04,.36,tex.r-tex.b)+uLamps*vec3(.48,.33,.23));
   rough=.3;gloss=.06;
   ao*=.63+.37*smoothstep(0.,.52,vPos.y);
 }else if(kind==13.){
   vec3 granules=atlas(uStreet,vPos.xz*.197,0.);
   float worn=noise2d(vPos.xz*17.)*.56+noise2d(vPos.xz*2.32)*.44;
   albedo=mix(granules,albedo*(.5+.32*worn),smoothstep(.19,.42,worn));
 }else if(kind==14.||kind==20.||kind==18.||kind==22.){
   rough=kind==14.?.4:.18;
   gloss=kind==18.?.19:kind==22.?.27:.085;
 }else if(kind==15.||kind==19.){
   emit=albedo*(kind==19.?3.4:.20+5.*uLamps);
 }else if((kind>=31.&&kind<=40.)||(kind>=50.&&kind<=52.)){
   float t=mod(uTime+step(36.,kind)*22.+5.,44.);
   float lamp=kind>=50.?kind-50.:mod(kind-31.,5.);
   if(lamp>=3.){
     emit=crossingLED(uv,t,lamp==4.)*3.55;
     albedo=vec3(.007);
     gloss=.014;rough=.57;
   }else{
     float on=lamp==0.?step(21.,t):lamp==1.?step(18.,t)*(1.-step(21.,t)):1.-step(18.,t);
     emit=albedo*on*3.3;
     if(kind>=50.)emit*=cycleLED(uv)*1.6;
     albedo*=.016;
   }
 }else if(kind>=41.&&kind<=44.){
   vec2 offset=vec2(dot(V,vec3(n.z,0.,-n.x)),V.y)*.16;
   vec3 interior=atlas(uRetail,uv*.67+.165-offset,kind-41.);
   albedo*=interior*.48;
   emit=interior*(.23+.58*uLamps);
   gloss=.106;rough=.19;
 }else if(kind==46.||kind==47.){
   emit=albedo*uLamps*(kind==46.?2.6:1.35);
   if(kind==46.)albedo=vec3(uv.x);
   rough=.34;gloss=.052;
 }else if(kind==16.){
   albedo*=.53+.55*noise2d(vPos.xz*.7)+.37*noise2d(vPos.xz*18.);
 }else if(kind==17.){
   wet=1.;rough=.12;gloss=.42;
   if(vPos.z>680.){
     vec2 p=vPos.xz;
     // Cross swells travel at different speeds. Rotate slopes back into
     // world space before combining them with near-field capillary ripples.
     mat2 wind=mat2(.8,.6,-.6,.8);
     vec2 slope=texture(uWind,p*.048+vec2(.012,.004)*uTime).rg-vec2(128./255.);
     slope+=(texture(uWind,wind*p*.115+vec2(-.008,.021)*uTime).rg-vec2(128./255.))*wind*.72;
     if(!distant)slope+=(texture(uWind,p.yx*.31-vec2(.031,.024)*uTime).gr-vec2(128./255.))*.35;
     slope*=mix(.27,.09,smoothstep(30.,210.,dist));
     n=normalize(n+vec3(slope.x,0.,slope.y));
     rough=.16+.16*smoothstep(16.,140.,dist);
   }else{
     vec2 ripple=vec2(noise2d(vPos.xz*vec2(.6,4.)+uTime*.31),noise2d(vPos.zx*vec2(.2,1.6)+uTime*.19));
     n=normalize(n+vec3(ripple.x-.5,0.,ripple.y-.5)*.032);
   }
 }
 float nl=max(dot(n,uSun),0.);
 float shadow=sunlight(nl,dist);
 vec3 gi=distant?vec3(.235,.255,.29)*(.86+.39*n.y):torontoIrradiance(vPos,n);
 vec3 direct=uBeam*nl*shadow;
 vec3 bounce=(gi+.024)*uBounce;
 if(uLamps>0.&&vPos.y<9.)bounce+=torontoNight(vPos)*uLamps*mix(.32,1.,max(n.y,0.));
 vec3 L=albedo*(bounce*ao+direct)+emit;
 if(gloss>.02||wet>.0){
   vec3 R=reflect(-V,n);
   float fresnel=pow(1.-max(0.,dot(n,V)),4.);
   vec3 reflection=(distant?uHaze:min(sky(R),vec3(1.9)))*mix(vec3(.12,.135,.145),vec3(.83),smoothstep(-.04,.45,R.y));
   if(wet>.01&&uReflect>.5&&dist<78.){
     vec4 q=uMirrorView*vec4(vPos,1.);
     vec2 at=q.xy/q.w*.5+.5+n.xz*.065;
     vec2 border=smoothstep(vec2(.0),vec2(.055),min(at,1.-at));
     vec3 mirrored=texture(uMirror,at).rgb;
     reflection=mix(reflection,min(mirrored,vec3(kind==1.?1.35:4.)),border.x*border.y*wet*(1.-smoothstep(52.,78.,dist)));
   }
   if(uLocal>.001&&dist<124.&&wet<.01&&rough<.47){
    reflection=mix(reflection,localGlass(vPos,R,rough*3.8),uLocal*(1.-smoothstep(72.,124.,dist)));
   }
   float intensity=clamp(gloss*(.87+fresnel*3.5),0.,.93);
   if(kind==17.&&vPos.z>680.)intensity=.095+.81*fresnel;
   L=mix(L,reflection,intensity);
   if(!distant)L+=direct*min(specularGGX(n,uSun,V,rough,min(gloss,.07)),vec3(kind==1.?.05+.18*wet*wet:3.5));
 }
 float f=1.-exp(-dist*.00047);
 if(kind==16.&&vPos.z>1610.)f*=.42;
 float sunGlow=pow(max(dot(-V,uSun),0.),9.);
 vec3 haze=mix(uHaze,vec3(.98,.766,.62),sunGlow*uDay*(1.-.7*uHigh));
 L=mix(L,haze,f);
 gl_FragColor=vec4(L,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`
export async function buildSurfaces(scene: T.Scene, renderer: T.WebGLRenderer) {
  const loader = new T.TextureLoader()
  const [bake, contact, sky, street, facade, shops, foliage, condos, windows, retail] = await Promise.all([
    loadIrradiance(),
    fetch('/lighting/contact.bin').then(decodeContact),
    ...(['sky', 'street', 'facades', 'shops', 'foliage', 'condos', 'windows', 'retail'] as const).map((s) =>
      loader.loadAsync(`/textures/${s}.webp`),
    ),
  ] as const)
  for (const texture of [sky, street, facade, shops, foliage, condos, windows, retail]) {
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = texture === sky ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy())
  }
  sky.wrapS = T.RepeatWrapping
  sky.generateMipmaps = false
  sky.minFilter = T.LinearFilter
  // The backdrop is always sampled at level 0. Allocate separate, small
  // 256-pixel cube faces for the rough specular prefilter on mobile GPUs.
  const lightSource = document.createElement('canvas')
  lightSource.width = 1024
  lightSource.height = 512
  const ctx = lightSource.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Could not prepare the environment map')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(sky.image, 0, 0, lightSource.width, lightSource.height)
  const environment = new T.CanvasTexture(lightSource)
  environment.colorSpace = T.SRGBColorSpace
  environment.wrapS = T.RepeatWrapping
  environment.mapping = T.EquirectangularReflectionMapping
  scene.environment = environment
  scene.environmentIntensity = 0.31
  scene.environmentRotation.y = 2.04
  scene.fog = new T.FogExp2(0xffe6d5, 0.00081)
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `${response}vec3 CustomToneMapping( vec3 color ) { return film(color*toneMappingExposure); }`,
  )
  renderer.toneMapping = T.CustomToneMapping
  renderer.toneMappingExposure = 1.17
  const u = {
    ...T.UniformsUtils.clone(T.UniformsLib.lights),
    ...bake.uniforms,
    uSky: { value: sky },
    uStreet: { value: street },
    uFacade: { value: facade },
    uShops: { value: shops },
    uCondos: { value: condos },
    uWindows: { value: windows },
    uSun: { value: sunVector.clone() },
    uMirror: { value: null as T.Texture | null },
    uMirrorView: { value: new T.Matrix4() },
    uLocal: { value: 0 },
    uProbeOrigin: { value: new T.Vector3() },
    uStreetView: { value: null as T.CubeTexture | null },
    uRetail: { value: retail },
    uBeam: { value: new T.Vector3() },
    uBounce: { value: new T.Vector3() },
    uHaze: { value: new T.Vector3() },
    uDay: { value: 1 },
    uLamps: { value: 0 },
    uDusk: { value: 0 },
    uHigh: { value: 0 },
    uTime: { value: 0 },
    uCheap: { value: 0 },
    uReflect: { value: 0 },
    uWind: { value: lakeNormals() },
  }
  const material = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    lights: true,
    uniforms: u,
    vertexColors: true,
    side: T.DoubleSide,
    shadowSide: T.FrontSide,
  })
  const dome = new T.Mesh(
    new T.SphereGeometry(4200, 28, 16),
    new T.ShaderMaterial({
      uniforms: u,
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww;}',
      fragmentShader: `${shared}
      varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        vec3 air=sky(d);
        if(uLamps>.0&&d.y>.0){
          float moon=max(dot(d,-uSun),0.);
          vec2 skyCell=vec2(atan(d.z,d.x),asin(d.y))*333.;
          float stars=fract(12847.42*sin(dot(floor(skyCell),vec2(41.39,71.5))));
          float sparkle=smoothstep(.997,1.,stars)*(1.-smoothstep(.0,.45,length(fract(skyCell)-.5)));
          air+=uLamps*vec3(.61,.74,1.)*(pow(moon,320.)*.044+smoothstep(.99992,.99995,moon)*2.2+sparkle*.28*smoothstep(.15,.72,d.y));
        }
        gl_FragColor=vec4(mix(uHaze,air,smoothstep(-.16,.07,d.y)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  dome.userData.sky = true
  dome.frustumCulled = false
  dome.renderOrder = 50
  scene.add(dome)
  const sun = new T.DirectionalLight(new T.Color(3.4, 2.35, 1.45), Math.PI)
  const size =
    renderer.capabilities.maxTextureSize >= 4096 && !/Quest|Mobile|Android/.test(navigator.userAgent)
      ? 4096
      : 2048
  sun.castShadow = true
  sun.shadow.mapSize.set(size, size)
  sun.shadow.bias = -0.00004
  sun.shadow.normalBias = 0.053
  sun.shadow.radius = 1.5
  Object.assign(sun.shadow.camera, { left: -124, right: 124, bottom: -109, top: 109, near: 2, far: 1130 })
  scene.add(sun, sun.target)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  const last = new T.Vector2(Infinity, Infinity)
  function relight(x: number, z: number, changed = false) {
    if (!changed && Math.hypot(last.x - x, last.y - z) < 33) return
    sun.target.position.set(x, 14, z)
    sun.position.copy(sun.target.position).addScaledVector(u.uSun.value, 926)
    renderer.shadowMap.needsUpdate = true
    last.set(x, z)
  }
  let hour = -1
  const fill = new T.HemisphereLight(0xdceaff, 0xc4a283, 0.35)
  scene.add(fill)
  function setHour(value: number, x: number, z: number) {
    if (value === hour) return
    hour = value
    const { x: sx, y: sy, z: sz, sky, lamps, power, high, gold, dusk } = daylight(hour)
    u.uDay.value = sky
    u.uLamps.value = lamps
    u.uDusk.value = dusk
    u.uHigh.value = high
    u.uSun.value.set(sx, sy, sz)
    u.uBakeSun.value = Math.min(1, power) * T.MathUtils.smoothstep(u.uSun.value.dot(sunVector), 0.32, 0.999)
    u.uBeam.value
      .set(3.4, 0.97 + 1.38 * gold + 0.86 * high, 0.36 + 1.09 * gold + 1.62 * high)
      .multiplyScalar(power)
    u.uBounce.value.set(
      0.075 + 0.955 * sky + 0.08 * high + 0.21 * dusk,
      0.105 + 0.815 * sky + 0.24 * high + 0.06 * dusk,
      0.19 + 0.62 * sky + 0.49 * high + 0.12 * dusk,
    )
    u.uHaze.value.set(0.034 + 0.546 * sky + 0.26 * dusk, 0.043 + 0.657 * sky, 0.085 + 0.745 * sky)
    const beam = u.uBeam.value
    sun.color.setRGB(beam.x, beam.y, beam.z)
    fill.intensity = 0.043 + 0.307 * sky
    scene.environmentIntensity = 0.039 + 0.271 * sky + 0.14 * high
    scene.environmentRotation.y = 2.04 + Math.atan2(sx, sz) - Math.atan2(sunVector.x, sunVector.z)
    if (scene.fog) scene.fog.color.setRGB(...u.uHaze.value.toArray())
    renderer.toneMappingExposure = 1.17 - 0.2 * high + 0.22 * lamps
    // A static world only needs a new depth map when the light or viewer moves.
    if (power > 0 || !sun.shadow.map) relight(x, z, true)
  }
  setHour(defaultHour, 0, 0)
  function shadeModel(root: T.Object3D) {
    root.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return
      const m = obj.material
      if (!(m instanceof T.MeshStandardMaterial)) return
      const previous = m.onBeforeCompile
      const reflect = m.roughness < 0.32 && !m.userData.retailInterior
      const traced = contact(obj.geometry)
      const programKey = `${m.customProgramCacheKey()}:toronto-${reflect}-${traced}`
      m.customProgramCacheKey = () => programKey
      m.onBeforeCompile = (shader, webgl) => {
        previous.call(m, shader, webgl)
        Object.assign(shader.uniforms, bake.uniforms, { uBounce: u.uBounce, uLamps: u.uLamps })
        shader.vertexShader = `varying vec3 giPos;\n${shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\n giPos=worldPosition.xyz;',
        )}`
        shader.fragmentShader = `${irradianceGLSL}\nuniform vec3 uBounce; uniform float uLamps; varying vec3 giPos;\n${shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          'irradiance+=PI*torontoIrradiance(giPos,transformNormalByInverseViewMatrix(normal,viewMatrix))*uBounce;\nif(uLamps>0.&&giPos.y<9.)irradiance+=PI*torontoNight(giPos)*uLamps*.36;\n#include <lights_fragment_end>',
        )}`
        if (traced) {
          shader.vertexShader = `attribute vec2 contactLight; varying vec2 localLight;\n${shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nlocalLight=contactLight;',
          )}`
          shader.fragmentShader = `varying vec2 localLight;\n${shader.fragmentShader.replace(
            '#include <lights_fragment_end>',
            `
              irradiance+=PI*vec3(1.,.66,.37)*localLight.y*localLight.y*uLamps*1.36;
              #include <lights_fragment_end>
              reflectedLight.indirectDiffuse*=localLight.x;
              reflectedLight.indirectSpecular*=mix(.22,1.,localLight.x);
            `,
          )}`
        }
        if (reflect) {
          Object.assign(shader.uniforms, {
            uLocal: u.uLocal,
            uProbeOrigin: u.uProbeOrigin,
            uStreetView: u.uStreetView,
          })
          shader.fragmentShader =
            localGlass +
            shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
           vec3 wn=transformNormalByInverseViewMatrix(normal,viewMatrix);
           vec3 viewRay=normalize(giPos-cameraPosition);
           if(uLocal>.001){
             vec3 reflected=localGlass(giPos,reflect(viewRay,wn),.75);
             float weight=.24+.52*pow(1.-abs(dot(viewRay,wn)),5.);
             outgoingLight=mix(outgoingLight,reflected,weight*uLocal);
           }
           #include <opaque_fragment>
          `,
            )
        }
      }
    })
  }
  return { material, uniforms: u, relight, shadeModel, foliage, sun, setHour }
}
export type Surfaces = Awaited<ReturnType<typeof buildSurfaces>>
