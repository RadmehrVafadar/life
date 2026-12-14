import * as T from 'three'
import { response, type Surfaces } from './surfaces.ts'

const vertex = `
varying vec2 uvScreen;
void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}
`

// The full-screen passes are strictly for flat displays. The XR compositor owns
// the stereo framebuffers. Reprojecting a desktop image on to them breaks depth.
const effects = /* glsl */ `
uniform sampler2D sceneDepth;
uniform highp sampler2DShadow cachedSun;
uniform mat4 inverseCamera,lightView;
uniform vec3 eye,sun;
uniform vec2 nearFar,pixel;
varying vec2 uvScreen;
float depthAt(vec2 p) {
 float z=texture(sceneDepth,p).x;
 return nearFar.x*nearFar.y/(nearFar.y-z*(nearFar.y-nearFar.x));
}
void main(){
 vec2 uv=uvScreen;
 float depth=texture(sceneDepth,uv).x;
 vec4 hom=inverseCamera*vec4(vec3(uv,depth)*2.-1.,1.);
 vec3 delta=hom.xyz/hom.w-eye;
 vec3 ray=normalize(delta);
 float reach=min(236.,length(delta));
 float phase=max(dot(ray,sun),0.);
 float d=depthAt(uv);
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
 // Short ray march through the same cached sunlight field as the street shader.
 float lit=0.;
 if(phase>.39){
   for(int i=0;i<12;i++){
    float t=(float(i)+noise)/12.;
    vec3 p=(lightView*vec4(eye+ray*reach*t,1.)).xyz;
    if(all(greaterThan(p,vec3(0.)))&&all(lessThan(p,vec3(1.))))lit+=texture(cachedSun,p);
    else lit+=.42;
   }
 }
 float mist=lit/12.*(1.-exp(-reach*.014))*(.034*smoothstep(.4,.89,phase)+.23*pow(phase,24.)+.32*pow(phase,230.));
 // Paired depth differences remove the contribution of a locally planar slope.
 float occlusion=0.;
 if(d<89.){
   float radius=clamp(95./d,2.,23.);
   for(int i=0;i<5;i++){
    float theta=(float(i)+noise*.64)*2.4;
    vec2 o=vec2(cos(theta),sin(theta))*pixel*radius*(.4+.18*float(i));
    float a=d-depthAt(uv+o),b=d-depthAt(uv-o);
    float shade=smoothstep(.012,.18,max(a,b))*smoothstep(.016,.25,a+b);
    occlusion+=shade*(1.-smoothstep(.4,1.7,max(a,b)));
   }
 }
 gl_FragColor=vec4(mist,1.-occlusion*.09,0.,1.);
}`

const composite = /* glsl */ `
uniform sampler2D frame,light;
uniform float exposure,sunlight;
uniform vec2 pixel;
varying vec2 uvScreen;
${response}
void main(){
 vec2 p=uvScreen;
 vec3 c=texture(frame,p).rgb;
 vec3 sharp=vec3(0.),bloom=vec3(0.);
 for(int i=0;i<4;i++){
   vec2 o=vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.)*pixel;
   sharp+=texture(frame,p+o).rgb;
   bloom+=max(vec3(0.),texture(frame,p+o*5.).rgb-1.3);
 }
 vec2 fog=texture(light,p).rg;
 vec3 color=(c+clamp((c-sharp*.25)*.18,vec3(-.035),vec3(.15)))*fog.y;
 color+=vec3(1.18,.68,.295)*fog.x*sunlight+min(bloom*.014,vec3(.47));
 vec2 center=p-.5;
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
 color*=1.-.31*dot(center,center);
 // A warm shoulder and cool toe keep the brick and evening sky distinct.
 float l=dot(c,vec3(.2126,.7152,.0722));
 color*=mix(vec3(.96,1.,1.055),vec3(1.065,1.003,.935),smoothstep(.045,.55,l));
 color=film(color*exposure);
 gl_FragColor=vec4(clamp(color,0.,1.),1.);
 #include <colorspace_fragment>
 // Dither in display values. A constant linear offset blows up in shadows
 // when the display transform follows it.
 gl_FragColor.rgb=clamp(gl_FragColor.rgb+grain*.006,0.,1.);
}`

export function createFilm(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  state: Surfaces,
) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 2,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const scattering = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const reflection = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType })
  const plane = new T.PlaneGeometry(2, 2)
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const reflected = new T.PerspectiveCamera()
  const inverseCamera = new T.Matrix4()
  const pixel = new T.Vector2()
  const occMaterial = new T.ShaderMaterial({
    uniforms: {
      cachedSun: { value: null as T.Texture | null },
      sceneDepth: { value: target.depthTexture },
      nearFar: { value: new T.Vector2(camera.near, camera.far) },
      inverseCamera: { value: inverseCamera },
      lightView: { value: state.sun.shadow.matrix },
      sun: state.uniforms.uSun,
      eye: { value: camera.position },
      pixel: { value: pixel },
    },
    vertexShader: vertex,
    fragmentShader: effects,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
  const gradeMaterial = new T.ShaderMaterial({
    uniforms: {
      frame: { value: target.texture },
      light: { value: scattering.texture },
      pixel: { value: pixel },
      exposure: { value: 1.15 },
      sunlight: state.uniforms.uDay,
    },
    vertexShader: vertex,
    fragmentShader: composite,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
  const occlusion = new T.Mesh(plane, occMaterial),
    grade = new T.Mesh(plane, gradeMaterial)
  let frames = 0
  const u = state.uniforms
  function paintMirror() {
    reflected.copy(camera, false)
    const pool = Math.hypot(camera.position.x + 815, camera.position.z + 379) < 68
    reflected.position.y = -camera.position.y + (pool ? 0.31 : -0.24)
    reflected.rotation.set(-camera.rotation.x, camera.rotation.y, 0, 'YXZ')
    reflected.updateMatrixWorld()
    u.uMirrorView.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse)
    u.uMirror.value = null
    u.uReflect.value = -1
    renderer.setRenderTarget(reflection)
    renderer.render(scene, reflected)
    u.uMirror.value = reflection.texture
    u.uReflect.value = 1
  }
  let active = false
  function draw(simple: boolean) {
    if (simple || renderer.xr.isPresenting || !hdr) {
      if (active) {
        active = false
        target.dispose()
        scattering.dispose()
        reflection.dispose()
        frames = 0
      }
      u.uReflect.value = 0
      u.uMirror.value = null
      renderer.render(scene, camera)
      return
    }
    active = true
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    if (target.width !== w || target.height !== h) {
      target.setSize(w, h)
      scattering.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
      reflection.setSize(Math.ceil(w / 3), Math.ceil(h / 3))
      pixel.set(1 / w, 1 / h)
      frames = 0
    }
    if (camera.position.y > 50) u.uReflect.value = 0
    else if (frames++ % 3 === 0 || u.uReflect.value === 0) paintMirror()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    occMaterial.uniforms.cachedSun.value = state.sun.shadow.map?.depthTexture
    inverseCamera.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    renderer.setRenderTarget(scattering)
    renderer.render(occlusion, flat)
    gradeMaterial.uniforms.exposure.value = renderer.toneMappingExposure
    renderer.setRenderTarget(null)
    renderer.render(grade, flat)
  }
  return draw
}
