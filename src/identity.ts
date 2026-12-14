import * as T from 'three'
import { Batch, type Vec } from './mesh.ts'
import { context2D } from './dom.ts'

// Lettering on the burgundy pole sleeves and the sign facing Church Street.
const wraps = [
  [-58.1, 40.4],
  [-62.6, 38.4],
  [-62.9, 22.5],
  [-60.1, 12.9],
  [-36.7, 14.2],
  [-45.9, 9.3],
  [-38.5, 33.5],
  [-28.6, 33.9],
  [-53.2, 62],
  [-43, 64.5],
  [-32.7, 57.5],
  [-25.8, 45.2],
]

function surface(b: Batch, canvas: HTMLCanvasElement, emission: number) {
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mat = new T.MeshStandardMaterial({ map, emissive: emission, emissiveMap: map, roughness: 0.57 })
  const mesh = b.mesh(mat)
  mesh.geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      b.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  return mesh
}
export function oldTown() {
  const art = document.createElement('canvas')
  art.width = 512
  art.height = 1024
  const ctx = context2D(art)
  ctx.fillStyle = '#841d33'
  ctx.fillRect(0, 0, 512, 1024)
  ctx.fillStyle = '#71192c'
  ctx.fillRect(0, 0, 202, 29)
  ctx.fillRect(0, 973, 202, 51)
  ctx.save()
  ctx.translate(100, 500)
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = 'center'
  ctx.font = '70px Georgia'
  ctx.fillStyle = '#efe5d8'
  ctx.fillText('OLD TOWN TORONTO', 0, 24, 872)
  ctx.fillStyle = '#e5c694'
  ctx.fillRect(-424, -54, 848, 2)
  ctx.restore()
  ctx.fillStyle = '#f0eddf'
  ctx.fillRect(212, 0, 300, 405)
  ctx.strokeStyle = '#333330'
  ctx.lineWidth = 4
  ctx.strokeRect(218, 6, 288, 393)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#222527'
  ctx.font = 'bold 79px Arial'
  ctx.fillText('NO', 362, 108)
  ctx.font = 'bold 42px Arial'
  ctx.fillText('PEDESTRIAN', 362, 177, 270)
  ctx.fillText('CROSSING', 362, 228, 270)
  ctx.fillRect(216, 260, 292, 5)
  ctx.font = 'bold 34px Arial'
  ctx.fillText('USE OTHER', 362, 312, 275)
  ctx.fillText('SIDE', 362, 358)
  const b = new Batch()
  for (const [x, z] of wraps) {
    function at(a: number, y: number, r: number): Vec {
      return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]
    }
    for (const centre of [0.23, Math.PI + 0.23]) {
      const angle = (i: number) => centre + (0.5 - i / 8) * Math.PI
      for (let i = 0; i < 8; i++) {
        b.quad(
          at(angle(i), 0.218, 0.179),
          at(angle(i + 1), 0.218, 0.179),
          at(angle(i + 1), 2.452, 0.145),
          at(angle(i), 2.452, 0.145),
          0xffffff,
          0,
          0.048,
          0.985,
          0.048 * i,
          0.005,
        )
      }
    }
    if (x === -58.1 || x === -38.5) {
      const face = x === -58.1 ? -0.29 : Math.PI - 0.29
      const along = (u: number, y: number): Vec => [
        x + 0.162 * Math.cos(face) + u * Math.sin(face),
        y,
        z + 0.162 * Math.sin(face) - u * Math.cos(face),
      ]
      b.quad(
        along(-0.222, 2.38),
        along(0.222, 2.38),
        along(0.222, 2.98),
        along(-0.222, 2.98),
        0xffffff,
        0,
        0.575,
        0.386,
        0.419,
        0.609,
      )
    }
  }
  return surface(b, art, 0x251e1a)
}

export function bankCrown(material: T.Material) {
  // The highest surveyed tier of 161 Bay stops below the spire and clock.
  const top = new Batch(),
    panels = new Batch(),
    x = -442.2,
    z = 261.1
  const art = document.createElement('canvas')
  art.width = art.height = 256
  const c = context2D(art)
  c.fillStyle = '#007c45'
  c.fillRect(0, 0, 256, 256)
  c.fillStyle = '#f6ffef'
  c.font = 'bold 153px Arial'
  c.textAlign = 'center'
  c.fillText('TD', 125, 181, 226)
  const angle = 0.5
  top.rod([x, 225, z], [x, 231, z], 6.1, 3.18, 0x596875, 14, 12)
  top.box(x, 235.8, z, 10.4, 10.3, 10.4, 0x627164, 14, angle)
  top.rod([x, 240.9, z], [x, 245.7, z], 5.52, 0.64, 0x637781, 14, 8)
  top.rod([x, 245, z], [x, 252.0, z], 0.37, 0.12, 0x82858a, 14)
  for (let i = 0; i < 4; i++) {
    const a = angle + Math.PI * 0.5 * i
    const point = (u: number, h: number): Vec => [
      x + u * Math.cos(a) - 5.27 * Math.sin(a),
      h,
      z + u * Math.sin(a) + 5.27 * Math.cos(a),
    ]
    panels.quad(
      point(-5.13, 230.9),
      point(5.13, 230.9),
      point(5.13, 240.77),
      point(-5.13, 240.77),
      0xffffff,
    )
  }
  const group = new T.Group()
  group.add(top.mesh(material), surface(panels, art, 0xe8fbec))
  return group
}
