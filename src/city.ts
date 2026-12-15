import * as T from 'three'
import { extent, inside, random, Walkable, type City, type Paving } from './geo.ts'
import { Batch, Surface as S } from './mesh.ts'
import { createFlatiron, flatironFootprint, flatironPatio, setOldTownDetail } from './flatiron.ts'
import { createSkyline, omitSkyline, skylineFootprints } from './skyline.ts'
import { createCorner, cornerObstacles } from './corner.ts'
import { createBeaver, beaverObstacle, islandKerb } from './refuge.ts'
import { createRetail, retailObstacles } from './retail.ts'
import { createCivic, civicFootprints, omitCivic, clipCivic } from './civic.ts'
import { createMarket, marketFootprints, omitMarket } from './market.ts'
import { createBerczy, berczyObstacles } from './berczy.ts'
import { createHarbour, harbourFootprints, omitHarbour } from './harbour.ts'
import { fixtures } from './fixtures.ts'
import { createFinancial, financialFootprints } from './financial.ts'
import { createWellington, omitWellington, wellingtonFootprints } from './wellington.ts'
import { createEast, omitEast, eastFootprints } from './east.ts'
import { createAquarium, omitAquarium, aquariumFootprints } from './aquarium.ts'
import { createBremner, bremnerFootprints } from './bremner.ts'
import { createForecourt, forecourtObstacles } from './forecourt.ts'
import { createQueenBridge } from './queen.ts'
import { createSankofa } from './sankofa.ts'
import { arcade, soffitHeight } from './arcade.ts'
import { createEsplanade, esplanadeObstacles } from './esplanade.ts'
import { createFront } from './front.ts'
import { atmosphere } from './air.ts'
import { oldTown, bankCrown } from './identity.ts'
import type { SolarClock } from './day.ts'
import type { Surfaces } from './surfaces.ts'
import type { Bay, Uses } from './shops.ts'

type Plan = {
  x: number
  z: number
  r: number[]
  height: number
  style: number
  steps: number
  ground: number
  tint: number
  stores?: Map<number, Bay[]>
  streets: Set<number>
  module: number
  arcade?: ReturnType<typeof arcade>
}
const brick = [0xffeed8, 0xf5eddf, 0xf2d4c6, 0xe8b8a1, 0xdbb7a6, 0xfaf9ec]
const office = [0xf2f7ff, 0xb3cfee, 0xefe6db, 0xb1b8c4, 0xdcedee, 0xd0c1b6]
// A small occupancy grid lets each face look out towards the road. Empty
// courtyard edges don't acquire entrance doors, retail windows or awnings.
function roadGrid(city: City) {
  const cells = new Set<number>()
  const key = (x: number, z: number) => Math.floor(x / 7) + 4096 * Math.floor(z / 7)
  for (const [, kind, , line] of city.roads) {
    if (kind !== 'minor' && kind !== 'major' && kind !== 'local') continue
    for (let j = 2; j < line.length; j += 2) {
      const a = line[j - 2],
        b = line[j - 1],
        dx = line[j] - a,
        dz = line[j + 1] - b
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 3))
      for (let k = 0; k <= n; k++) cells.add(key(a + (dx * k) / n, b + (dz * k) / n))
    }
  }
  return (x: number, z: number) => cells.has(key(x, z))
}
function plan(r: number[], height: number, uses: Uses, road: ReturnType<typeof roadGrid>): Plan {
  const { x, z } = extent(r)
  const rng = random(x * 73 + z * 17)
  const old = x > -330 && x < 640 && z > -395 && z < 305
  let style: number =
    height > 35
      ? rng() > 0.3
        ? S.glass
        : S.steel
      : old
        ? rng() > 0.22
          ? S.warehouse
          : S.heritage
        : rng() > 0.64
          ? S.warehouse
          : S.heritage
  if (x > -127 && x < 45 && z > -80 && z < 128 && height < 32) style = S.warehouse
  if (x > -130 && x < -70 && z < 20 && z > -55) style = 23
  else if (height > 21 && height < 56 && rng() > 0.53) style = rng() > 0.52 ? 23 : 24
  else if (height >= 56 && rng() > 0.53) style = rng() > 0.4 ? 26 : 25
  const td =
    height > 65 &&
    [
      [-705, 107],
      [-630, 148],
      [-564, 120],
      [-644, 248],
    ].some(([a, b]) => Math.hypot(a - x, b - z) < 19)
  if (td) style = S.steel
  if (Math.hypot(x + 681, z - 9) < 20 && height > 205) style = 25
  const ground = Math.min(4.6, height * 0.49)
  const steps = Math.max(1, Math.round((height - ground) / (style > 6 ? 3.39 : 3.65)))
  const tint = td ? 0x777e88 : (style > 6 ? office : brick)[Math.floor(rng() * 6)]
  const module = td ? 2.92 : style === 25 ? 2.69 : style > 6 ? 3.06 + 1.32 * rng() : 3.03 + 0.53 * rng()
  const streets = new Set<number>()
  const side = extent(r).area < 0 ? 1 : -1
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const a = r[j],
      b = r[j + 1],
      dx = r[i] - a,
      dz = r[i + 1] - b
    const len = Math.hypot(dx, dz)
    if (len < 4.6 || height < 5.4) continue
    for (let d = 4; d <= 23; d += 4.6)
      if (road(a + dx * 0.5 - (dz * side * d) / len, b + dz * 0.5 + (dx * side * d) / len)) {
        streets.add(j)
        break
      }
  }
  return {
    r,
    x,
    z,
    height,
    style,
    steps,
    ground,
    tint,
    streets,
    stores: uses.get(r),
    module,
    arcade: arcade(height, r),
  }
}
function faces(b: Batch, p: Plan, trim: boolean) {
  const { r, height: h, style: k, steps, ground: y, tint } = p
  if (Math.hypot(p.x + 68.2, p.z - 10.15) < 1 && h < 9) return
  if (trim && Math.hypot(p.x + 50.85, p.z - 110.5) < 1 && h < 18) return
  if (trim && (Math.hypot(p.x - 49.15, p.z - 57.6) < 0.3 || Math.hypot(p.x - 54, p.z - 61.8) < 0.3)) return
  if (trim && p.x > -130 && p.x < -81 && p.z > 98 && p.z < 145 && h < 21) return
  const rng = random(p.x + 93 * p.z)
  const modern = k >= 7 && k !== 23
  const area = extent(r).area
  if (!trim) b.floor([r], h, modern ? 0x96918a : 0x7d7874, S.concrete, 11)
  const cut = p.arcade
  if (!trim && cut && h === 20.5) {
    b.floor([cut.ceiling], soffitHeight, 0xb4aaa1, S.concrete, 4, true)
    const q = cut.path
    for (const k of [0, q.length - 4])
      b.wall(q[k], q[k + 1], q[k + 2], q[k + 3], -0.18, soffitHeight, 0xb4a098, S.stone)
  }
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const from = area < 0 ? j : i,
      to = area < 0 ? i : j
    const a = r[from],
      z = r[from + 1],
      c = r[to],
      d = r[to + 1]
    const len = Math.hypot(c - a, d - z)
    if (len < 0.04) continue
    const bays = Math.max(1, Math.round(len / p.module))
    if (cut && j >= cut.start && j < cut.end) {
      if (!trim)
        b.wall(
          a,
          z,
          c,
          d,
          soffitHeight,
          h,
          0xe6b8a5,
          len > 1.95 ? S.warehouse : S.brick,
          bays / 3,
          steps / 3,
        )
      continue
    }
    if (cut && j === cut.start - 2) {
      if (!trim) {
        b.wall(a, z, c, d, -0.18, 4.5, 0xd69c82, S.brick, len / 3.9, 1)
        b.wall(a, z, c, d, 4.5, h, 0xefbdab, S.warehouse, bays / 3, steps / 3)
      }
      continue
    }
    const glazing = len > 1.95 && h > 5.4
    const tenants = p.stores?.get(j)
    const frontage = glazing && (tenants !== undefined || p.streets.has(j))
    if (!trim) {
      if (frontage) {
        const ground = (start: number, end: number, surface: number, color: number, commercial = false) => {
          const w = end - start
          if (w < 0.0005) return
          b.wall(
            a + ((c - a) * start) / len,
            z + ((d - z) * start) / len,
            a + ((c - a) * end) / len,
            z + ((d - z) * end) / len,
            -0.18,
            y,
            color,
            surface,
            commercial ? 1 : Math.max(1, Math.round(w / (modern ? 2.32 : 3.12))),
            1,
          )
        }
        const base = modern ? S.vestibule : S.masonry
        let cursor = 0
        if (tenants)
          for (const unit of tenants) {
            ground(cursor, unit.start, base, tint)
            ground(unit.start, unit.end, unit.tile, 0xffffff, true)
            cursor = unit.end
          }
        ground(cursor, len, base, tint)
      }
      if (glazing)
        b.wall(
          a,
          z,
          c,
          d,
          frontage ? y : -0.18,
          h,
          tint,
          k,
          bays / 3,
          steps / 3,
          Math.floor(rng() * 3) / 3,
          0,
        )
      else
        b.wall(
          a,
          z,
          c,
          d,
          -0.18,
          h,
          modern ? 0xa6abae : 0xd1b7a1,
          modern || k === 6 ? S.stone : S.brick,
          len / 4.5,
          h / 4.5,
        )
      continue
    }
    if (!glazing || len < 3.6 || (Math.hypot(p.x + 1, p.z - 96) < 2 && (z < 55 || d < 55))) continue
    const theta = Math.atan2(d - z, c - a),
      dx = (c - a) / len,
      dz = (d - z) / len
    const part = (u: number, Y: number, v: number, w: number, H: number, D: number, col: number, s = 0) => {
      b.box(a + dx * u - dz * v, Y, z + dz * u + dx * v, w, H, D, col, s, theta)
    }
    const stone = k === 5 ? 0xbe9d85 : modern ? 0x6f767a : 0xc9b79c
    part(len / 2, h - 0.08, 0, len + 0.15, 0.29, 0.5, stone)
    if (!modern) part(len / 2, h - 0.39, 0, len + 0.08, 0.14, 0.36, 0x695444)
    if (!frontage) continue
    part(len / 2, y + 0.09, 0.042, len + 0.03, 0.27, 0.62, stone)
    part(len / 2, 0.095, 0.052, len, 0.19, 0.3, 0x80746c)
    for (const u of [0, len]) {
      part(u, y / 2, 0, 0.31, y, 0.51, stone)
      part(u, 0.29, 0.0, 0.39, 0.59, 0.6, 0x645e58)
    }
    if (tenants)
      for (const unit of tenants) {
        const u = (unit.start + unit.end) * 0.5
        const w = unit.end - unit.start - 0.27
        if (unit.start > 0.2) part(unit.start, y / 2, 0.032, 0.21, y, 0.36, stone)
        if (!modern && y > 4.06 && rng() > 0.38) {
          const color = [0x44514c, 0x6b3433, 0x353435, 0x263d39][Math.floor(rng() * 4)]
          part(u, 3.46, 0.58, w, 0.1, 1.29, color)
          part(u, 3.32, 1.21, w, 0.28, 0.035, color)
        }
        for (const sign of [-1, 1])
          part(u + sign * w * 0.109, 1.53, 0.06, 0.052, 3.05, 0.11, 0x795944, S.metal)
      }
    if (!modern && h < 40)
      for (let j = 1; j < steps; j++)
        part(len * 0.5, y + (j * (h - y)) / steps, 0.04, len, 0.093, 0.21, stone)
    if (modern && h > 38)
      for (let j = 0; j <= bays; j++)
        part(
          (len * j) / bays,
          (h + y) / 2,
          0.07,
          0.128,
          h - y,
          0.24,
          k === 8 ? 0x302f2e : 0x929a9d,
          S.metal,
        )
  }
}

type Tile = (x: number, z: number) => Batch
function paint(tile: Tile, city: City, paving: Paving) {
  for (const [name, , width, line] of city.roads) {
    if (width < 7.9) continue
    // The Esplanade's single motor lane has a separator beside the cycle
    // track. Its centreline is only a survey axis.
    if (name === 'The Esplanade' && line[0] < 100) continue
    for (let i = 2; i < line.length; i += 2) {
      const a = line[i - 2],
        z = line[i - 1],
        c = line[i],
        d = line[i + 1],
        len = Math.hypot(c - a, d - z)
      if (len < 23) continue
      const b = tile((a + c) / 2, (z + d) / 2)
      const dx = (c - a) / len,
        dz = (d - z) / len
      const trim = width > 10 ? 10 : 7
      const mat = width > 11 ? 0xeeb944 : 0xf7f4df
      const oldFront = Math.abs(z + 0.61 * a - 21) < 6 && a > -202 && a < 140
      if (!oldFront)
        b.strip(a + trim * dx, z + trim * dz, c - trim * dx, d - trim * dz, 0.113, -0.111, mat, S.paint)
      if (width > 11)
        for (let j = trim + 1; j < len - trim - 2; j += 7.5)
          for (const side of [-1, 1]) {
            b.strip(
              a + j * dx,
              z + j * dz,
              a + (j + 2.8) * dx,
              z + (j + 2.8) * dz,
              0.11,
              -0.11,
              0xede9d9,
              S.paint,
              side * 3.22,
            )
          }
    }
  }
  for (const p of paving.streetcar) {
    for (let i = 2; i < p.length; i += 2) {
      const a = p[i - 2],
        z = p[i - 1],
        c = p[i],
        d = p[i + 1]
      const b = tile((a + c) / 2, (z + d) / 2)
      const extension = 0.12 / (Math.hypot(c - a, d - z) || 1)
      const dx = extension * (c - a),
        dz = extension * (d - z)
      for (const v of [-0.747, 0.747]) {
        b.strip(a - dx, z - dz, c + dx, d + dz, 0.173, -0.099, 0x3e3935, S.metal, v)
        b.strip(a - dx, z - dz, c + dx, d + dz, 0.073, -0.092, 0xc7c0b3, S.rail, v + 0.019)
      }
    }
  }
}
function crossing(b: Batch, x: number, z: number, a: number, d: number, w = 3.8) {
  const length = Math.hypot(a - x, d - z),
    dx = (a - x) / length,
    dz = (d - z) / length
  for (const offset of [-1, 1]) b.strip(x, z, a, d, 0.105, -0.103, 0xe5e1cd, S.paint, (offset * w) / 2)
  const stripes = Math.round(length / 1.31)
  for (let j = 0; j < stripes; j++) {
    const dist = ((j + 0.5) * length) / stripes,
      X = x + dist * dx,
      Z = z + dist * dz
    b.strip(
      X - dz * w * 0.495,
      Z + dx * w * 0.495,
      X + dz * w * 0.495,
      Z - dx * w * 0.495,
      0.55,
      -0.102,
      0xe5e0cc,
      S.paint,
    )
  }
}
function crosswalks(tile: Tile, city: City) {
  const b = tile(-50, 33)
  // White painted taper at the cutaway tip of the crossing refuge.
  const gore = (x: number, z: number, u: number, v: number, w: number) =>
    b.strip(x, z, u, v, w, -0.101, 0xe8e5da, S.paint)
  gore(-39.64, 32.76, -37.57, 40.35, 0.088)
  gore(-37.57, 40.35, -29.62, 36.13, 0.112)
  gore(-38.61, 36.41, -36.32, 38.18, 0.58)
  gore(-38.61, 36.41, -37.79, 40.28, 0.107)
  gore(-37.46, 40.21, -35.28, 40.58, 0.51)
  crossing(b, -61.8, 49.5, -54.1, 61.9)
  crossing(b, -60.5, 22.5, -56.3, 37.7)
  crossing(b, -29.6, 34.3, -23.9, 42.8)
  crossing(b, -33, 15.1, -29.9, 26.9)
  crossing(b, -41, 66.9, -32.6, 63.9)
  crossing(b, -59.3, 13.1, -46.5, 9.2)
  const ends = new Map<string, number>()
  for (const [, , w, r] of city.roads) {
    if (w < 8) continue
    for (const i of [0, r.length - 2]) {
      const k = `${r[i]},${r[i + 1]}`
      ends.set(k, (ends.get(k) ?? 0) + 1)
    }
  }
  for (const [, kind, w, r] of city.roads) {
    if (w < 8 || kind === 'highway') continue
    for (const [i, j] of [
      [0, 2],
      [r.length - 2, r.length - 4],
    ]) {
      const a = r[i],
        d = r[i + 1],
        len = Math.hypot(r[j] - a, r[j + 1] - d)
      if (Math.hypot(a + 2.5, d - 177.1) < 0.5) continue
      if (Math.hypot(a + 47, d - 34) < 52 || len < 28 || (ends.get(`${a},${d}`) ?? 0) < 3) continue
      const dx = (r[j] - a) / len,
        dz = (r[j + 1] - d) / len
      const x = a + dx * 10,
        z = d + dz * 10,
        s = w * 0.45
      crossing(tile(x, z), x - dz * s, z + dx * s, x + dz * s, z - dx * s, 3.2)
    }
  }
}

function batches(cell: number) {
  const store = new Map<number, Batch>()
  function tile(x: number, z: number) {
    const k = Math.floor(x / cell) + 4096 * Math.floor(z / cell)
    let b = store.get(k)
    if (!b) {
      b = new Batch()
      store.set(k, b)
    }
    return b
  }
  return { store, tile }
}
export function baseGround(base: Batch) {
  // One kilometre-scale triangle can win the depth test against the road
  // above it at grazing angles on mobile GPUs. Keep UVs continuous in metres.
  const side = 128,
    y = -0.165
  for (let x = -3600; x < 2600; x += side)
    for (let z = -3400; z < 2300; z += side) {
      base.quad(
        [x, y, z],
        [x + side, y, z],
        [x + side, y, z - side],
        [x, y, z - side],
        0xaaa49f,
        S.concrete,
        side / 6,
        side / 6,
        x / 6,
        -z / 6,
      )
    }
}
function streets(city: City, paving: Paving, state: Surfaces, root: T.Group) {
  const { store, tile } = batches(470)
  const base = new Batch()
  baseGround(base)
  for (const ring of city.water) base.floor([ring], -0.133, 0x26434f, S.water)
  for (const ring of city.parks) base.floor([ring], -0.129, 0x728040, S.turf)
  for (const [, kind, w, r] of city.roads) {
    if (kind !== 'path' && kind !== 'rail' && kind !== 'lane') continue
    const b = tile(r[0], r[1])
    for (let i = 2; i < r.length; i += 2) {
      b.strip(
        r[i - 2],
        r[i - 1],
        r[i],
        r[i + 1],
        w,
        -0.117,
        kind === 'rail' ? 0x726860 : 0xd6c6b9,
        kind === 'path' ? S.concrete : S.asphalt,
      )
    }
  }
  for (const poly of paving.roads) tile(poly[0][0], poly[0][1]).floor(poly, -0.12, 0xffffff, S.asphalt, 5.4)
  for (const poly of paving.sidewalks) {
    const b = tile(poly[0][0], poly[0][1])
    b.floor(poly, 0, 0xeee9e4, S.concrete, 4.05)
    for (const r of poly)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        b.wall(r[j], r[j + 1], r[i], r[i + 1], -0.18, 0, 0x948b7b)
      }
  }
  islandKerb(tile(-34, 33))
  const ground = base.mesh(state.material)
  ground.renderOrder = 2
  root.add(ground)
  const tiles = []
  for (const b of store.values()) {
    const m = b.mesh(state.material)
    root.add(m)
    tiles.push(m)
  }
  const lines = batches(248)
  paint(lines.tile, city, paving)
  crosswalks(lines.tile, city)
  const markings = Array.from(lines.store.values(), (b) => b.mesh(state.material))
  root.add(...markings)
  return { tiles, markings }
}

export function createDistrict(city: City, paving: Paving, state: Surfaces, clock: SolarClock, uses: Uses) {
  const root = new T.Group()
  const airEffects = atmosphere(state)
  root.add(airEffects.group)
  const walk = new Walkable(city.bounds)
  const hero = createFlatiron(state.uniforms.uStreet.value),
    corner = createCorner()
  const wraps = oldTown(),
    crown = bankCrown(state.material)
  state.shadeModel(wraps)
  root.add(wraps, crown)
  const retail = createRetail(state.uniforms.uRetail.value, state.uniforms.uStreet.value, state.uniforms)
  state.shadeModel(retail)
  root.add(retail)
  state.shadeModel(hero)
  state.shadeModel(corner)
  const sculpture = createBeaver()
  state.shadeModel(sculpture)
  root.add(sculpture)
  walk.add(beaverObstacle)
  const civic = createCivic(state.material)
  const financial = createFinancial(state.material, () => clock.hour)
  const square = createSankofa(state.material, state.uniforms.uDay)
  root.add(financial, square)
  const wellington = createWellington(state.material)
  const east = createEast(state.material)
  state.shadeModel(east)
  root.add(east)
  for (const poly of eastFootprints) walk.add(poly)
  const aquarium = createAquarium(state.material)
  const gardens = createBremner(state.material, state.foliage)
  const forecourt = createForecourt(state.material)
  const bridge = createQueenBridge(state.material)
  for (const model of [aquarium, gardens, forecourt, bridge]) {
    state.shadeModel(model)
    root.add(model)
  }
  for (const ring of [...aquariumFootprints, ...bremnerFootprints, ...forecourtObstacles]) walk.add(ring)
  const esplanade = createEsplanade(state.material)
  state.shadeModel(esplanade)
  root.add(esplanade)
  for (const poly of esplanadeObstacles) walk.add(poly)
  const frontage = createFront(state.material)
  state.shadeModel(frontage)
  root.add(frontage)
  state.shadeModel(wellington)
  root.add(wellington)
  for (const poly of wellingtonFootprints) walk.add(poly)
  const market = createMarket(state.material)
  const park = createBerczy(state.material)
  const harbour = createHarbour(state.material)
  state.shadeModel(harbour)
  root.add(harbour)
  for (const poly of harbourFootprints) walk.add(poly)
  state.shadeModel(park)
  root.add(park)
  for (const poly of berczyObstacles) walk.add(poly)
  state.shadeModel(market)
  root.add(market)
  state.shadeModel(civic)
  const skyline = createSkyline(state.material)
  root.add(hero, corner, skyline, civic)
  const shell = flatironFootprint.flat()
  for (const poly of [
    shell,
    flatironPatio.flat(),
    ...cornerObstacles,
    ...retailObstacles,
    ...skylineFootprints,
    ...civicFootprints,
    ...marketFootprints,
    ...financialFootprints,
    ...city.water,
  ])
    walk.add(poly)
  const { tiles, markings } = streets(city, paving, state, root)
  const high = batches(545)
  const spires = new Batch()
  const blocks = new Map<number, { x: number; z: number; b: Batch; plans: Plan[] }>()
  const cell = 230
  const road = roadGrid(city)
  for (const [h, raw] of city.buildings) {
    const r = clipCivic(h, raw)
    const { x, z } = extent(r)
    if (
      omitWellington(x, z, h) ||
      omitEast(x, z, h) ||
      omitAquarium(x, z, h) ||
      omitCivic(x, z, h) ||
      omitMarket(x, z, h) ||
      omitHarbour(x, z, h) ||
      omitSkyline(x, z, h) ||
      inside(shell, x, z, 1.6)
    )
      continue
    const a = Math.floor(x / cell),
      d = Math.floor(z / cell),
      id = a + d * 4096
    let chunk = blocks.get(id)
    if (!chunk) {
      chunk = { x: (a + 0.5) * cell, z: (d + 0.5) * cell, b: new Batch(), plans: [] }
      blocks.set(id, chunk)
    }
    const p = plan(r, h, uses, road)
    walk.add(p.arcade?.footprint ?? r)
    faces(h > 148 ? spires : h > 68 ? high.tile(x, z) : chunk.b, p, false)
    chunk.plans.push(p)
  }
  const towers = Array.from(high.store.values(), (b) => b.mesh(state.material, true))
  root.add(spires.mesh(state.material, true), ...towers)
  const chunks = [...blocks.values()].map(({ x, z, b, plans }) => {
    const mesh = b.mesh(state.material, true)
    root.add(mesh)
    return { x, z, mesh, plans }
  })
  blocks.clear()
  let detail: T.Mesh | undefined, lighting: T.Mesh | undefined
  let lx = Infinity,
    lz = Infinity,
    ly = Infinity,
    lastRadius = 0,
    previousLow = false
  let building: Generator<void> | undefined
  function* streetDetail(
    plans: Plan[],
    x: number,
    z: number,
    radius: number,
    low: boolean,
  ): Generator<void> {
    const nearby = new Batch(),
      bulbs: number[] = []
    for (const p of plans) {
      faces(nearby, p, true)
      yield
    }
    const poles = yield* fixtures(paving, city.roads, x, z, radius, low, bulbs)
    yield
    const trim = nearby.mesh(state.material, true)
    yield
    const hardware = poles.mesh(state.material, true)
    for (const obj of [detail, lighting]) {
      if (obj) {
        root.remove(obj)
        obj.geometry.dispose()
      }
    }
    detail = trim
    lighting = hardware
    airEffects.positions(bulbs)
    root.add(detail, lighting)
    yield
    state.relight(x, z, true)
  }
  function advance(timeLimit: number) {
    if (!building) return
    const expiry = performance.now() + timeLimit
    do {
      if (building.next().done) {
        building = undefined
        break
      }
    } while (performance.now() < expiry)
  }
  function showWithin(meshes: T.Mesh[], x: number, z: number, range: number) {
    for (const mesh of meshes) {
      const sphere = mesh.geometry.boundingSphere
      if (sphere)
        mesh.visible =
          range > 0 && Math.hypot(sphere.center.x - x, sphere.center.z - z) < sphere.radius + range
    }
  }
  function update(x: number, z: number, height: number, low: boolean) {
    airEffects.update(x, z, height, low)
    // Trim subpixel rails, reveals and awning slats before the stereo draw.
    // Evaluate independently of the larger city streaming cells so fine
    // fittings return as soon as the viewer walks up to a frontage.
    const range = Math.hypot(x + 77, z - 45, height)
    const toFront = Math.hypot(x + 101, z - 99, height)
    const toArcade = Math.hypot(x + 92, z - 13, height)
    const toEast = Math.hypot(x - 13, z + 6, height)
    setOldTownDetail(hero, range < (low ? 32 : 135), low && range > 42)
    setOldTownDetail(retail, range < (low ? 44 : 135), low && range > 79)
    setOldTownDetail(corner, range < (low ? 39 : 115), low && range > 69, 0.025)
    setOldTownDetail(frontage, toFront < (low ? 38 : 156), low && toFront > 67, 0.084)
    setOldTownDetail(wellington, toArcade < (low ? 35 : 160), low && toArcade > 58, 0.064)
    setOldTownDetail(east, toEast < (low ? 39 : 165), low && toEast > 57, 0.06)
    const air = height > 52
    const radius = air ? 0 : low ? 83 : 149
    const moved = Math.hypot(x - lx, z - lz)
    if (
      radius === lastRadius &&
      low === previousLow &&
      moved < (air ? 92 : 26) &&
      Math.abs(ly - height) < 36
    ) {
      advance(low ? 1.4 : 3)
      return
    }
    const stream = moved < 52 && radius === lastRadius
    building = undefined
    lx = x
    lz = z
    ly = height
    lastRadius = radius
    previousLow = low
    const nearby: Plan[] = []
    for (const chunk of chunks) {
      const range = Math.hypot(chunk.x - x, chunk.z - z)
      chunk.mesh.visible = range < (low ? 520 : 910) + Math.min(height * 2, 1450)
      if (range > radius + 202 || !radius) continue
      for (const p of chunk.plans) if (Math.hypot(x - p.x, z - p.z) < radius * 0.76) nearby.push(p)
    }
    showWithin(tiles, x, z, (low ? 258 : 560) + height * 2)
    showWithin(towers, x, z, (low ? 823 : 1600) + height * 3)
    showWithin(markings, x, z, height >= 260 ? 0 : low ? 130 : 330)
    const toHero = Math.hypot(x + 77, z - 45)
    hero.visible = toHero < (low ? 540 : 920) + height * 2
    retail.visible = toHero < (low ? 156 : 320)
    corner.visible = toHero < (low ? 135 : 230)
    sculpture.visible = Math.hypot(x + 36.77, z - 34.76, height) < (low ? 49 : 81)
    wraps.visible = corner.visible
    park.visible = Math.hypot(x + 156, z - 96) < (low ? 123 : 314)
    financial.visible = Math.hypot(x + 565.7, z - 22.5) < (low ? 231 : 394)
    square.visible = Math.hypot(x - square.position.x, z - square.position.z, height) < (low ? 320 : 540)
    frontage.visible = Math.hypot(x + 101, z - 99) < (low ? 150 : 300)
    wellington.visible = Math.hypot(x + 90, z + 4) < (low ? 540 : 920) + height * 2
    east.visible = Math.hypot(x - 22, z) < (low ? 420 : 850) + height * 2
    aquarium.visible = Math.hypot(x + 1045, z - 710) < (low ? 405 : 860) + height * 2
    gardens.visible = Math.hypot(x + 1000, z - 749, height) < (low ? 152 : 226)
    forecourt.visible = gardens.visible
    bridge.visible = Math.hypot(x - bridge.position.x, z - bridge.position.z, height) < (low ? 235 : 420)
    esplanade.visible = Math.hypot(x - 28, z - 165, height) < (low ? 82 : 125)
    market.visible = Math.hypot(x - 122, z + 31) < (low ? 520 : 915) + height * 2
    // The coarse shells preserve landmark silhouettes at altitude. The roof
    // of the stadium is occluded at eye height across the Financial District.
    for (const site of civic.children) {
      site.visible = Math.hypot(site.position.x - x, site.position.z - z) < (low ? 614 : 1120) + height * 2
      if (site instanceof T.LOD) site.levels[1].distance = low ? 245 : 440
    }
    const southMarket = market.children[0]
    if (southMarket instanceof T.LOD) southMarket.levels[1].distance = low ? 132 : 310
    skyline.children[1].visible = !low || Math.hypot(x + 1282, z - 807) < 960 + height * 3
    if (radius) {
      building = streetDetail(nearby, x, z, radius, low)
      // Keep the previous block while walking. Arrive at a map stop fully built.
      if (!stream) advance(Infinity)
    } else {
      for (const obj of [detail, lighting]) {
        if (obj) {
          root.remove(obj)
          obj.geometry.dispose()
        }
      }
      detail = lighting = undefined
      state.relight(x, z, true)
    }
  }
  return { root, walk, update, signals: () => lighting?.geometry }
}
