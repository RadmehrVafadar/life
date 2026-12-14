// One atlas for high-contrast safety plates, street blades and street furniture.
// Map panels are another sheet, each printed with a crop at its own position.
export type Tile = [number, number, number, number]
export function bladeTile(i: number): Tile {
  return [(i % 6) * 340, Math.floor(i / 6) * 52, 340, 52]
}
export function speedTile(limit: number): Tile {
  return [(limit / 10 - 2) * 232, 1480, 232, 304]
}
export function mapTile(i: number): Tile {
  return [(i % 19) * 107, Math.floor(i / 19) * 186, 107, 186]
}
export const panels = {
  bikeSignal: [0, 1984, 76, 60],
  litter: [0, 1800, 240, 180],
  recycling: [240, 1800, 240, 180],
  paper: [480, 1800, 240, 180],
  transit: [720, 1800, 425, 180],
  poster: [1170, 1480, 300, 540],
  theatre: [1475, 1480, 300, 540],
  bike: [1780, 1480, 256, 285],
  nostop: [1780, 1772, 256, 256],
} as const satisfies Record<string, Tile>
