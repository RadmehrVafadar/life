import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, Vector3, type Texture } from 'three'
import { finishes } from './materials.ts'

type Finish = keyof ReturnType<typeof finishes>
type Batch = { points: number[]; colors: number[]; uvs: number[]; indices: number[] }
type UV = [number, number, number, number]
export type Point = [number, number, number]

// Each surface is specified in metres along the elevation, height, and
// projection out from its wall. The corner tower wraps those same details.
type Project = (x: number, y: number, z: number) => Vector3
const white = 0xffffff
const quadUV: UV = [0, 0, 1, 1]

export class Fabric {
  batches = new Map<Finish, Batch>()
  tint = new Color()

  quad(
    a: Vector3,
    b: Vector3,
    c: Vector3,
    d: Vector3,
    finish: Finish,
    color: number,
    [u0, v0, u1, v1]: UV = quadUV,
    bottom = 1,
    top = 1,
  ) {
    let batch = this.batches.get(finish)
    if (!batch) {
      batch = { points: [], colors: [], uvs: [], indices: [] }
      this.batches.set(finish, batch)
    }
    const start = batch.points.length / 3
    batch.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
    batch.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1)
    const { r, g, b: blue } = this.tint.setHex(color)
    for (const p of [a, b, c, d]) {
      batch.points.push(p.x, p.y, p.z)
      const light = p === a || p === b ? bottom : top
      batch.colors.push(r * light, g * light, blue * light)
    }
  }

  build(street?: Texture) {
    const group = new Group()
    group.name = 'Gooderham Building, 49 Wellington St E'
    const materials = finishes(street)
    for (const [name, batch] of this.batches) {
      const geometry = new BufferGeometry()
      geometry.setIndex(batch.indices)
      geometry.setAttribute('position', new Float32BufferAttribute(batch.points, 3))
      geometry.setAttribute('color', new Float32BufferAttribute(batch.colors, 3))
      geometry.setAttribute('uv', new Float32BufferAttribute(batch.uvs, 2))
      geometry.computeVertexNormals()
      const mesh = new Mesh(geometry, materials[name])
      mesh.name = `Gooderham ${name}`
      mesh.receiveShadow = true
      mesh.castShadow = name !== 'glass' && name !== 'name'
      group.add(mesh)
    }
    return group
  }
}

export class Wall {
  readonly book: Fabric
  readonly point: Project
  readonly length: number
  readonly step: number
  constructor(book: Fabric, project: Project, length: number, step = Infinity) {
    this.book = book
    this.point = project
    this.length = length
    this.step = step
  }

  static straight(book: Fabric, from: number[], to: number[]) {
    const dx = to[0] - from[0],
      dz = to[1] - from[1]
    const len = Math.hypot(dx, dz)
    return new Wall(
      book,
      (x, y, z) => new Vector3(from[0] + (dx * x - dz * z) / len, y, from[1] + (dz * x + dx * z) / len),
      len,
    )
  }

  panel(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    mat: Finish,
    color = white,
    zTop = z,
    bottom = 1,
    top = 1,
  ) {
    if (x1 <= x0 || y1 <= y0) return
    const count = Math.max(1, Math.ceil((x1 - x0) / this.step))
    const p = this.point
    for (let i = 0; i < count; i++) {
      const a = x0 + ((x1 - x0) * i) / count,
        b = x0 + ((x1 - x0) * (i + 1)) / count
      let uv: UV = [i / count, 0, (i + 1) / count, 1]
      if (mat === 'brick' || mat === 'slate') uv = [a / 4, y0 / 4, b / 4, y1 / 4]
      if (mat === 'stone') uv = [a / 1.75, y0 / 1.75, b / 1.75, y1 / 1.75]
      if (mat === 'relief') uv = [a * 2, 0, b * 2, 1]
      this.book.quad(p(a, y0, z), p(b, y0, z), p(b, y1, zTop), p(a, y1, zTop), mat, color, uv, bottom, top)
    }
  }

  // A closed reveal with the inside face omitted, as it is buried in the wall.
  block(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    color: number,
    mat: Finish = 'stone',
    bottom = 1,
    top = 1,
  ) {
    const p = this.point,
      q = this.book
    this.panel(x0, x1, y0, y1, z1, mat, color, z1, bottom, top)
    q.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), mat, color, quadUV, 0.68, 0.68)
    q.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), mat, color, quadUV, 0.68, 0.68)
    const count = Math.max(1, Math.ceil((x1 - x0) / this.step))
    for (let i = 0; i < count; i++) {
      const a = x0 + ((x1 - x0) * i) / count,
        b = x0 + ((x1 - x0) * (i + 1)) / count
      q.quad(p(a, y1, z1), p(b, y1, z1), p(b, y1, z0), p(a, y1, z0), mat, color)
      q.quad(p(a, y0, z0), p(b, y0, z0), p(b, y0, z1), p(a, y0, z1), mat, color, quadUV, 0.48, 0.48)
    }
  }

  beam(a: Point, b: Point, width: number, color: number, mat: Finish = 'metal', sides = 4) {
    const from = this.point(...a),
      to = this.point(...b)
    const dir = to.clone().sub(from).normalize()
    const ref = Math.abs(dir.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
    const right = ref.cross(dir).setLength(width * 0.5)
    const up = new Vector3().crossVectors(dir, right)
    const offset = (i: number) => {
      const angle = (i * Math.PI * 2) / sides
      return right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle))
    }
    let last = offset(0)
    for (let i = 1; i <= sides; i++) {
      const next = offset(i)
      this.book.quad(
        from.clone().add(last),
        from.clone().add(next),
        to.clone().add(next),
        to.clone().add(last),
        mat,
        color,
      )
      last = next
    }
  }

  // Revolve a vertical profile. Each point is [height, radius].
  turn(x: number, z: number, profile: [number, number][], color: number, mat: Finish, sides = 12) {
    const center = this.point(x, 0, z)
    const ring = (i: number, y: number, r: number) => {
      const a = (-i * Math.PI * 2) / sides
      return new Vector3(center.x + r * Math.cos(a), y, center.z + r * Math.sin(a))
    }
    for (let j = 1; j < profile.length; j++) {
      const [y0, r0] = profile[j - 1],
        [y1, r1] = profile[j]
      for (let i = 0; i < sides; i++) {
        this.book.quad(
          ring(i, y0, r0),
          ring(i + 1, y0, r0),
          ring(i + 1, y1, r1),
          ring(i, y1, r1),
          mat,
          color,
        )
      }
    }
  }
}
