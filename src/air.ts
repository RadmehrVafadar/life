import * as T from 'three'
import type { Surfaces } from './surfaces.ts'
import { random } from './geo.ts'

// The sprites occupy stereo world positions. A lamp must pass the depth test
// against nearby buildings before its halo can contribute.
export function atmosphere(state: Surfaces) {
  const group = new T.Group()
  const u = state.uniforms
  const lamps = new T.BufferGeometry()
  const bulbs = new T.Points(
    lamps,
    new T.ShaderMaterial({
      uniforms: { amount: u.uLamps },
      vertexShader: `
  varying float visibility;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    float distanceToLamp=length(p.xyz);
    visibility=smoothstep(1.0,4.,distanceToLamp)*(1.-smoothstep(75.,155.,distanceToLamp));
    p.xyz-=normalize(p.xyz)*.23;
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(1650.*projectionMatrix[1][1]/distanceToLamp,6.,180.);
  }`,
      fragmentShader: `
  varying float visibility;
  uniform float amount;
  void main(){
    float r=length(gl_PointCoord-.5)*2.;
    float halo=(exp(-5.*r)*.33+exp(-19.*r)*.76)*(1.-smoothstep(.68,1.,r));
    gl_FragColor=vec4(1.,.56,.22,halo*visibility*amount);
    #include <colorspace_fragment>
  }`,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  )
  bulbs.frustumCulled = false
  bulbs.visible = false
  const dust = new T.BufferGeometry()
  const rng = random(701)
  const cloud = new Float32Array(240 * 3)
  for (let i = 0; i < cloud.length; i++) cloud[i] = rng()
  dust.setAttribute('position', new T.BufferAttribute(cloud, 3))
  const flecks = new T.Points(
    dust,
    new T.ShaderMaterial({
      uniforms: { sun: u.uSun, t: u.uTime, day: u.uDay },
      vertexShader: `
    uniform vec3 sun;uniform float t,day;
    varying float a;
    void main(){
      vec3 drift=vec3(t*.031,t*-.012+sin(t+position.y*31.)*.011,t*.019+cos(t*.91+position.z*17.)*.04);
      vec3 p=(fract(position+drift)-.5)*vec3(15.,7.,15.);
      float d=length(p);
      float backlit=max(0.,dot(normalize(p),sun));
      a=day*pow(backlit,4.)*smoothstep(.6,2.,d)*(1.-smoothstep(4.,7.,d))*.42;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(8./d,1.,3.8);
    }`,
      fragmentShader: `varying float a;
   void main(){gl_FragColor=vec4(1.,.89,.71,a*(1.-smoothstep(.04,.5,length(gl_PointCoord-.5))));}`,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  )
  flecks.frustumCulled = false
  group.add(bulbs, flecks)
  function positions(values: number[]) {
    lamps.dispose()
    lamps.setAttribute('position', new T.Float32BufferAttribute(values, 3))
  }
  function update(x: number, z: number, height: number, low: boolean) {
    flecks.visible = !low && height < 18 && u.uDay.value > 0
    flecks.position.set(x, height, z)
    bulbs.visible = height < 52 && u.uLamps.value > 0.02 && lamps.hasAttribute('position')
  }
  return { group, positions, update }
}
