import { extent, type Point } from './geo.ts'
import fitted from './traffic-paths.json' with { type: 'json' }

export interface TrafficPose {
  id: number
  x: number
  z: number
  angle: number
  speed: number
  braking: boolean
  travel: number
  style: number
  scale: number
}

// Coordinates follow the clear part of each actual lane, including the
// asymmetrical islands at Front and Church. Stop markers are the centres
// of the leading cars, set back from crosswalks to allow for their bonnets.
export function lane(
  points: Point[],
  stopIndices: number[],
  seed: number,
  northbound = false,
  count = 3,
  scale = 1,
) {
  const distances = [0]
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1]
    distances.push(distances[i - 1] + Math.hypot(points[i][0] - x, points[i][1] - z))
  }
  const length = distances[distances.length - 1]
  const stops = [-68, ...stopIndices.map((i) => distances[i]), length + 68]
  function sample(s: number): Point {
    let i = 1
    while (i + 1 < points.length && distances[i] < s) i++
    const [x, z] = points[i - 1],
      [a, b] = points[i]
    const f = (s - distances[i - 1]) / (distances[i] - distances[i - 1])
    return [x + (a - x) * f, z + (b - z) * f]
  }
  return { points, bounds: extent(points.flat()), stops, length, sample, seed, northbound, count, scale }
}

export const authoredRoutes = [
  // Eastbound Front, from Scott past St. Lawrence Market.
  lane(
    [
      [-250, 188],
      [-201, 156],
      [-79.4, 73.7],
      [-65.5, 65.2],
      [-41, 50.5],
      [-28, 39.95],
      [-14, 30.75],
      [-1.5, 24.45],
      [90.45, -26.7],
      [135.4, -51.76],
      [148.8, -59.7],
      [174, -71.7],
      [225, -99.2],
      [245, -108.3],
      [283, -125],
    ],
    [3, 9],
    7,
  ),
  // Westbound Front feeds Wellington. Stay south of the TTC rails here.
  lane(
    [
      [280, -127.3],
      [238, -112],
      [158.8, -76.2],
      [143.85, -68.25],
      [85.43, -35.87],
      [0, 11.3],
      [-11, 16.7],
      [-23, 19.64],
      [-38, 24.7],
      [-47.1, 27.5],
      [-108.7, 46],
      [-209.6, 76.8],
      [-260, 92],
    ],
    [2, 7, 11],
    9,
  ),
  // Northbound Church, across Front and Wellington to King.
  lane(
    [
      [20, 239],
      [3.9, 191],
      [-0.58, 176.35],
      [-33.1, 72],
      [-39.6, 47.9],
      [-44.7, 27.1],
      [-68.1, -46.4],
      [-85.3, -104],
      [-91.3, -119.6],
      [-108.2, -179],
      [-122, -225],
    ],
    [1, 3, 7],
    6,
    true,
  ),
  // Downtown curb lanes, with streetcars to the left on King and Queen.
  lane(
    [
      [-800, 97.75],
      [-577.7, 30.9],
      [-564.4, 26.9],
      [-375, -29.5],
      [-347, -37.5],
    ],
    [1],
    2,
  ),
  lane(
    [
      [-1078, -219],
      [-950, -255.2],
      [-940, -258.1],
      [-753, -313.8],
      [-736, -318.75],
      [-604, -356.7],
    ],
    [1, 3],
    7,
  ),
  // Queens Quay's two-way carriageway runs north of the rail reservation.
  lane(
    [
      [-1072, 1105.5],
      [-1020, 1093.5],
      [-990, 1085.9],
      [-914, 1067.4],
      [-901, 1064.2],
      [-780, 1035.075],
    ],
    [3],
    5,
    false,
    2,
  ),
  lane(
    [
      [-780, 1031.52],
      [-892, 1058.5],
      [-903, 1061.45],
      [-992, 1082.45],
      [-1020, 1089.6],
      [-1072, 1102],
    ],
    [1],
    1,
    false,
    2,
  ),
  // Westbound Bremner bends around the railway lands behind the tower.
  lane(
    [
      [-772, 688.1],
      [-867.9, 714.8],
      [-892, 721.6],
      [-903.4, 724.5],
      // Swing clear of the school bus at the aquarium kerb.
      [-1007, 754.86],
      [-1022.5, 759.1],
      [-1035.6, 764],
      [-1060.5, 778.1],
      [-1073.4, 787.95],
      [-1084.9, 797.2],
      [-1094.4, 806],
      [-1131, 847.8],
      [-1148.7, 864.9],
      [-1164, 881.7],
      [-1183, 895.9],
      [-1201, 907.3],
    ],
    [2, 11],
    9,
  ),
  // Compact cars use the narrow lane between the split islands and the
  // hotel lay-bys on Front West before curving round toward Yonge.
  lane(
    [
      [-931, 452.1],
      [-820.8, 421],
      [-757, 402],
      [-743, 398.11],
      [-720, 391.62],
      [-688, 382.08],
      [-668, 376.15],
      [-660, 373.77],
      [-654, 372.06],
      [-637, 367.75],
      [-606, 358.71],
      [-560, 344.9],
      [-525, 334.89],
      [-488, 324.2],
      [-474, 320.2],
      [-400, 301.7],
      [-383, 295.55],
      [-369.3, 288.56],
      [-337.5, 266.5],
      [-318, 247.46],
      [-308, 234.7],
    ],
    [2, 13],
    8,
    false,
    3,
    0.825,
  ),
]

export type Lane = ReturnType<typeof lane>
function streetRoutes(data: [string, number[], number[]][]) {
  const routes = authoredRoutes.slice()
  for (const [, line, stops] of data) {
    const points: Point[] = []
    for (let i = 0; i < line.length; i += 2) points.push([line[i], line[i + 1]])
    const [x, z] = points[0],
      [a, b] = points[points.length - 1]
    const northbound = Math.abs(a - x) < Math.abs(b - z)
    routes.push(lane(points, stops, routes.length * 7, northbound, 2))
  }
  return routes
}

// The mesh and signal code is identical for hand-placed intersection
// approaches and the district-wide clearance pass in tools/traffic.mjs.
export const routes = streetRoutes(fitted as [string, number[], number[]][])

// Same 44 s phases as the signal shader. A convoy crosses one block per
// cycle, arriving on red. Analytic acceleration and braking make the
// animation deterministic when the player teleports or the tab resumes.
export function trafficPoses(
  time: number,
  x: number,
  z: number,
  radius = 145,
  roads: Lane[] = routes,
): TrafficPose[] {
  const result: TrafficPose[] = []
  for (let i = 0; i < roads.length; i++) {
    const road = roads[i]
    const { left, right, top, bottom } = road.bounds
    if (x + radius < left || x - radius > right || z + radius < top || z - radius > bottom) continue
    const elapsed = time + 5 - (road.northbound ? 0 : 22)
    const cycle = Math.floor(elapsed / 44),
      phase = elapsed - 44 * cycle
    for (let k = 0; k + 1 < road.stops.length; k++) {
      const origin = road.stops[k],
        length = road.stops[k + 1] - origin
      const batch = cycle - k
      for (let j = 0; j < road.count; j++) {
        const wait = 0.35 + j * 1.08
        const ramp = 3.55
        const duration = Math.min(42.7 - wait, Math.max(24.8 + j * 3.3 - wait, length / 11.3 + ramp))
        const t = phase - wait
        const vmax = length / (duration - ramp)
        const speed = vmax * Math.max(0, Math.min(1, t / ramp, (duration - t) / ramp))
        const distance =
          t <= 0
            ? 0
            : t < ramp
              ? 0.5 * speed * t
              : t <= duration - ramp
                ? vmax * (t - ramp * 0.5)
                : t < duration
                  ? length - 0.5 * speed * (duration - t)
                  : length
        const travel = origin + distance - j * 7.45
        if (travel < 0 || travel > road.length) continue
        const [a, b] = road.sample(travel)
        if ((a - x) ** 2 + (b - z) ** 2 > radius * radius) continue
        // Set yaw from both axles and soften the lane vertices.
        const [u, v] = road.sample(travel - 1.42),
          [c, d] = road.sample(travel + 1.42)
        result.push({
          id: batch * 16384 + i * 8 + j,
          scale: road.scale,
          style: (((batch * 3 + road.seed + j * 7) % 11) + 11) % 11,
          x: (2 * a + u + c) * 0.25,
          z: (2 * b + v + d) * 0.25,
          angle: Math.atan2(d - v, c - u),
          speed,
          braking: t < 0 || t > duration - ramp,
          travel,
        })
      }
    }
  }
  return result
}
