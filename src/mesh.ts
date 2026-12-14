import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  ShapeUtils,
  Vector2,
  type Material,
} from 'three'
import type { Point } from './geo.ts'

// A batch shares one material. The extra UV component chooses the texture and optical properties.
export const Surface = {
  plain: 0,
  asphalt: 1,
  concrete: 2,
  brick: 3,
  stone: 4,
  warehouse: 5,
  heritage: 6,
  glass: 7,
  steel: 8,
  cafe: 9,
  books: 10,
  lobby: 11,
  bar: 12,
  paint: 13,
  metal: 14,
  lamp: 15,
  turf: 16,
  water: 17,
  car: 18,
  signal: 19,
  rail: 20,
  paver: 21,
  darkGlass: 22,
  trackBed: 45,
  towerLight: 46,
  letterLight: 47,
  vestibule: 48,
  masonry: 49,
} as const
export type Vec = [number, number, number]
const col = new Color()
export class Batch {
  coords: number[] = []
  normals: number[] = []
  colors: number[] = []
  tiles: number[] = []
  triangles: number[] = []
  private vert(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    k: number,
  ) {
    this.coords.push(x, y, z)
    this.normals.push(nx, ny, nz)
    this.colors.push(col.r, col.g, col.b)
    this.tiles.push(u, v, k)
  }
  quad(a: Vec, b: Vec, c: Vec, d: Vec, color: number, k = 0, w = 1, h = 1, u = 0, v = 0) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const X = d[0] - a[0],
      Y = d[1] - a[1],
      Z = d[2] - a[2]
    let nx = y * Z - z * Y,
      ny = z * X - x * Z,
      nz = x * Y - y * X
    // Wedges use one collapsed edge. Take the remaining triangle's
    // normal when the first or last vertex coincides with the origin.
    if (nx * nx + ny * ny + nz * nz < 1e-18) {
      const u = c[0] - a[0],
        v = c[1] - a[1],
        w = c[2] - a[2]
      nx = (y - Y) * w - (z - Z) * v
      ny = (z - Z) * u - (x - X) * w
      nz = (x - X) * v - (y - Y) * u
    }
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len
    ny /= len
    nz /= len
    const j = this.coords.length / 3
    col.setHex(color)
    this.vert(...a, nx, ny, nz, u, v, k)
    this.vert(...b, nx, ny, nz, u + w, v, k)
    this.vert(...c, nx, ny, nz, u + w, v + h, k)
    this.vert(...d, nx, ny, nz, u, v + h, k)
    this.triangles.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  wall(
    a: number,
    b: number,
    c: number,
    d: number,
    y: number,
    t: number,
    color: number,
    k = 0,
    w = 1,
    h = 1,
    u = 0,
    v = 0,
  ) {
    this.quad([a, y, b], [c, y, d], [c, t, d], [a, t, b], color, k, w, h, u, v)
  }
  floor(rings: number[][], y: number, color: number, k = 0, scale = 5, ceiling = false) {
    const contours = rings.map((r) => {
      const points = []
      for (let i = 0; i < r.length; i += 2) points.push(new Vector2(r[i], r[i + 1]))
      return points
    })
    const indices = ShapeUtils.triangulateShape(contours[0], contours.slice(1))
    const j = this.coords.length / 3
    col.setHex(color)
    for (const contour of contours)
      for (const p of contour) this.vert(p.x, y, p.y, 0, ceiling ? -1 : 1, 0, p.x / scale, -p.y / scale, k)
    for (const [a, b, c] of indices)
      this.triangles.push(j + a, j + (ceiling ? b : c), j + (ceiling ? c : b))
  }
  // Local +x points along the street and +z points towards the viewer.
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, k = 0, angle = 0) {
    const a = (Math.cos(angle) * w) / 2,
      b = (Math.sin(angle) * w) / 2,
      c = (-Math.sin(angle) * d) / 2,
      e = (Math.cos(angle) * d) / 2
    const p: Point[] = [
      [x - a + c, z - b + e],
      [x + a + c, z + b + e],
      [x + a - c, z + b - e],
      [x - a - c, z - b - e],
    ]
    const l = y - h / 2,
      t = y + h / 2
    for (let i = 0; i < 4; i++) this.wall(...p[i], ...p[(i + 1) % 4], l, t, color, k)
    this.quad(
      [p[0][0], t, p[0][1]],
      [p[1][0], t, p[1][1]],
      [p[2][0], t, p[2][1]],
      [p[3][0], t, p[3][1]],
      color,
      k,
    )
    if (l > 0.04)
      this.quad(
        [p[3][0], l, p[3][1]],
        [p[2][0], l, p[2][1]],
        [p[1][0], l, p[1][1]],
        [p[0][0], l, p[0][1]],
        color,
        k,
      )
  }
  strip(
    a: number,
    b: number,
    c: number,
    d: number,
    w: number,
    y: number,
    color: number,
    k = 0,
    offset = 0,
  ) {
    const len = Math.hypot(c - a, d - b) || 1
    const X = (b - d) / len,
      Z = (c - a) / len
    const l = offset + w / 2,
      r = offset - w / 2
    this.quad(
      [a + X * l, y, b + Z * l],
      [c + X * l, y, d + Z * l],
      [c + X * r, y, d + Z * r],
      [a + X * r, y, b + Z * r],
      color,
      k,
      len / 4,
      w / 4,
    )
  }
  rod(a: Vec, b: Vec, r: number, t: number, color: number, k = 0, n = 6) {
    let x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const len = Math.hypot(x, y, z) || 1
    x /= len
    y /= len
    z /= len
    const h = Math.hypot(x, z)
    const ux = h ? z / h : 1,
      uz = h ? -x / h : 0
    const vx = y * uz,
      vy = z * ux - x * uz,
      vz = -y * ux
    const j = this.coords.length / 3
    col.setHex(color)
    for (let i = 0; i < n; i++) {
      const c = Math.cos((i * 2 * Math.PI) / n),
        s = Math.sin((i * 2 * Math.PI) / n)
      const X = c * ux + s * vx,
        Y = s * vy,
        Z = c * uz + s * vz
      this.vert(a[0] + X * r, a[1] + Y * r, a[2] + Z * r, X, Y, Z, 0, 0, k)
      this.vert(b[0] + X * t, b[1] + Y * t, b[2] + Z * t, X, Y, Z, 0, 1, k)
      const m = j + i * 2,
        o = j + ((i + 1) % n) * 2
      this.triangles.push(m, o, m + 1, m + 1, o, o + 1)
    }
  }
  mesh<T extends Material>(material: T, shadow = false) {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.coords, 3))
    geo.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('tile', new Float32BufferAttribute(this.tiles, 3))
    geo.setIndex(this.triangles)
    geo.computeBoundingSphere()
    const mesh = new Mesh(geo, material)
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    return mesh
  }
}
