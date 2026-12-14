// City contours here are roof projections. Two floors cantilever over
// the pavement at 1 Church. The 4.4 m contour locates the recessed doors.
export const soffitHeight = 4.4
export function arcade(height: number, ring: number[]) {
  if (height !== 25.2 && height !== 20.5) return
  const start = height === 25.2 ? 0 : 140
  if (
    ring[start] !== (height === 25.2 ? 29.1 : 27.9) ||
    ring[start + 3] !== (height === 25.2 ? 166 : 165.7) ||
    ring[start + 11] !== 180.8
  )
    return
  const end = start + 10
  const inset = [27.2, 167.3, 15.6, 175.1, 11.3, 180.2]
  const path = [...ring.slice(start, start + 2), ...inset, ...ring.slice(end, end + 2)]
  const footprint = [...ring.slice(0, start), ...path, ...ring.slice(end + 2)]
  const ceiling = [...ring.slice(start, end + 2), 11.3, 180.2, 15.6, 175.1, 27.2, 167.3]
  return { start, end, path, footprint, ceiling }
}
