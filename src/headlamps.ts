import * as T from 'three'
import type { TrafficPose } from './traffic.ts'

// Two shallow decals per nearby car. Marking paint and the road remain
// visible through the light, while the kerb and walls pass the depth test
// in front of the decals. No per-car lights or extra render targets.
const maxCars = 8
export function roadLights(lamps: { value: number }, street: { value: T.Texture }) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(maxCars * 8 * 3), 3).setUsage(T.DynamicDrawUsage)
  const light = new T.BufferAttribute(new Float32Array(maxCars * 8 * 4), 4).setUsage(T.DynamicDrawUsage)
  const indices = []
  for (let i = 0; i < maxCars * 8; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  geometry.setIndex(indices)
  geometry.setAttribute('position', position)
  geometry.setAttribute('beam', light)
  const material = new T.ShaderMaterial({
    uniforms: { lamps, street },
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    vertexShader: `
      attribute vec4 beam;
      varying vec4 lamp;
      varying vec3 ground;
      void main(){
        lamp=beam;
        ground=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D street;
      uniform float lamps;
      varying vec4 lamp;
      varying vec3 ground;
      void main(){
        vec2 uv=vec2(ground.x,-ground.z)/5.4;
        vec3 asphalt=textureGrad(street,vec2(.004,.504)+fract(uv)*.492,dFdx(uv)*.492,dFdy(uv)*.492).rgb;
        bool front=lamp.z>0.;
        float r=lamp.x, crossTrack=abs(lamp.y);
        // The sources start at the two lamp centres just inside the wings.
        // The headlights open into a single lobe further ahead.
        float offset=crossTrack-.69;
        float aperture=front?.38+.19*r:.23+.26*r;
        float spot=exp(-1.67*offset*offset/(aperture*aperture));
        float fade=front?smoothstep(.04,2.65,r)*(1.-smoothstep(8.,16.,r))/(1.+.032*r*r):
                          smoothstep(.015,.56,r)*(1.-smoothstep(.7,3.75,r));
        float intensity=fade*(.16+.84*spot)*(1.-smoothstep(.68,1.,crossTrack/(front?3.65:1.96)));
        // Soft streaks appear under the lamps when facing the vehicle.
        float glint=exp(-offset*offset*23.)*max(0.,lamp.w);
        float grain=.43+.57*clamp(asphalt.g*8.,0.,1.8);
        float exposure=lamps*abs(lamp.z)*grain*(intensity+.33*fade*glint);
        vec3 color=front?vec3(.73,.83,.955):vec3(.99,.052,.012);
        gl_FragColor=vec4(color,exposure);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Headlights and reflected brake light'
  mesh.frustumCulled = false
  mesh.visible = false
  function update(vehicles: TrafficPose[], x: number, z: number, height: number) {
    let n = 0
    if (lamps.value > 0.01 && height < 46)
      for (const car of vehicles) {
        const dx = x - car.x,
          dz = z - car.z,
          distance = Math.hypot(dx, dz)
        if (distance >= 69 || n === maxCars * 8) break
        const c = Math.cos(car.angle),
          s = Math.sin(car.angle)
        const facing = (c * dx + s * dz) / Math.max(0.1, distance)
        const reach = 1 - T.MathUtils.smoothstep(distance, 42, 69)
        const half = 2.27 * (1 + car.scale) * 0.5
        for (const end of [1, -1]) {
          const front = end > 0
          const gain = reach * (front ? 0.218 : car.braking ? -0.26 : -0.067)
          for (let j = 0; j < 4; j++) {
            const r = j === 1 || j === 2 ? (front ? 16 : 3.75) : 0
            const v = (j < 2 ? 1 : -1) * (front ? 3.65 : 1.96)
            const across = v * end,
              along = end * (half + r)
            position.setXYZ(n, car.x + c * along - s * across, -0.081, car.z + s * along + c * across)
            light.setXYZW(n++, r, v, gain, facing * end)
          }
        }
      }
    geometry.setDrawRange(0, n * 1.5)
    mesh.visible = n > 0
    if (n > 0) position.needsUpdate = light.needsUpdate = true
  }
  return { mesh, update }
}
