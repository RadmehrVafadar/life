import type { places } from './geo.ts'

// Map viewpoints sit on the pedestrian approach, facing the attraction.
// Keep the seven-stop controller tour and its reflection probes in their original order.
export const landmarks: (typeof places)[number][] = [
  { label: 'Berczy Park', area: 'Dog Fountain', x: -146.2, z: 91.9, yaw: 250, pitch: 1 },
  { label: 'The Esplanade', area: 'Church Street', x: 27.2, z: 166, yaw: 51, pitch: 0 },
  { label: 'Eaton Centre Bridge', area: 'Queen Street West', x: -519, z: -378.7, yaw: 279, pitch: 15 },
  { label: 'Brookfield Place', area: 'Bay & Front', x: -487, z: 331, yaw: 34, pitch: 47 },
  { label: 'First Canadian Place', area: 'King Street West', x: -649, z: 60, yaw: 332, pitch: 60 },
  { label: "Ripley's Aquarium", area: 'Bremner Boulevard', x: -1084.3, z: 774.7, yaw: 16, pitch: 11 },
  { label: 'Rogers Centre', area: 'Bremner Boulevard', x: -1200, z: 928, yaw: 302, pitch: 25 },
  { label: 'Amsterdam Bridge', area: 'Marina Four', x: -871, z: 1129.2, yaw: 202, pitch: 0 },
  { label: 'Distillery District', area: 'Trinity Street', x: 1097.5, z: -162, yaw: 138, pitch: 6 },
  { label: 'Kensington Market', area: 'Baldwin Street', x: -2207.3, z: -653.5, yaw: 263, pitch: 3 },
  { label: 'Yonge & Dundas', area: 'Sankofa Square', x: -596.4, z: -790.9, yaw: 321, pitch: 19 },
]
