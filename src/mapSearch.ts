import { landmarks } from './destinations.ts'
import { distanceToSegment, nearestStreet, places, type Road, streetLookup } from './geo.ts'
import type { World } from './world.ts'

export type Destination = (typeof places)[number]
export const sights = [...places, ...landmarks]

export function metres(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)} km` : `${Math.round(n)} m`
}

function key(name: string) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\bstreet\b/g, 'st')
    .replace(/\bavenue\b/g, 'ave')
    .replace(/\bboulevard\b/g, 'blvd')
    .replace(/\bwest\b/g, 'w')
    .replace(/\beast\b/g, 'e')
    .replace(/\band\b/g, '')
    .replace(/[^a-z0-9]/g, '')
}

// Choose the closest block of a long street, looking along the centreline.
function block(lines: number[][], x: number, z: number) {
  let best = Infinity
  let result = { x, z, yaw: 0 }
  for (const line of lines) {
    for (let i = 2; i < line.length; i += 2) {
      const a = line[i - 2],
        b = line[i - 1],
        c = line[i],
        d = line[i + 1]
      const dist = distanceToSegment(x, z, a, b, c, d)
      if (dist >= best || (a === c && b === d)) continue
      best = dist
      result = { x: (a + c) / 2, z: (b + d) / 2, yaw: (Math.atan2(c - a, b - d) * 180) / Math.PI }
    }
  }
  return result
}

export function directory(roads: Road[], signs: World['signs']) {
  const streets = new Map<string, number[][]>()
  for (const [name, kind, , line] of roads) {
    if (!['major', 'minor', 'local'].includes(kind) || name.endsWith(' Ramp')) continue
    const group = streets.get(name) ?? []
    group.push(line)
    streets.set(name, group)
  }
  let streetAt: ReturnType<typeof streetLookup>
  const entries = sights.map((place) => ({ place, name: key(place.label), area: key(place.area), shop: false }))
  for (const { name, kind, px, pz, edge } of signs) {
    // Stand outside the same wall that carries the sign, facing the window.
    const x = px - edge.dz * 5,
      z = pz + edge.dx * 5
    let street: string
    entries.push({
      name: key(name),
      area: key(kind),
      shop: true,
      place: {
        label: name,
        x,
        z,
        yaw: (Math.atan2(edge.dz, edge.dx) * 180) / Math.PI,
        pitch: 12,
        // Only look up a branch's street if it actually appears in the results.
        get area() {
          street ??= streetAt ? streetAt(x, z) : nearestStreet(roads, x, z)
          return street
        },
      },
    })
  }
  const names = Array.from(streets, ([label, lines]) => ({ label, name: key(label), lines }))
  return (query: string, x: number, z: number) => {
    const q = key(query)
    if (!q) return []
    const matches: { place: Destination; rank: number; distance: number; shop: boolean }[] = []
    const add = (place: Destination, name: string, shop = false) => {
      const rank = name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3
      matches.push({ place, rank, distance: Math.hypot(place.x - x, place.z - z), shop })
    }
    for (const { place, name, area, shop } of entries) {
      if (name.includes(q) || area.includes(q)) add(place, name, shop)
    }
    for (const { label, name, lines } of names) {
      if (name.includes(q)) add({ label, area: 'Nearest block', ...block(lines, x, z), pitch: 3 }, name)
    }
    const page = matches.sort((a, b) => a.rank - b.rank || a.distance - b.distance).slice(0, 30)
    // A few direct lookups cost less than building the index for a pasted name.
    if (!streetAt && page.filter((m) => m.shop).length >= 12) streetAt = streetLookup(roads)
    return page.map((m) => m.place)
  }
}
