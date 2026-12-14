import { readFileSync, writeFileSync } from 'node:fs'
import { distanceToSegment, extent, inside } from '../src/geo.ts'
import { authoredRoutes, lane } from '../src/traffic.ts'
import { parkedCars, cycleReservations } from '../src/transit.ts'

// Build a small spatial index once from surveyed road polygons. Track
// reservations, cycle separators, existing vehicles and custom lanes
// exclude strips of asphalt even when they lie on a nominal centreline.
function streetGrid(city, paving, parked, cycling) {
  const cells = new Map()
  const tile = (n) => Math.floor(n / 32)
  const at = (x, z) => cells.get(tile(x) + tile(z) * 4096)
  function cover(x, z, a, b, pad, write) {
    for (let u = tile(Math.min(x, a) - pad); u <= tile(Math.max(x, a) + pad); u++)
      for (let v = tile(Math.min(z, b) - pad); v <= tile(Math.max(z, b) + pad); v++) {
        const k = u + v * 4096
        let cell = cells.get(k)
        if (!cell) {
          cell = { road: [], solid: [], lines: [], signal: [] }
          cells.set(k, cell)
        }
        write(cell)
      }
  }
  function block(path, margin) {
    for (let i = 2; i < path.length; i += 2) {
      const s = [path[i - 2], path[i - 1], path[i], path[i + 1], margin]
      cover(...s, (c) => c.lines.push(s))
    }
  }
  for (const r of paving.roads) {
    const { left, top, right, bottom } = extent(r[0])
    cover(left, top, right, bottom, 0, (c) => c.road.push(r))
  }
  function solid(r) {
    const { left, top, right, bottom } = extent(r)
    cover(left, top, right, bottom, 0, (c) => c.solid.push(r))
  }
  for (const r of city.water) solid(r)
  for (const [, r] of city.buildings) solid(r)
  for (const p of paving.streetcar) block(p, 2.65)
  for (const p of cycling) block(p, 2.42)
  for (const [x, z, type] of paving.poles) {
    block([x, z, x, z], 1.39)
    if (type === 'signal' || type === 'both') cover(x, z, x, z, 20, (c) => c.signal.push([x, z]))
  }
  for (const { x, z, angle } of parked) {
    const a = 1.65 * Math.cos(angle),
      b = 1.65 * Math.sin(angle)
    block([x - a, z - b, x + a, z + b], 2.34)
  }
  const paved = (x, z) => {
    const c = at(x, z)
    return (
      c?.road.some((r) => inside(r[0], x, z) && !r.some((hole, j) => j > 0 && inside(hole, x, z))) &&
      !c.solid.some((r) => inside(r, x, z))
    )
  }
  function open(x, z, nx, nz) {
    const c = at(x, z)
    if (!c || !paved(x, z)) return false
    for (const [a, b, u, v, margin] of c.lines)
      if (distanceToSegment(x, z, a, b, u, v) < margin) return false
    return paved(x + nx, z + nz) && paved(x - nx, z - nz)
  }
  const signal = (x, z) => at(x, z)?.signal.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 19 ** 2)
  return { block, open, signal }
}

// Only use corridors whose direction is known. Each street's individual
// survey records meet at shared intersection nodes, so joining those
// nodes retains the alignment through intermediate crossroads.
function corridors(city) {
  const streets = new Map()
  for (const [name, kind, width, line] of city.roads) {
    if ((kind !== 'major' && kind !== 'minor') || width < 8.2) continue
    if (
      !/^(Bay St|Yonge St|Jarvis St|Parliament St|Sherbourne St|Spadina Ave|University Ave|Bathurst St|Church St|Lower Simcoe St|Front St W|Adelaide St [EW]|Richmond St [EW]|Bloor St [EW]|Shuter St|Wellesley St [EW]|Gerrard St [EW]|Dundas St [EW]|Queen St [EW]|King St [EW]|College St)$/.test(
        name,
      )
    )
      continue
    const paths = streets.get(name) ?? []
    paths.push(line)
    streets.set(name, paths)
  }
  const result = []
  for (const [name, list] of streets) {
    while (list.length) {
      const path = list.pop()?.slice()
      if (!path) break
      for (let i = 0; i < list.length; ) {
        const p = list[i]
        if (p[0] === path.at(-2) && p[1] === path.at(-1)) path.push(...p.slice(2))
        else if (p.at(-2) === path[0] && p.at(-1) === path[1]) path.unshift(...p.slice(0, -2))
        else {
          i++
          continue
        }
        list.splice(i, 1)
        i = 0
      }
      // King, Queen and Dundas carry streetcars on the centre pair.
      const offset = /^(King|Queen|College|Dundas)/.test(name)
        ? 4.56
        : /^(Adelaide|Richmond)/.test(name)
          ? 0.25
          : 1.86
      for (const reverse of [false, true]) {
        const line = reverse
          ? path
              .slice()
              .reverse()
              .map((_, i, arr) => arr[i ^ 1])
          : path
        if (name.startsWith('Adelaide') && line[0] > line[line.length - 2]) continue
        if (name.startsWith('Richmond') && line[0] < line[line.length - 2]) continue
        result.push({ name, line, offset })
      }
    }
  }
  return result
}

// This is a one-time fit to the local street data. Reject a whole lane
// section through any pinch point, then resume only on a sufficiently
// long unobstructed stretch. The renderer still has a single fleet cap.
function cityTraffic(city, paving, parked, cycling, streets) {
  const routes = []
  const grid = streetGrid(city, paving, parked, cycling)
  for (const road of authoredRoutes) grid.block(road.points.flat(), 2.86)
  for (const name of ['litter', 'hydrants', 'rings', 'benches', 'news', 'shelters', 'pillars']) {
    for (const [x, z, a] of streets[name]) {
      const length = name === 'shelters' ? 1.89 : name === 'benches' ? 0.95 : 0.51
      const dx = Math.cos(a) * length,
        dz = Math.sin(a) * length
      grid.block([x - dx, z - dz, x + dx, z + dz], name === 'shelters' ? 2 : 1.43)
    }
  }
  function clear(path) {
    for (let t = -1.95; t <= path.length + 2.25; t += 0.7) {
      const [x, z] = path.sample(t),
        [a, b] = path.sample(t + 1.44)
      const l = Math.hypot(a - x, b - z)
      if (l < 1.31 || !grid.open(x, z, ((z - b) * 1.095) / l, ((a - x) * 1.095) / l)) return false
    }
    return true
  }
  for (const { line, offset, name } of corridors(city)) {
    let points = [],
      stops = [],
      distance = 0,
      lastStop = 0
    function finish() {
      if (distance >= 151 && points.length > 9) {
        // Keep both bumpers inside the verified section at either end.
        const end = points.length - 5
        const kept = [4, ...stops.filter((i) => i > 4 && i < end - 4), end]
        const simple = []
        const compactStops = []
        function simplify(first, last) {
          let pivot = -1,
            worst = 0.068
          for (let i = first + 1; i < last; i++) {
            const d = distanceToSegment(...points[i], ...points[first], ...points[last])
            if (d > worst) {
              pivot = i
              worst = d
            }
          }
          if (pivot === -1) simple.push(points[first].map((v) => Number(v.toFixed(2))))
          else {
            simplify(first, pivot)
            simplify(pivot, last)
          }
        }
        for (let i = 1; i < kept.length; i++) {
          if (kept[i] === kept[i - 1]) continue
          simplify(kept[i - 1], kept[i])
          if (i + 1 < kept.length) compactStops.push(simple.length)
        }
        simple.push(points[end].map((v) => Number(v.toFixed(2))))
        const path = lane(simple, compactStops, 0)
        const section = path.stops
        if (!section.some((s, i) => i && s - section[i - 1] > 418) && clear(path)) {
          routes.push([name, simple.flat(), compactStops])
          grid.block(simple.flat(), 2.73)
        }
      }
      points = []
      stops = []
      distance = lastStop = 0
    }
    for (let i = 2; i < line.length; i += 2) {
      const x = line[i - 2],
        z = line[i - 1],
        a = line[i],
        b = line[i + 1]
      const len = Math.hypot(a - x, b - z)
      if (len < 0.35) continue
      const dx = (a - x) / len,
        dz = (b - z) / len
      const count = Math.ceil(len / 1.25)
      const stop = grid.signal(a, b) ? Math.round(((len - 13) * count) / len) : -1
      for (let j = 0; j <= count; j++) {
        const u = x - dz * offset + (dx * len * j) / count,
          v = z + dx * offset + (dz * len * j) / count
        if (!grid.open(u, v, -dz * 1.18, dx * 1.18)) {
          finish()
          continue
        }
        const last = points[points.length - 1]
        if (last) {
          const d = Math.hypot(last[0] - u, last[1] - v)
          if (d < 0.08) continue
          if (d > 1.72) finish()
          else distance += d
        }
        if (stop === j && distance - lastStop > 86) {
          stops.push(points.length)
          lastStop = distance
        }
        points.push([u, v])
      }
    }
    finish()
  }
  return routes
}

const data = (name) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city = data('city'),
  paving = data('paving'),
  streets = data('streets')
// Cover every parking slot, including the small subset suppressed by
// protected cycling lanes, so alternate renderers can use the same fit.
const parked = parkedCars(city, paving)
const cycling = cycleReservations(streets.cycling)
const fitted = cityTraffic(city, paving, parked, cycling, streets)
writeFileSync(
  new URL('../src/traffic-paths.json', import.meta.url),
  `[\n${fitted.map((row) => `  ${JSON.stringify(row)}`).join(',\n')}\n]\n`,
)
console.log('Fitted', fitted.length, 'additional lanes')
