import * as T from 'three'
import { type City, type Paving, distanceToSegment, extent, inside, random } from './geo.ts'

const limit = 24
const jackets = [
  0x354352, 0x143045, 0x50453f, 0x79544a, 0x8a744e, 0x283832, 0xa89075, 0x723536, 0x34353c, 0x1d2127,
  0x442c34, 0x272935, 0xd4c7b0, 0x445260, 0x3d5043, 0x805e42, 0x464347, 0x96978b, 0x2d444c, 0xb96539,
]
const trousers = [0x444852, 0x1e2833, 0x272935, 0x282a2e, 0x896f57, 0x25364e, 0x46596c, 0x212125, 0x3c3738]
const complexions = [0xe4af8c, 0x815139, 0xc28562, 0xdb9877, 0xd9a684, 0xa4694a, 0x693926, 0xf1b895]
const hair = [
  0x281b15, 0x48352a, 0x211a1c, 0x151519, 0x774c31, 0x321f19, 0x494245, 0x9c724a, 0xada18c, 0x180f0f,
]
const shoes = [0x17171a, 0x26292d, 0x523931, 0x2c3136, 0xb2aba0, 0xcdc8b9]
const bags = [0x393535, 0x263441, 0x23272e, 0x604535, 0x815337, 0x323334]

function appearance(rng: () => number) {
  const pick = (palette: number[]) => palette[Math.floor(rng() * palette.length)]
  const scale = 0.902 + rng() * 0.177
  return {
    scale,
    build: 0.87 + rng() * 0.27,
    step: 0.631 + rng() * 0.124,
    coat: pick(jackets),
    pants: pick(trousers),
    skin: pick(complexions),
    hair: pick(hair),
    shoes: pick(shoes),
    bag: pick(bags),
    style: rng(),
    carry: rng(),
    phase: rng() * Math.PI * 2,
    x: 0,
    z: 0,
    angle: 0,
    dist: 0,
    travel: 0,
  }
}
type Person = ReturnType<typeof appearance>
type Track = {
  x: number
  z: number
  dx: number
  dz: number
  span: number
  speed: number
  walkers: Person[]
}

// Offset the outside edge of each surveyed footway. A rectangular block's
// central void, tree trunks, poles and building setbacks all break the route.
function sidewalks(city: City, paving: Paving) {
  type Block = { left: number; top: number; right: number; bottom: number; ring?: number[] }
  const grid = new Map<number, Block[]>()
  const key = (x: number, z: number) => Math.floor(x / 16) + 4096 * Math.floor(z / 16)
  function insert(block: Block) {
    for (let x = block.left; x < block.right + 16; x += 16)
      for (let z = block.top; z < block.bottom + 16; z += 16) {
        const id = key(x, z)
        const list = grid.get(id)
        if (list) list.push(block)
        else grid.set(id, [block])
      }
  }
  for (const [, ring] of city.buildings) {
    const { left, right, top, bottom } = extent(ring)
    insert({ left: left - 0.3, right: right + 0.3, top: top - 0.3, bottom: bottom + 0.3, ring })
  }
  for (const points of [city.trees, paving.poles])
    for (const [x, z] of points)
      insert({ left: x - 0.55, right: x + 0.55, top: z - 0.55, bottom: z + 0.55 })
  function blocked(x: number, z: number) {
    const list = grid.get(key(x, z))
    if (list)
      for (const b of list) {
        if (x < b.left || x > b.right || z < b.top || z > b.bottom) continue
        if (!b.ring || inside(b.ring, x, z, 0.28)) return true
      }
    return false
  }
  type Edge = { a: number; b: number; c: number; d: number; poly: number[][] }
  const edges: Edge[] = []
  for (const poly of paving.sidewalks) {
    const r = poly[0]
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const a = r[j],
        b = r[j + 1],
        c = r[i],
        d = r[i + 1]
      if (Math.hypot(c - a, d - b) > 10) edges.push({ a, b, c, d, poly })
    }
  }
  const cache = new Map<Edge, Track[]>()
  function paths(edge: Edge) {
    const {
      a,
      b,
      c,
      d,
      poly: [outer, ...holes],
    } = edge
    const len = Math.hypot(c - a, d - b),
      dx = (c - a) / len,
      dz = (d - b) / len
    const rng = random(a * 863 + b * 113 + c * 43 - d * 11)
    const tracks: Track[] = []
    let start = -1
    const clear = (at: number, offset: number) => {
      const x = a + at * dx + offset * dz,
        z = b + at * dz - offset * dx
      return !blocked(x, z) && inside(outer, x, z) && !holes.some((r) => inside(r, x, z))
    }
    for (let t = 0.8; t <= len + 1.2; t += 1.15) {
      // Margin either side allows shoulders and lateral weight shifts to
      // clear the clipped corners of tree wells on Bremner Boulevard.
      if (t < len - 0.65 && clear(t, 0.84) && clear(t, 1.94) && clear(t, 1.39)) {
        if (start < 0) start = t
        continue
      }
      if (start < 0) continue
      const span = t - start - 2.6
      if (span >= 7) {
        const count = Math.max(1, Math.round(span / (11 + rng() * 6)))
        const walkers = Array.from({ length: count }, () => appearance(rng))
        tracks.push({
          x: a + dx * (start + 0.72) + dz * 1.39,
          z: b + dz * (start + 0.72) - dx * 1.39,
          dx,
          dz,
          span,
          speed: 1.08 + rng() * 0.48,
          walkers,
        })
      }
      start = -1
    }
    cache.set(edge, tracks)
    return tracks
  }
  return (x: number, z: number) => {
    const result: Track[] = []
    for (const edge of edges) {
      const { a, b, c, d } = edge
      if (distanceToSegment(x, z, a, b, c, d) > 153) continue
      result.push(...(cache.get(edge) ?? paths(edge)))
    }
    return result
  }
}

// Two opposing streams are separated by 80 cm. Rounding the ends of
// the route lets the body turn continuously while the feet keep stepping.
function follow(track: Track, t: number, x: number, z: number, out: Person[]) {
  const { dx, dz, span, speed, walkers } = track
  const radius = 0.4,
    half = span + Math.PI * radius
  const axis = Math.atan2(dx, dz)
  for (const [i, p] of walkers.entries()) {
    const journey = speed * t + (half * 2 * (i + 0.25 + p.phase * 0.071)) / walkers.length
    const along = journey % (2 * half)
    const local = along % half,
      back = along >= half
    const arc = Math.max(0, local - span) / radius
    const end = Math.min(span, local) + radius * Math.sin(arc)
    const a = back ? span - end : end,
      b = (back ? 1 : -1) * Math.cos(arc) * radius
    p.x = track.x + dx * a + dz * b
    p.z = track.z + dz * a - dx * b
    p.dist = (p.x - x) ** 2 + (p.z - z) ** 2
    p.travel = journey / p.scale
    p.angle = axis + arc + (back ? Math.PI : 0)
    if (p.dist > 9.7 ** 2 && p.dist < 107 ** 2) out.push(p)
  }
}

// Anatomical profiles in metres. Each section gives height, lateral and
// front/back radii, forward offset, shading and optional front/back slope.
type Slice = [number, number, number, number?, number?, number?]
type Detail = [number, number, number, number]
function loft(n: number, slices: Slice[], details: Detail[][] = []) {
  const points: number[] = [],
    colors: number[] = [],
    triangles: number[] = []
  for (const [row, [y, rx, rz, z = 0, tint = 1, slope = 0]] of slices.entries()) {
    for (let j = 0; j < n; j++) {
      const a = (j * 2 * Math.PI) / n
      const f = Math.cos(a)
      points.push(rx * Math.sin(a), y + f * slope, z + rz * f)
      colors.push(tint, tint, tint)
      if (row) {
        const i = (row - 1) * n + j,
          k = (row - 1) * n + ((j + 1) % n)
        triangles.push(i, k, k + n, i, k + n, i + n)
      }
    }
  }
  const top = (slices.length - 1) * n
  for (let i = 1; i < n - 1; i++) triangles.push(0, i + 1, i, top, top + i, top + i + 1)
  for (const face of details) {
    const start = points.length / 3
    for (const [x, y, z, tint] of face) {
      points.push(x, y, z)
      colors.push(tint, tint, tint)
    }
    for (let i = 2; i < face.length; i++) triangles.push(start, start + i - 1, start + i)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  return geometry
}

function contact() {
  const n = 32
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = (((i % n) + 0.5) / n) * 2 - 1,
      z = ((Math.floor(i / n) + 0.5) / n) * 2 - 1
    const soft = Math.max(0, 1 - x * x - z * z)
    data.set([28, 24, 25, Math.round(148 * soft * soft)], i * 4)
  }
  const map = new T.DataTexture(data, n, n)
  map.needsUpdate = true
  map.magFilter = T.LinearFilter
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
}

function figures(group: T.Group, sun?: T.Vector3) {
  const cloth = new T.MeshLambertMaterial({ vertexColors: true })
  const fill = { value: 0 }
  // A short stippled transition keeps a passer-by from abruptly popping
  // away on entering the personal space around the tracked headset.
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.walkFill = fill
    shader.vertexShader =
      'attribute float walkOpacity;\nvarying float walkFade;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n walkFade=walkOpacity;',
      )
    shader.fragmentShader =
      'uniform float walkFill;\nvarying float walkFade;\n' +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\n if(walkFade<1.0 && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))>walkFade)discard;',
        )
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight+=diffuseColor.rgb*walkFill;\n#include <opaque_fragment>',
        )
  }
  const parts: T.InstancedMesh[] = []
  function part(label: string, geometry: T.BufferGeometry, perPerson = 1, material: T.Material = cloth) {
    const mesh = new T.InstancedMesh(geometry, material, limit * perPerson)
    if (material === cloth)
      geometry.setAttribute(
        'walkOpacity',
        new T.InstancedBufferAttribute(new Float32Array(limit * perPerson), 1).setUsage(T.DynamicDrawUsage),
      )
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.name = label
    mesh.count = 0
    group.add(mesh)
    parts.push(mesh)
    return mesh
  }
  const torso = part(
    'Jackets',
    loft(
      8,
      [
        [-0.111, 0.205, 0.157, -0.003, 0.65],
        [-0.071, 0.205, 0.155, -0.003, 0.86],
        [0.145, 0.162, 0.124, 0, 0.84],
        [0.321, 0.185, 0.129, 0.012, 1],
        [0.449, 0.214, 0.119, 0.014, 1],
        [0.526, 0.098, 0.1, 0.015, 0.91],
      ],
      [
        [
          [-0.081, 0.501, 0.126, 0.73],
          [0, 0.38, 0.147, 0.46],
          [-0.106, 0.45, 0.115, 1.22],
        ],
        [
          [0.106, 0.45, 0.115, 1.22],
          [0, 0.38, 0.147, 0.46],
          [0.081, 0.501, 0.126, 0.73],
        ],
        [
          [-0.081, 0.501, 0.126, 0.62],
          [0, 0.381, 0.147, 0.25],
          [0.081, 0.501, 0.126, 0.62],
        ],
        [
          [-0.004, -0.103, 0.157, 0.49],
          [0.004, -0.103, 0.157, 0.49],
          [0.004, 0.141, 0.131, 0.62],
          [-0.004, 0.141, 0.131, 0.62],
        ],
        [
          [-0.004, 0.141, 0.131, 0.62],
          [0.004, 0.141, 0.131, 0.62],
          [0.004, 0.377, 0.147, 0.52],
          [-0.004, 0.377, 0.147, 0.52],
        ],
      ],
    ),
  )
  const head = part(
    'Heads',
    loft(
      8,
      [
        [0, 0.056, 0.056, 0, 0.49],
        [0.075, 0.058, 0.068, 0.01, 0.55],
        [0.094, 0.064, 0.095, 0.033, 0.87, 0.012],
        [0.157, 0.084, 0.102, 0.024, 0.9],
        [0.218, 0.084, 0.094, 0.015, 0.78],
        [0.26, 0.059, 0.069, 0.006, 0.63],
      ],
      [
        [
          [-0.014, 0.15, 0.121, 0.61],
          [0, 0.152, 0.148, 0.92],
          [0, 0.186, 0.122, 1.11],
        ],
        [
          [0, 0.152, 0.148, 0.92],
          [0.014, 0.15, 0.121, 0.68],
          [0, 0.186, 0.122, 1.11],
        ],
        [
          [-0.014, 0.15, 0.121, 0.47],
          [0.014, 0.15, 0.121, 0.4],
          [0, 0.152, 0.148, 0.61],
        ],
        [
          [-0.055, 0.18, 0.096, 0.7],
          [-0.011, 0.17, 0.12, 0.38],
          [-0.012, 0.18, 0.12, 0.54],
          [-0.046, 0.186, 0.101, 0.79],
        ],
        [
          [0.011, 0.17, 0.12, 0.38],
          [0.055, 0.18, 0.096, 0.7],
          [0.046, 0.186, 0.101, 0.79],
          [0.012, 0.18, 0.12, 0.54],
        ],
        [
          [-0.021, 0.129, 0.119, 0.75],
          [0, 0.125, 0.13, 0.51],
          [0.021, 0.129, 0.119, 0.75],
          [0, 0.13, 0.13, 0.59],
        ],
      ],
    ),
  )
  const crown = part(
    'Hair',
    loft(8, [
      [0.159, 0.09, 0.106, 0.011, 0.6, 0.05],
      [0.227, 0.092, 0.106, 0.004, 0.93, 0.018],
      [0.267, 0.074, 0.085, 0, 1],
      [0.289, 0.037, 0.043, 0.006, 0.86],
    ]),
  )
  const tail = part(
    'Long hair',
    loft(6, [
      [-0.047, 0.051, 0.049, -0.101, 0.7],
      [0.111, 0.081, 0.064, -0.078, 1],
      [0.214, 0.082, 0.052, -0.05, 0.9],
    ]),
  )
  const brim = part(
    'Cap brims',
    loft(6, [
      [0.201, 0.084, 0.083, 0.091, 0.66],
      [0.216, 0.079, 0.082, 0.09, 1],
    ]),
  )
  const upper = part(
    'Sleeves',
    loft(5, [
      [-0.319, 0.057, 0.06, 0, 0.76],
      [-0.141, 0.068, 0.072, 0, 0.88],
      [0.0, 0.067, 0.074, 0, 1],
      [0.045, 0.036, 0.045, 0, 0.95],
    ]),
    2,
  )
  const lower = part(
    'Cuffs',
    loft(5, [
      [-0.249, 0.041, 0.044, 0, 0.6],
      [-0.214, 0.052, 0.052, 0, 0.92],
      [-0.063, 0.061, 0.061, 0, 1],
      [0.026, 0.053, 0.053, 0, 0.86],
    ]),
    2,
  )
  const hand = part(
    'Hands',
    loft(4, [
      [-0.134, 0.026, 0.035, 0.019, 0.87],
      [-0.059, 0.037, 0.049, 0.014],
      [0.011, 0.03, 0.033, 0, 0.73],
    ]),
    2,
  )
  const thigh = part(
    'Trousers',
    loft(6, [
      [-0.472, 0.064, 0.064, 0, 0.89],
      [-0.143, 0.091, 0.097, -0.008, 1],
      [0.055, 0.081, 0.086, 0, 0.7],
    ]),
    2,
  )
  const calf = part(
    'Shins',
    loft(5, [
      [-0.438, 0.058, 0.062, 0, 0.89],
      [-0.145, 0.073, 0.085, -0.014, 0.98],
      [0.034, 0.064, 0.067, 0, 0.86],
    ]),
    2,
  )
  const shoe = part(
    'Shoes',
    loft(6, [
      [-0.078, 0.063, 0.143, 0.065, 0.46],
      [-0.047, 0.067, 0.149, 0.066, 1],
      [0.014, 0.055, 0.091, 0.017, 0.96, -0.034],
    ]),
    2,
  )
  const bag = part(
    'Backpacks and totes',
    loft(6, [
      [-0.204, 0.127, 0.087, 0, 0.57],
      [-0.128, 0.148, 0.103, 0, 0.86],
      [0.124, 0.143, 0.09, 0, 0.97],
      [0.196, 0.084, 0.062, 0, 0.95],
    ]),
  )
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI * 0.5)
  const shade = contact(),
    penumbra = shade.clone()
  const shadow = part('Footfall shadows', plane, 1, shade)
  const cast = part('Sun shadows', plane, 1, penumbra)
  let reach = 0,
    dirX = 0,
    dirZ = 0
  const matrix = new T.Matrix4(),
    color = new T.Color()

  function animate(p: Person) {
    const { scale, build, angle } = p
    const fade = T.MathUtils.smoothstep(Math.sqrt(p.dist), 9.7, 10.48)
    const ca = Math.cos(angle),
      sa = Math.sin(angle)
    function put(
      mesh: T.InstancedMesh,
      tint: number,
      x: number,
      y: number,
      z: number,
      pitch = 0,
      w = 1,
      h = 1,
      d = 1,
      twist = 0,
    ) {
      const c = Math.cos(angle + twist),
        s = Math.sin(angle + twist),
        r = Math.cos(pitch),
        a = Math.sin(pitch)
      w *= scale
      h *= scale
      d *= scale
      matrix.set(
        c * w,
        s * a * h,
        s * r * d,
        p.x + scale * (ca * x + sa * z),
        0,
        r * h,
        -a * d,
        y * scale,
        -s * w,
        c * a * h,
        c * r * d,
        p.z + scale * (ca * z - sa * x),
        0,
        0,
        0,
        1,
      )
      mesh.setMatrixAt(mesh.count, matrix)
      mesh.geometry.getAttribute('walkOpacity').setX(mesh.count, fade)
      mesh.setColorAt(mesh.count++, color.setHex(tint))
    }
    const cycle = (p.travel / (2 * p.step)) % 1
    const sway = Math.sin(cycle * 2 * Math.PI)
    const hip = 0.919 - 0.018 * Math.cos(cycle * 4 * Math.PI)
    const balance = -0.019 * sway
    const lean = 0.042 + p.build * 0.021
    const neck = hip + 0.498
    const glance = Math.sin(p.travel * 0.51 + p.phase) * 0.14
    put(torso, p.coat, balance, hip, 0, lean, build, p.carry < 0.26 ? 1.02 : 1, build, 0.098 * sway)
    put(head, p.skin, balance, neck, 0.039, 0.068, 1, 1, 1, glance)
    const cap = p.style > 0.87
    const tint = cap ? p.pants : p.hair
    put(crown, tint, balance, neck, 0.039, 0.068, cap ? 1.11 : 1, cap ? 1.071 : 1, cap ? 1.04 : 1, glance)
    if (p.style < 0.34) put(tail, tint, balance, neck, 0.039, 0.079, 0.98, 1, 1, glance)
    if (cap) put(brim, tint, balance, neck, 0.039, 0.068, 1, 1, 1, glance)
    if (p.carry < 0.32) put(bag, p.bag, balance, hip + 0.267, -0.156, lean, 1, 1, 1, 0.098 * sway)
    for (const side of [-1, 1]) {
      // Each planted foot moves backwards at walking speed in body space.
      // Solve the hip-knee-ankle triangle instead of rotating a rigid leg.
      const phase = (cycle + (side < 0 ? 0.5 : 0)) % 1
      const swing = (phase - 0.5) * 2
      const lift = swing > 0 ? Math.sin(swing * Math.PI) : 0
      const z =
        phase < 0.5
          ? p.step * (0.5 - phase * 2)
          : -Math.cos(swing * Math.PI) * p.step * 0.5 - 0.025 * Math.sin(swing * 2 * Math.PI)
      const y = 0.082 + 0.123 * lift ** 1.4
      const x = side * 0.081 * build + balance * 0.7
      const bend = Math.acos(Math.min(1, Math.hypot(hip - y, z) / 0.897))
      const axis = -Math.atan2(z, hip - y)
      const femur = axis - bend
      const kneeY = hip - 0.4485 * Math.cos(femur),
        kneeZ = -0.4485 * Math.sin(femur)
      put(thigh, p.pants, x, hip, 0, femur, build, 1, build)
      put(calf, p.pants, x, kneeY, kneeZ, axis + bend, build, 1, build)
      put(shoe, p.shoes, x, y, z, 0.31 * lift * Math.cos(swing * Math.PI), 1, 1, 1, side * 0.065)
      const carrying = side === 1 && p.carry > 0.78
      const arm = carrying ? 0.038 : 0.276 * Math.cos(phase * 2 * Math.PI) + 0.045
      const elbow = arm - (carrying ? 0.113 : 0.253 + 0.068 * sway)
      const shoulderX = balance + side * 0.181 * build
      const shoulderY = hip + 0.438
      const elbowY = shoulderY - 0.293 * Math.cos(arm),
        elbowZ = 0.027 - 0.293 * Math.sin(arm)
      const wristY = elbowY - 0.241 * Math.cos(elbow),
        wristZ = elbowZ - 0.241 * Math.sin(elbow)
      put(upper, p.coat, shoulderX, shoulderY, 0.027, arm, build, 1, build)
      put(lower, p.coat, shoulderX, elbowY, elbowZ, elbow, build)
      put(hand, p.skin, shoulderX, wristY, wristZ, elbow * 0.68)
      if (carrying) put(bag, p.bag, shoulderX + 0.052, wristY - 0.219, wristZ, -0.042, 0.51, 0.81, 1.45)
    }
    matrix.makeScale(0.82 * fade, 1, 0.82 * fade)
    matrix.setPosition(p.x, 0.019, p.z)
    shadow.setMatrixAt(shadow.count++, matrix)
    if (reach > 0) {
      const length = reach * scale
      const radius = (length + 0.86) * fade
      matrix.set(
        dirX * radius,
        0,
        -dirZ * 0.74,
        p.x + dirX * length * 0.45,
        0,
        1,
        0,
        0.02,
        dirZ * radius,
        0,
        dirX * 0.74,
        p.z + dirZ * length * 0.45,
        0,
        0,
        0,
        1,
      )
      cast.setMatrixAt(cast.count++, matrix)
    }
  }
  return {
    begin() {
      for (const part of parts) part.count = 0
      fill.value = 0.014 + 0.147 * T.MathUtils.smoothstep(sun?.y ?? 0.33, -0.12, 0.24)
      const daytime = sun && sun.y > 0
      reach = 0
      if (daytime) {
        const horizontal = Math.hypot(sun.x, sun.z)
        if (horizontal > 0.001) {
          dirX = -sun.x / horizontal
          dirZ = -sun.z / horizontal
          reach = Math.min(3.55, (1.6 * horizontal) / sun.y)
          penumbra.opacity = 0.47 * T.MathUtils.smoothstep(sun.y, 0, 0.186)
        }
      }
    },
    animate,
    end() {
      for (const part of parts) {
        part.visible = part.count > 0
        part.instanceMatrix.needsUpdate = true
        if (part.instanceColor) part.instanceColor.needsUpdate = true
        if (part.material === cloth) part.geometry.getAttribute('walkOpacity').needsUpdate = true
      }
    },
  }
}

export function createPeople(city: City, paving: Paving, sun?: T.Vector3) {
  const group = new T.Group()
  group.name = 'Sidewalk pedestrians'
  const nearby = sidewalks(city, paving),
    rig = figures(group, sun)
  const visible: Person[] = [],
    selected: Person[] = []
  let tracks: Track[] = []
  let lastX = Infinity,
    lastZ = Infinity
  function update(t: number, x: number, z: number, height: number, low: boolean) {
    group.visible = height < (low ? 31 : 58)
    if (!group.visible) return
    if (Math.hypot(x - lastX, z - lastZ) > 38) {
      lastX = x
      lastZ = z
      tracks = nearby(x, z)
    }
    visible.length = 0
    selected.length = 0
    for (const track of tracks) follow(track, t, x, z, visible)
    visible.sort((a, b) => a.dist - b.dist)
    rig.begin()
    for (const p of visible) {
      if (selected.some((q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 0.73 ** 2)) continue
      selected.push(p)
      rig.animate(p)
      if (selected.length >= (low ? 19 : limit)) break
    }
    rig.end()
  }
  return { group, update }
}
