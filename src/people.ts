import * as T from 'three'
import type { City, Paving } from './geo.ts'
import { irradianceGLSL } from './irradiance.ts'
import { bodyMesh, joints, looks, wardrobe } from './peopleModel.ts'
import { type Person, paths } from './peoplePaths.ts'
import type { Surfaces } from './surfaces.ts'

type LightPools = Pick<Surfaces['uniforms'], 'uLamps' | 'uTorontoCity' | 'uTorontoDetail' | 'uTorontoAux'>
const capacity = 62
const rowSize = 54 // 15 joint transforms of three RGBA texels, then 9 colours.
const palette = 15 * 12
const tau = 2 * Math.PI
const { sin, cos } = Math

// Each rig is a single indexed mesh, even the moving arms and small props.
// Store one rigid transform per joint in a tiny float texture. A new pose
// only uploads 864 bytes per actor, shared between the two eyes.
function material(data: Float32Array, lighting?: LightPools) {
  const bones = new T.DataTexture(data, rowSize, capacity, T.RGBAFormat, T.FloatType)
  const cloth = new T.MeshLambertMaterial({ map: wardrobe(), vertexColors: true })
  const fill = { value: 0 }
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.poses = { value: bones }
    shader.uniforms.fillLight = fill
    if (lighting)
      for (const key of ['uLamps', 'uTorontoCity', 'uTorontoDetail', 'uTorontoAux'] as const)
        shader.uniforms[key] = lighting[key]
    shader.vertexShader =
      `
     uniform highp sampler2D poses;
     attribute vec2 rig;
     // Pose row, portrait tile, eyelid closure, speaking amplitude.
     attribute vec4 actor;
     varying float visibility;
     varying vec3 streetPoint;
     vec4 entry(int offset){return texelFetch(poses,ivec2(offset,int(actor.x)),0);}
   ` +
      shader.vertexShader
        .replace(
          '#include <color_vertex>',
          `
       #include <color_vertex>
       int joint=int(rig.x)*3;
       vec4 a=entry(joint), b=entry(joint+1), c=entry(joint+2);
       mat3 turn=mat3(a.xyz,b.xyz,c.xyz);
       vec4 dye=entry(45+int(rig.y));
       vColor.rgb*=dye.rgb;
       visibility=dye.a;
       #ifdef USE_MAP
       if(joint==3 && uv.y<.5){
         vMapUv+=.25*vec2(mod(actor.y,4.),-floor(actor.y*.25));
       }
       #endif
     `,
        )
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turn * normal;')
        .replace(
          '#include <begin_vertex>',
          `
        vec3 point=position;
        if(joint==3 && uv.y<.5){
          float front=smoothstep(.057,.10,point.z);
          float jaw=smoothstep(.060,.102,point.y)*(1.-smoothstep(.117,.134,point.y));
          // Two rings just above and below the eyes meet for a blink.
          float lid=point.y-.1815;
          point.y-=front*(actor.w*.006*jaw+actor.z*lid*(1.-smoothstep(.0055,.013,abs(lid))));
          point.x*=1.+.14*jaw*front*fract(actor.y*.62);
        }
        vec3 transformed=turn*point+vec3(a.w,b.w,c.w);
        // Drape the bottom of each coat over the corresponding moving thigh.
        if(joint==0 && position.y<.085 && position.z>-.17) {
          float weight=clamp((.085-position.y)/.22,0.,1.);
          float swing=entry(position.x>0.?28:19).z;
          transformed.z+=(position.y-.08)*swing+weight*(position.z*.15+.022);
        }
        streetPoint=(instanceMatrix*vec4(transformed,1.)).xyz;
     `,
        )
    shader.fragmentShader =
      `
     uniform float fillLight;
     varying float visibility;
     varying vec3 streetPoint;
     ${lighting ? `${irradianceGLSL}uniform float uLamps;` : ''}
   ` +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `
     #include <clipping_planes_fragment>
     if(visibility<.999){
       vec3 cell=floor(streetPoint*176.);
       if(fract(52.982*fract(dot(cell,vec3(.06711,.005837,.0431))))>visibility)discard;
     }
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
     outgoingLight+=diffuseColor.rgb*fillLight;
     ${lighting ? 'if(uLamps>0.)outgoingLight+=diffuseColor.rgb*torontoNight(streetPoint)*(.39*uLamps);' : ''}
     #include <opaque_fragment>
   `,
        )
  }
  return { cloth, bones, fill }
}

function contact(cast: boolean) {
  const w = 96,
    h = 48
  const pixels = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w,
        v = (y + 0.5) / h - 0.5
      function blur(s: number, t: number, width: number, depth: number) {
        return Math.max(0, 1 - ((u - s) / width) ** 2 - ((v - t) / depth) ** 2) ** 1.36
      }
      const weight = cast
        ? Math.max(
            blur(0.31, -0.067, 0.31, 0.149),
            blur(0.27, 0.084, 0.264, 0.14),
            blur(0.632, 0, 0.297, 0.319),
            blur(0.877, 0.01, 0.127, 0.181),
          )
        : blur(0.5, 0, 0.5, 0.5)
      pixels.set([9, 10, 13, Math.round((cast ? 153 : 223) * weight)], (x + w * y) * 4)
    }
  const map = new T.DataTexture(pixels, w, h)
  map.needsUpdate = true
  map.minFilter = map.magFilter = T.LinearFilter
  const mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI * 0.5),
    mat,
    capacity * (cast ? 1 : 2),
  )
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.name = cast ? 'Sun shadows' : 'Footfall shadows'
  return mesh
}

function figures(group: T.Group, lighting?: LightPools) {
  const poses = new Float32Array(capacity * rowSize * 4)
  const { cloth, bones, fill } = material(poses, lighting)
  const models = Array.from({ length: looks.length * 2 }, (_, i) => {
    const variant = i % looks.length,
      close = i >= looks.length
    const geometry = bodyMesh(variant, close)
    geometry.setAttribute(
      'actor',
      new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage),
    )
    const mesh = new T.InstancedMesh(geometry, cloth, capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.name = (close ? 'Near ' : 'Street ') + looks[variant]
    mesh.count = 0
    group.add(mesh)
    return mesh
  })
  const contactPatch = contact(false),
    cast = contact(true)
  group.add(contactPatch, cast)
  const m = new T.Matrix4()
  let row = 0
  // Columns of Ry(heading) Rx(pitch) Rz(roll) and local joint origin.
  function joint(id: number, x: number, y: number, z: number, pitch = 0, heading = 0, roll = 0) {
    const a = cos(pitch),
      b = sin(pitch),
      c = cos(heading),
      d = sin(heading),
      e = cos(roll),
      f = sin(roll)
    const i = row + id * 12
    poses[i] = c * e + d * b * f
    poses[i + 1] = a * f
    poses[i + 2] = -d * e + c * b * f
    poses[i + 3] = x
    poses[i + 4] = d * b * e - c * f
    poses[i + 5] = a * e
    poses[i + 6] = d * f + c * b * e
    poses[i + 7] = y
    poses[i + 8] = d * a
    poses[i + 9] = -b
    poses[i + 10] = c * a
    poses[i + 11] = z
  }
  function at(parent: number, axis: number, x: number, y: number, z: number) {
    const i = row + parent * 12
    return poses[i + axis] * x + poses[i + 4 + axis] * y + poses[i + 8 + axis] * z + poses[i + 3 + axis * 4]
  }
  function attach(
    id: number,
    parent: number,
    x: number,
    y: number,
    z: number,
    pitch: number,
    heading = 0,
    roll = 0,
  ) {
    joint(id, at(parent, 0, x, y, z), at(parent, 1, x, y, z), at(parent, 2, x, y, z), pitch, heading, roll)
  }
  let active = 0,
    sharp = 0
  let dx = 0,
    dz = 0,
    reach = 0
  function pose(p: Person, t: number, low: boolean) {
    // The detailed and distant versions share the same joint coordinates.
    const close = p.dist < 24 * 24 && sharp < (low ? 4 : 9)
    if (close) sharp++
    const mesh = models[p.variant + (close ? looks.length : 0)]
    const { scale, angle, build, motion, phase } = p
    const ca = cos(angle),
      sa = sin(angle),
      cross = build * scale
    m.set(
      ca * cross,
      0,
      sa * scale,
      p.x,
      0,
      scale,
      0,
      p.ground,
      -sa * cross,
      0,
      ca * scale,
      p.z,
      0,
      0,
      0,
      1,
    )
    mesh.setMatrixAt(mesh.count, m)
    const poseIndex = active++
    row = poseIndex * rowSize * 4
    // A row may have belonged to a different clothing style last frame.
    if (p.variant < 2) poses.fill(0, row + joints.carry * 12, row + palette)
    poses.set(p.colors, row + palette)
    for (let i = 0; i < 9; i++) poses[row + palette + i * 4 + 3] = p.opacity

    const cycle = p.travel / (p.step * 2) + phase / tau
    const sway = sin(cycle * tau),
      shift = sin(t * 0.92 + phase)
    const hip = 0.966 + motion * (-0.036 - 0.028 * cos(2 * cycle * tau)) + 0.004 * shift * (1 - motion)
    const balance = -0.023 * sway * motion + 0.031 * shift * (1 - motion)
    const lean = 0.028 + 0.046 * motion + 0.013 * sin(1.67 * t + phase)
    const twist = 0.12 * sway * motion + 0.065 * shift
    const speaking = p.activity === 'talk'
    const gesture = speaking
      ? T.MathUtils.smoothstep(sin(t * 1.42 + phase) + 0.42 * cos(t * 3.55 + phase), -0.15, 0.84)
      : 0
    const portrait = Math.floor((phase * 8) / tau)
    const blink = close
      ? T.MathUtils.smoothstep(cos(t * (1.41 + 0.33 * cos(phase)) + phase), 0.989, 0.9998) * 0.86
      : 0
    const jaw = speaking ? gesture * (0.5 + 0.5 * sin(t * 17.3 + phase)) : 0
    mesh.geometry.getAttribute('actor').setXYZW(mesh.count++, poseIndex, portrait, blink, jaw)
    const phone = p.variant === 3
    const cup = p.variant === 4
    const drinking = cup ? T.MathUtils.smoothstep(cos(0.61 * t + phase), 0.88, 0.99) : 0
    const glance = (speaking ? 0.29 : 0.143) * sin(t * 0.82 + phase) + 0.087 * sin(t * 1.85 + phase)
    const look = phone ? 0.285 + 0.121 * sin(t * 1.2 + phase) : p.activity === 'look' ? -0.23 : 0.03
    joint(joints.body, balance, hip, 0, lean, twist, 0.024 * shift)
    attach(
      joints.head,
      joints.body,
      0,
      0.49,
      0.017,
      look + 0.055 * gesture * sin(t * 6) + 0.023 * motion * cos(2 * cycle * tau),
      glance,
      0.035 * shift,
    )
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1
      const phaseLeg = T.MathUtils.euclideanModulo(cycle + 0.5 * j, 1)
      const swing = Math.max(0, (phaseLeg - 0.53) / 0.47)
      const lift = sin(swing * Math.PI)
      const foot =
        phaseLeg <= 0.53 ? 0.53 - 2 * phaseLeg : -0.53 * cos(swing * Math.PI) - 0.074 * sin(swing * tau)
      const x = side * (0.093 - 0.021 * motion),
        z = motion * foot * p.step + (1 - motion) * (0.071 * side * cos(phase))
      const y = 0.078 + 0.128 * lift * motion
      const pelvis = x + balance
      const bend = Math.acos(Math.min(1, Math.hypot(hip - y, z) / 0.898))
      const axis = -Math.atan2(z, hip - y)
      const leg = 6 + 3 * j
      joint(leg, pelvis, hip, 0, axis - bend)
      attach(leg + 1, leg, 0, -0.449, 0, axis + bend)
      const footTurn = side * (0.064 + 0.091 * (1 - motion))
      joint(leg + 2, x, y, z, motion * 0.48 * lift * cos(swing * Math.PI), footTurn)
      const u = x * build,
        v = z + 0.042
      m.makeRotationY(angle + footTurn)
      const grounded = 1 - lift * motion * 0.64
      m.scale(shadowSize.set(0.46, 1, 0.66).multiplyScalar(grounded * p.opacity * scale))
      m.setPosition(p.x + scale * (ca * u + sa * v), p.ground + 0.021, p.z + scale * (ca * v - sa * u))
      contactPatch.setMatrixAt(contactPatch.count++, m)

      const prop = j === 1 && (p.variant === 2 || p.variant === 5)
      const held = j === 1 && (phone || cup)
      const wave = gesture * (j ? 0.34 : 1)
      const arm = 2 + j * 2
      const spread = side * (0.069 + 0.033 * shift + 0.097 * wave)
      const armSwing = 0.304 * p.swing * motion * cos(phaseLeg * tau)
      const liftArm = held
        ? -0.24 - 0.43 * drinking
        : prop
          ? 0.045 + armSwing * 0.29
          : armSwing + 0.042 - 0.31 * wave
      const elbow = held
        ? phone
          ? -1.99
          : -1.55 - 0.77 * drinking
        : liftArm - (prop ? 0.116 : 0.233 + 0.091 * shift + 0.9 * wave)
      const inward = held ? -0.49 : 0.14 * side
      const wrist = 12 + j
      attach(arm, joints.body, side * 0.193, 0.432, 0.015, liftArm, twist, spread)
      attach(arm + 1, arm, 0, -0.294, 0, elbow, inward, held ? -0.12 : spread * 0.32)
      attach(wrist, arm + 1, 0, -0.241, 0, held ? elbow : elbow * 0.72, inward)
      if (prop) attach(joints.carry, wrist, 0.018, -0.083, 0.005, 0.046 + armSwing * 0.21)
      if (held)
        attach(
          joints.carry,
          wrist,
          phone ? -0.015 : -0.047,
          -0.081,
          0.021,
          phone ? 0.32 : -0.58 * drinking,
          inward,
        )
    }
    if (reach > 0) {
      const length = reach * scale
      const span = (length + 0.56) * p.opacity
      m.set(
        dx * span,
        0,
        -dz * 0.892,
        p.x + dx * length * 0.5,
        0,
        1,
        0,
        p.ground + 0.022,
        dz * span,
        0,
        dx * 0.892,
        p.z + dz * length * 0.5,
        0,
        0,
        0,
        1,
      )
      cast.setMatrixAt(cast.count++, m)
    }
  }
  const shadowSize = new T.Vector3()
  return (actors: Person[], t: number, sun: T.Vector3 | undefined, low: boolean) => {
    contactPatch.count = cast.count = active = sharp = 0
    for (const model of models) model.count = 0
    fill.value = 0.023 + 0.128 * T.MathUtils.smoothstep(sun?.y ?? 0.33, -0.12, 0.24)
    reach = 0
    if (sun && sun.y > 0) {
      const length = Math.hypot(sun.x, sun.z)
      if (length > 0.001) {
        dx = -sun.x / length
        dz = -sun.z / length
        reach = Math.min(4.7, (1.66 * length) / sun.y)
        cast.material.opacity = T.MathUtils.smoothstep(sun.y, 0, 0.163)
      }
    }
    for (const p of actors) pose(p, t, low)
    bones.needsUpdate = true
    for (const mesh of models) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.geometry.getAttribute('actor').needsUpdate = true
    }
    contactPatch.visible = contactPatch.count > 0
    cast.visible = cast.count > 0
    cast.instanceMatrix.needsUpdate = contactPatch.instanceMatrix.needsUpdate = true
    return poses
  }
}

export function createPeople(
  city: City,
  paving: Paving,
  sun?: T.Vector3,
  lighting?: LightPools,
  obstacles: number[][] = [],
) {
  const group = new T.Group()
  group.name = 'Sidewalk pedestrians'
  const nearby = paths(city, paving, obstacles)
  const animate = figures(group, lighting)
  function update(t: number, x: number, z: number, height: number, low: boolean) {
    group.visible = height < (low ? 31 : 58)
    if (!group.visible) return
    const actors = nearby(t, x, z, sun?.y ?? 0.33, low ? 50 : capacity)
    const poses = animate(actors, t, sun, low)
    return { actors, poses }
  }
  return { group, update }
}
