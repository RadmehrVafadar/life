import { Color } from 'three'
import { type Point, random } from './geo.ts'
import type { Activity, Person, Track } from './peoplePaths.ts'

// Match the local survey axes in harbour.ts and civic.ts. These public spaces
// have their own decks and paving and fall outside the City sidewalk polygons.
function frame(x: number, z: number, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return {
    at: (u: number, v: number): Point => [x + c * u - s * v, z + s * u + c * v],
    local: (a: number, b: number): Point => [c * (a - x) + s * (b - z), c * (b - z) - s * (a - x)],
  }
}
const slip = frame(-913.5, 1103.35, Math.atan2(-17.7, 57.8))
const square = frame(-864, -515.5, -0.286)
const union = frame(-598.9, 384.2, Math.PI - 0.286)
// Origin on the south sidewalk. +u follows Bremner east, -v faces the aquarium.
const bremner = frame(-969, 757, Math.atan2(-29.6, 103.4))

// Test the level portions used for foot traffic. Exclude the stepped timber
// terraces, ramps, finger piers, stall interiors, pool and raised coping.
export function isVisitorSurface(x: number, z: number, y: number) {
  if (y === -0.019) {
    // The narrow service apron between the refreshment window and sidewalk.
    const [u, v] = bremner.local(x, z)
    return u > -34.35 && u < -33.2 && v > -26.28 && v < -24.6
  }
  if (y === 0.022) {
    const [u, v] = square.local(x, z)
    return (
      Math.abs(u) < 49 &&
      v > 76 &&
      v < 171 &&
      !(u > -20 && u < 37.4 && v > 128.3 && v < 160.55) &&
      !(u > -18 && u < 10 && v > 125 && v <= 128.3)
    )
  }
  if (y === 0.027) {
    const [a, b] = union.local(x, z)
    if (Math.abs(a) < 24.5 && b > 6 && b < 10.1) return true
    const [u, v] = slip.local(x, z)
    return Math.abs(u) > 30.5 && Math.abs(u) < 34.3 && v > 0 && v < 75
  }
  const [u, v] = slip.local(x, z)
  if (y === 3.96) return Math.abs(u) < 19.4 && Math.abs(v - 78) < 1.45
  return (
    y === 0.025 &&
    Math.abs(u) < 30 &&
    v > -9.25 &&
    v < -0.5 &&
    (v <= -4.86 || Math.abs(u) < 1 || Math.abs(u) > 29.25)
  )
}

export function visitors(
  appearance: (rng: () => number, activity: Activity, variant: number) => Person,
  blocked: (x: number, z: number) => boolean,
  follow: (track: Track, t: number, x: number, z: number, out: Person[]) => void,
) {
  const rng = random(71916)
  const regions: { x: number; z: number; still: Person[]; tracks: Track[] }[] = []
  function site(name: string, origin: typeof slip, center: Point, ground: number) {
    const [x, z] = origin.at(...center)
    const still: Person[] = [],
      tracks: Track[] = []
    regions.push({ x, z, still, tracks })
    function visitor(activity: Activity, variant: number, priority = 1.35) {
      const p = appearance(rng, activity, variant)
      p.party = name
      p.ground = ground
      p.priority = priority
      if (activity === 'queue') p.evening = false
      return p
    }
    function group(
      activity: 'look' | 'talk' | 'queue',
      target: Point,
      ...positions: [number, number, number][]
    ) {
      const [tx, tz] = origin.at(...target)
      const first = still.length
      for (const [u, v, variant] of positions) {
        const [x, z] = origin.at(u, v)
        if (blocked(x, z)) continue
        const p = visitor(activity, variant)
        p.x = x
        p.z = z
        p.angle = Math.atan2(tx - x, tz - z) + (rng() - 0.5) * 0.23
        still.push(p)
      }
      return still[first]
    }
    function walk(a: Point, b: Point, count: number, speed: number, priority = 1, singleFile = false) {
      const [x, z] = origin.at(...a),
        [bx, bz] = origin.at(...b)
      const span = Math.hypot(bx - x, bz - z)
      const dx = (bx - x) / span,
        dz = (bz - z) / span
      // Both streams and their rounded turnarounds must clear the street furniture.
      for (let t = -0.4; t < span + 0.41; t += 0.5)
        for (const w of [-0.4, 0, 0.4]) if (blocked(x + t * dx + w * dz, z + t * dz - w * dx)) return
      const walkers = Array.from({ length: count }, () => visitor('walk', Math.floor(rng() * 6), priority))
      const track = { x, z, dx, dz, span, speed, walkers }
      if (singleFile) for (const p of walkers) tracks.push({ ...track, walkers: [p] })
      else tracks.push(track)
      return walkers
    }
    return { group, walk }
  }

  // The centre and ends of the WaveDeck are level access routes to the rail.
  const deck = site('Simcoe WaveDeck', slip, [0, -5], 0.025)
  deck.group('look', [3, 78], [-0.88, -1.29, 5], [0.06, -1.46, 4])
  deck.group('look', [-12, 29], [29.53, -1.3, 2], [29.58, -2.43, 1])
  deck.group('look', [16, 31], [-29.59, -1.61, 0])
  deck.group('talk', [-9.57, -5.63], [-10.17, -5.7, 4], [-9.04, -5.52, 2])
  deck.group('talk', [14.32, -8.53], [13.66, -8.42, 0], [14.52, -8.97, 5], [14.92, -8.04, 4])
  deck.walk([-26, -6.94], [26, -6.94], 8, 1.12)

  // Separate routes keep the steep bridge approaches and quay steps clear.
  const quay = site('Simcoe Slip', slip, [0, 36], 0.027)
  quay.walk([-32.49, 2.8], [-32.49, 66.5], 5, 1.22)
  quay.walk([33.82, 1.25], [33.82, 72.4], 6, 1.34)
  quay.group('look', [-11, 31], [31.36, 12.8, 4], [31.56, 13.81, 5])
  const bridge = site('Amsterdam Bridge', slip, [0, 78], 3.96)
  // The open sightline over the water is 85 m. Rank the five moving
  // silhouettes like walkers 40 m away so Queens Quay cannot crowd them out.
  bridge.walk([-17.5, 78], [17.5, 78], 5, 1.16, 13)
  bridge.group('look', [0, 0], [-8.23, 76.97, 4], [-7.27, 76.9, 1])
  bridge.group('look', [18, 122], [9.34, 79.16, 5])

  // Leave the Queen Street entrance open, with small groups watching the
  // TORONTO sign from the south bank and others posing on the north side.
  const hall = site('Nathan Phillips Square', square, [0, 124], 0.022)
  hall.group(
    'look',
    [-4, 126.7],
    [-6.49, 161.42, 2],
    [-5.51, 161.32, 4],
    [4.36, 161.52, 5],
    [5.33, 161.93, 1],
  )
  hall.group('look', [0, 61], [16.6, 161.8, 0], [17.55, 161.63, 4])
  hall.group('talk', [-21.28, 149.29], [-20.71, 149.66, 4], [-21.9, 149.58, 5], [-21.21, 148.68, 2])
  hall.group('look', [-9.46, 117.24], [-11.5, 124.54, 5], [-10.53, 124.7, 1])
  hall.group('look', [-11, 124.7], [-9.46, 117.24, 3])
  hall.walk([-41, 164.85], [40, 164.85], 8, 1.18)
  hall.walk([-24.5, 84], [-24.5, 160.4], 6, 1.31)
  hall.walk([45.1, 98], [45.1, 164], 5, 1.41)
  hall.walk([-21.2, 110], [34.1, 110], 5, 1.07)

  // Union Summer food stalls have two service windows each. Lead each line
  // to a register, away from the central uprights and the row of planters.
  const station = site('Union Station', union, [0, 8], 0.027)
  station.group('queue', [10.79, 5.47], [10.83, 6.47, 4], [11.04, 7.53, 3], [10.8, 8.42, 5])
  station.group('queue', [-17.27, 5.47], [-17.17, 6.48, 2], [-17.39, 7.56, 0])
  station.group('talk', [-1.67, 7.3], [-2.31, 7.33, 4], [-1.06, 7.12, 2])
  station.walk([-23.3, 9.25], [-5.61, 9.25], 3, 1.09)
  station.walk([-0.35, 9.52], [23.2, 9.52], 4, 1.25)

  // The August 2026 reference shows a group in chartreuse shirts walking
  // west along the inner edge of the sidewalk and a queue at the trailer.
  const north = site('Aquarium', bremner, [-24, -22], 0)
  const serviceWindow: Point = [-33.8, -26.89]
  const apron = site('Aquarium', bremner, serviceWindow, -0.019)
  apron.group('queue', serviceWindow, [-33.84, -26.02, 4], [-33.67, -25.06, 1])
  north.group(
    'queue',
    serviceWindow,
    [-33.84, -24, 0],
    [-33.42, -22.97, 3],
    [-33.68, -21.83, 5],
    [-34.14, -20.64, 2],
    [-34.22, -19.51, 1],
  )
  north.group('talk', [-52.4, -19.3], [-51.7, -19, 4], [-52.75, -18.81, 3], [-52.47, -19.98, 0])
  north.group('talk', [-10.13, -19.4], [-10.65, -19.2, 5], [-9.67, -18.9, 0], [-10.1, -20.25, 2])
  const attendant = north.group('look', serviceWindow, [6.82, -19.4, 0])
  if (attendant) new Color(0xff6027).toArray(attendant.colors, 8)
  const trip = north.walk([-31.08, -23.24], [2.1, -23.24], 9, 1.08, 1.45, true) ?? []
  for (const [i, p] of trip.entries()) {
    // Each member has the same circuit and pace. Stagger the start phases
    // so the group stays together on both legs, including the rounded turns.
    p.phase = 4.06 + i * 0.261 + rng() * 0.062
    if (i === 0 || i === trip.length - 1) continue
    p.variant = i % 3 === 0 ? 5 : 1
    p.scale = 0.789 + rng() * 0.083
    new Color(i % 2 ? 0xd7fb33 : 0xc2f52e).toArray(p.colors, 8)
  }
  // Split the two opposing walks on either side of the landing and bike ring.
  const south = site('Bremner', bremner, [0, 0], 0)
  south.walk([-5, 1.15], [-43.5, 1.15], 6, 1.29)
  south.walk([5.75, 2], [28.1, 2], 4, 1.07)
  south.group('look', [-122.61, -98.55], [-9.76, -1.66, 5], [-8.83, -1.46, 1])
  south.group('talk', [-16.14, -1.89], [-15.6, -1.63, 3], [-16.62, -1.58, 4], [-16.14, -2.48, 2])

  const park = site('Roundhouse Park', bremner, [-14, 73], 0)
  park.walk([-16.1, 58], [-16.1, 86.54], 4, 1.03)
  park.group('talk', [-10.26, 78.61], [-10.9, 79, 5], [-9.75, 78.9, 4], [-10.1, 77.9, 2])

  return (t: number, x: number, z: number, out: Person[]) => {
    for (const region of regions) {
      if ((x - region.x) ** 2 + (z - region.z) ** 2 > 176 ** 2) continue
      for (const p of region.still) {
        p.dist = (p.x - x) ** 2 + (p.z - z) ** 2
        out.push(p)
      }
      for (const track of region.tracks) follow(track, t, x, z, out)
    }
  }
}
