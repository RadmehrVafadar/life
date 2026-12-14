import * as T from 'three'
import { type City, random } from './geo.ts'
import { Batch, type Vec } from './mesh.ts'
import type { Surfaces } from './surfaces.ts'

// The point survey has no trees on this section of Front. Add the two
// visible lines of street trees by the heritage façades and the park edge.
export const frontTrees: [number, number, number][] = [
  [-29.94, 63.75, 7.9],
  [-26.96, 73.01, 6.4],
  [-42.16, 70.91, 8],
  [-39.86, 76.91, 7.7],
  [-29.2, 11.4, 7.4],
  [-19.45, 8.5, 7.1],
  [-9.2, 5.5, 7.5],
  [9.6, 23.6, 6.7],
  [18.4, 19.6, 7],
  [29.1, 14.8, 7.3],
  [-83.3, 84.4, 6.8],
  [-94, 91.3, 7.2],
  [-109.3, 101.4, 6.8],
  [-125.8, 112.6, 7.5],
  [-136.8, 119.2, 6.1],
  [-149.8, 128.2, 7.9],
  [-167.2, 139.1, 9.6],
  [-183.8, 150.1, 9.3],
  [-198.5, 160.8, 8.5],
  [-113.4, 70.8, 10.7],
  [-121.4, 76.4, 9.6],
  [-138, 86, 11.3],
  [-158, 100.4, 11.5],
  [-187, 120.5, 10.8],
  // The Esplanade, from the canopy at Church towards the market.
  [30.8, 164.39, 5.15],
  [41.4, 157.24, 5.54],
  [52, 150.32, 4.92],
  [62.9, 142.26, 5.26],
  [77.2, 132.57, 5.87],
  [87.5, 125.53, 6.22],
  [22.6, 152.05, 6.95],
  [34.5, 144.6, 7.1],
  [45.8, 137.38, 7.55],
  [56.4, 130.36, 8.45],
  [65.9, 123.7, 7.4],
  [76.2, 116.5, 8.12],
]

// Generate a small cylindrical bark map once. Vertical grain follows the
// axis of each limb. The three bands of knots and fissures repeat on both
// edges so a large trunk can wrap the same map twice.
function barkTexture() {
  const width = 128,
    height = 256
  const texels = new Uint8Array(width * height * 4)
  const rng = random(9351)
  function noise(w: number, h: number) {
    const grid = Float32Array.from({ length: w * h }, () => rng())
    return (x: number, y: number) => {
      const u = ((x + 2) % 1) * w,
        v = ((y + 2) % 1) * h
      const a = Math.floor(u),
        b = Math.floor(v)
      const c = (a + 1) % w,
        d = (b + 1) % h
      const mix = (p: number, q: number, f: number) => p + (q - p) * f * f * (3 - 2 * f)
      return mix(
        mix(grid[a + b * w], grid[c + b * w], u - a),
        mix(grid[a + d * w], grid[c + d * w], u - a),
        v - b,
      )
    }
  }
  const grooves = noise(24, 7),
    flakes = noise(56, 16),
    warp = noise(7, 11),
    patch = noise(11, 9)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = y / height,
        u = x / width + 0.038 * warp(x / width, v) + 0.006 * Math.sin(13 * Math.PI * 2 * v)
      const base = grooves(u, v)
      const crack = T.MathUtils.smoothstep(base, 0.13, 0.415)
      const ridge = (grooves(u + 0.015, v) - base) * 1.62
      const fleck = flakes(u, v)
      const grain = 91 + 49 * crack + 58 * base + 47 * ridge + 48 * fleck + 16 * rng()
      const fungus = T.MathUtils.smoothstep(patch(u, v) + fleck * 0.29, 0.93, 1.11)
      const off = (y * width + x) * 4
      texels[off] = Math.min(255, grain + 16 * fungus)
      texels[off + 1] = Math.min(255, grain * 0.92 + 34 * fungus)
      texels[off + 2] = Math.min(255, grain * 0.838 + 26 * fungus)
      texels[off + 3] = 255
    }
  const map = new T.DataTexture(texels, width, height)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipMapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

type TreeLight = {
  foliage: T.Texture
  uniforms: Pick<Surfaces['uniforms'], 'uTime' | 'uDay'>
}

function foliageShader(state: TreeLight) {
  const leaves = new T.MeshLambertMaterial({
    map: state.foliage,
    alphaTest: 0.445,
    side: T.DoubleSide,
    vertexColors: true,
  })
  leaves.onBeforeCompile = (shader) => {
    shader.uniforms.treeTime = state.uniforms.uTime
    shader.uniforms.treeDay = state.uniforms.uDay
    // The normals belong to the rounded mass of leaves, so the back and front
    // faces of a spray pick up sunlight from the same direction.
    shader.vertexShader =
      'uniform float treeTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    float phase=treeTime*1.31+position.x*.42+position.z*.38+position.y*.72;
    transformed.xz+=vec2(.022,.014)*(sin(phase)+.48*sin(phase*2.34))*clamp(position.y*.135,.2,1.4);
   `,
      )
    shader.fragmentShader =
      'uniform float treeDay;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      float grain=dot(diffuseColor.rgb,vec3(.22,.69,.09));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,1.,.67)*grain,.61);
    `,
        )
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);')
        .replace(
          '#include <opaque_fragment>',
          `
      // Diffuse transmission and skylight on the shaded underside.
      outgoingLight+=diffuseColor.rgb*(.032+treeDay*.195);
      #include <opaque_fragment>
    `,
        )
  }
  return leaves
}

type Tree = City['trees'][number]

// Tangential fans wrap around each limb. Vertex normals point away from its
// growing tip instead of the planar triangle. A tilted cap closes the crown
// from a balcony, while offset lower leaves let the sky show through.
function crown(
  batch: Batch,
  centre: Vec,
  radius: number,
  rise: number,
  azimuth: number,
  incline: number,
  tint: number,
  shade: number,
) {
  const [x, y, z] = centre
  const dx = radius * Math.cos(azimuth),
    dz = radius * Math.sin(azimuth)
  const k = (rise * Math.sin(incline)) / radius,
    dy = rise * Math.cos(incline)
  const px = k * dz,
    pz = -k * dx
  const start = batch.coords.length
  batch.quad(
    [x - dx - px, y - dy, z - dz - pz],
    [x + dx - px, y - dy, z + dz - pz],
    [x + dx + px, y + dy, z + dz + pz],
    [x - dx + px, y + dy, z - dz + pz],
    tint,
  )
  // Bend wide, nearly horizontal sprays. Their profile remains visible
  // when viewed edge-on by a pedestrian under the crown.
  if (incline > 0.81) {
    const vertex = start / 3
    batch.triangles.length -= 6
    const nx = batch.normals[start],
      ny = batch.normals[start + 1],
      nz = batch.normals[start + 2]
    const d = rise * 0.267
    batch.coords.push(x + nx * d, y + ny * d, z + nz * d)
    batch.tiles.push(0.5, 0.5, 0)
    batch.normals.push(nx, ny, nz)
    for (let i = 0; i < 3; i++) batch.colors.push(batch.colors[start + i] * shade)
    for (let i = 0; i < 4; i++) batch.triangles.push(vertex + i, vertex + ((i + 1) % 4), vertex + 4)
  }
  for (let j = 0; j < 4; j++) {
    const i = start + j * 3
    const nx = batch.coords[i] - x,
      ny = batch.coords[i + 1] - y + 0.43 * rise,
      nz = batch.coords[i + 2] - z
    const inv = 1 / Math.hypot(nx, ny, nz)
    batch.normals[i] = nx * inv
    batch.normals[i + 1] = ny * inv
    batch.normals[i + 2] = nz * inv
    const light = shade * (j < 2 ? 0.715 : 1)
    batch.colors[i] *= light
    batch.colors[i + 1] *= light
    batch.colors[i + 2] *= light
  }
}

// Reuse the radial normals from Batch.rod, but fold bark UVs at the seam
// and darken the root and branch junctions. Overlap joint ends so the wood
// remains solid at an oblique viewing angle.
function limb(b: Batch, a: Vec, c: Vec, ra: number, rb: number, tint: number, count: number) {
  const dx = c[0] - a[0],
    dy = c[1] - a[1],
    dz = c[2] - a[2]
  const length = Math.hypot(dx, dy, dz)
  const k = (ra * 0.64) / length
  const start = b.coords.length
  b.rod([a[0] - k * dx, a[1] - k * dy, a[2] - k * dz], c, ra, rb, tint, 0, count)
  for (let j = 0; j < count; j++)
    for (let v = 0; v < 2; v++) {
      const i = start + 6 * j + v * 3
      b.tiles[i] = Math.abs((2 * j) / count - 1) * Math.max(0.263, ra * 3.8)
      b.tiles[i + 1] = a[1] * 0.74 + a[0] * 0.11 + (v ? length * 0.74 : 0)
      const shade = a[1] < 0.06 && !v ? 0.32 : 0.81 + 0.119 * v + 0.101 * Math.sin(4.38 * j)
      b.colors[i] *= shade
      b.colors[i + 1] *= shade
      b.colors[i + 2] *= shade
    }
}

const leavesPalette = [0x6d975e, 0x7b9c76, 0x698561, 0x89a373, 0x92aa77, 0x6b9568, 0x808b5c]
const woodPalette = [0x9d8e79, 0x837765, 0x8f8073, 0x70635c, 0x94826e]

function grow(wood: Batch, green: Batch, [x, z, height]: Tree, detail: number) {
  const rng = random(x * 104.73 + z * 3.68)
  const h = T.MathUtils.clamp(height, 4.4, 19)
  const radius = h * (0.347 + rng() * 0.116)
  const girth = Math.min(0.369, 0.064 + h * (0.009 + rng() * 0.006))
  const bark = woodPalette[Math.floor(rng() * woodPalette.length)]
  const tint = leavesPalette[Math.floor(rng() * leavesPalette.length)]
  const spin = rng() * Math.PI * 2
  const lean = spin + 1.87
  const offset = 0.027 * h
  const base: Vec = [x, -0.17, z]
  const trunk = (y: number): Vec => [
    x + Math.cos(lean) * offset * y,
    y * h,
    z + Math.sin(lean) * offset * y,
  ]
  const low = Math.min(0.526, Math.max(0.273, 1.97 / h)) + 0.045 * rng()
  const fork = trunk(low),
    tip = trunk(0.655)
  if (detail === 0) {
    limb(wood, base, trunk(0.51), girth, 0.048, bark, 3)
    crown(green, tip, radius, h * 0.349, spin, 0.26, tint, 0.879)
    crown(green, trunk(0.681), radius * 0.947, h * 0.313, spin + 1.57, 0.43, tint, 0.943)
    return
  }
  const near = detail === 2
  if (near) {
    const ankle = trunk(0.053)
    // The collar continues below the survey datum so the roots meet
    // concrete, pavers or a lower park lawn without a floating decal.
    limb(wood, base, [x, 0.081, z], girth * 3.18, girth * 1.18, 0x675a46, 8)
    for (let i = 0; i < 4; i++) {
      const a = spin + i * 1.56
      const reach = girth * (2.13 + 0.37 * Math.cos(i * 2.97))
      const root: Vec = [x + Math.cos(a) * reach, -0.106, z + Math.sin(a) * reach]
      limb(wood, trunk(0.024), root, girth * 0.542, 0.023, bark, 3)
    }
    limb(wood, base, ankle, girth * 1.58, girth, bark, 8)
    limb(wood, ankle, fork, girth, girth * 0.788, bark, 8)
    limb(wood, fork, tip, girth * 0.82, girth * 0.29, bark, 6)
  } else {
    limb(wood, base, fork, girth * 1.14, girth * 0.71, bark, 5)
    limb(wood, fork, tip, girth * 0.76, girth * 0.32, bark, 4)
  }
  const branchCount = 4 + Math.floor(rng() * 2)
  const spread = 0.79 + rng() * 0.24
  for (let i = 0; i < branchCount; i++) {
    const angle = spin + (i / branchCount) * Math.PI * 2 + 0.43 * rng()
    const reach = radius * (0.476 + 0.243 * rng())
    const centre = Math.max(low + 0.166, 0.57 + 0.137 * rng())
    const bend = angle + (rng() - 0.5) * 0.968
    const rise = radius * (0.392 + rng() * 0.136)
    const out = (a: number, d: number, y: number): Vec => [
      tip[0] + Math.cos(a) * d,
      y * h,
      tip[2] + Math.sin(a) * d * spread,
    ]
    const start = trunk(low + i * 0.021)
    const elbow = out(bend, reach * 0.49, low + 0.058 + i * 0.016)
    const end = out(angle, reach, centre)
    if (near) {
      const elbowBase = out(bend + 0.217, reach * 0.24, low + 0.026 + i * 0.019)
      limb(wood, start, elbowBase, girth * 0.492, girth * 0.39, bark, 5)
      limb(wood, elbowBase, elbow, girth * 0.407, girth * 0.318, bark, 4)
      limb(wood, elbow, end, girth * 0.347, 0.023, bark, 4)
      const twig = out(bend + 0.512, reach * 0.88, centre + 0.078)
      limb(wood, elbow, twig, girth * 0.236, 0.016, bark, 3)
      const fork = out(angle - 0.34, reach * 1.23, centre - 0.048)
      limb(wood, elbow, fork, girth * 0.21, 0.011, bark, 3)
      crown(green, fork, rise * 0.59, rise * 0.56, angle + 0.418, 0.429, tint, 0.764)
      crown(green, twig, rise * 0.674, rise * 0.74, bend + 0.353, 0.565, tint, 0.941)
    } else if (i < 3) limb(wood, start, end, girth * 0.47, 0.024, bark, 3)
    // Two fans at different yaw and inclination avoid a face-on square
    // or a razor-thin silhouette when a viewer walks around the tree.
    crown(green, end, rise, rise * 0.876, angle + 1.32, 0.267, tint, 0.889)
    crown(green, end, rise * 0.94, rise * 0.81, angle + 0.05, 0.927, tint, 0.871)
    if (near) crown(green, end, rise * 0.848, rise * 0.78, angle + 2.32, 1.18, tint, 0.789)
  }
  crown(green, tip, radius * 0.783, h * 0.269, spin, 0.219, tint, 0.845)
  crown(green, tip, radius * 0.803, h * 0.31, spin + 1.559, 0.22, tint, 0.919)
  const top = trunk(0.811)
  crown(green, top, radius * 0.687, h * 0.212, spin + 0.91, 0.35, tint, 1.03)
  crown(green, top, radius * 0.59, radius * 0.634, spin + 2.38, 1.37, tint, 1.06)
  if (near)
    for (let i = 0; i < 3; i++) {
      const angle = spin + i * 2.38
      const spread = radius * (0.31 + 0.18 * rng())
      const end: Vec = [
        top[0] + Math.cos(angle) * spread,
        h * (0.766 + 0.111 * rng()),
        top[2] + Math.sin(angle) * spread,
      ]
      limb(wood, tip, end, girth * 0.261, 0.014, bark, 3)
      crown(green, end, radius * 0.422, h * 0.152, angle + 1.375, 0.321, tint, 1.009)
      crown(green, end, radius * 0.461, h * 0.168, angle + 2.52, 1.07, tint, 0.991)
    }
}

function textured(b: Batch, material: T.Material, name: string) {
  const mesh = b.mesh(material, true)
  mesh.name = name
  const uv = new Float32Array((b.tiles.length / 3) * 2)
  for (let i = 0, j = 0; i < b.tiles.length; i += 3) {
    uv[j++] = b.tiles[i]
    uv[j++] = b.tiles[i + 1]
  }
  mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  mesh.geometry.deleteAttribute('tile')
  return mesh
}

export function createCanopy(city: Pick<City, 'trees'>, state: TreeLight) {
  const group = new T.Group()
  group.name = 'Street trees'
  const leaves = foliageShader(state)
  const trunks = new T.MeshLambertMaterial({ map: barkTexture(), vertexColors: true })
  const cells = new Map<number, Tree[]>()
  const key = (x: number, z: number) => x + z * 2048
  for (const t of city.trees) {
    const id = key(Math.floor(t[0] / 80), Math.floor(t[1] / 80))
    const list = cells.get(id)
    if (list) list.push(t)
    else cells.set(id, [t])
  }
  let lastX = Infinity,
    lastZ = Infinity,
    previous = -1
  function update(x: number, z: number, height: number, low: boolean) {
    const distance = height > 110 ? (low ? 250 : 540) : low ? 155 : 311
    const level = height < 52 ? distance : height < 100 ? -distance : 2 * distance
    if (previous === level && Math.hypot(x - lastX, z - lastZ) < (low ? 21 : 30)) return
    lastX = x
    lastZ = z
    previous = level
    for (const mesh of [...group.children])
      if (mesh instanceof T.Mesh) {
        group.remove(mesh)
        mesh.geometry.dispose()
      }
    // The densest park has far more trees in range than a residential street.
    // Rank the closest trees first to keep the number of branches predictable.
    const trees: { range: number; tree: Tree }[] = []
    for (let i = Math.floor((x - distance) / 80); i <= Math.floor((x + distance) / 80); i++)
      for (let j = Math.floor((z - distance) / 80); j <= Math.floor((z + distance) / 80); j++) {
        const list = cells.get(key(i, j))
        if (!list) continue
        for (const tree of list) {
          const range = Math.hypot(tree[0] - x, tree[1] - z)
          if (range < distance) trees.push({ range, tree })
        }
      }
    trees.sort((a, b) => a.range - b.range)
    const wood = new Batch(),
      green = new Batch()
    for (const [i, { range, tree }] of trees.entries()) {
      const near = height < 52 && i < (low ? 13 : 36) && range < (low ? 42 : 67)
      const mid = height < 100 && i < (low ? 34 : 94) && range < (low ? 87 : 134)
      grow(wood, green, tree, near ? 2 : mid ? 1 : 0)
    }
    if (wood.triangles.length) group.add(textured(wood, trunks, 'Bark and branches'))
    if (green.triangles.length) group.add(textured(green, leaves, 'Street canopies'))
  }
  return { group, update }
}
