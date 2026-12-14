import { BufferAttribute, type BufferGeometry } from 'three'

// Match individual geometry streams, independently of draw order or the
// presence of browser-only sign canvases. Small quantization absorbs platform
// differences in trigonometric functions used by the procedural builder.
export function contactKey(g: BufferGeometry) {
  const p = g.getAttribute('position')
  let hash = 0x811c9dc5
  for (let i = 0; i < p.count; i++) {
    hash = Math.imul(hash ^ Math.round(p.getX(i) * 256), 16777619)
    hash = Math.imul(hash ^ Math.round(p.getY(i) * 256), 16777619)
    hash = Math.imul(hash ^ Math.round(p.getZ(i) * 256), 16777619)
  }
  return hash >>> 0
}

export async function decodeContact(response: Response) {
  if (!response.ok || !response.body) throw Error('Unable to load local lighting')
  const body = response.body.pipeThrough(new DecompressionStream('deflate'))
  const data = await new Response(body).arrayBuffer()
  const view = new DataView(data)
  const count = view.getUint32(0, true)
  if (!count || count > 256) throw Error('Invalid contact lighting header')
  const meshes = new Map<number, Uint8Array>()
  let offset = 4 + count * 8
  for (let i = 0; i < count; i++) {
    const key = view.getUint32(4 + i * 8, true),
      length = view.getUint32(8 + i * 8, true) * 2
    meshes.set(key, new Uint8Array(data, offset, length))
    offset += length
  }
  if (offset !== data.byteLength) throw Error('Invalid contact lighting length')
  return (geometry: BufferGeometry) => {
    const bytes = meshes.get(contactKey(geometry))
    if (!bytes || bytes.length !== geometry.getAttribute('position').count * 2) return false
    geometry.setAttribute('contactLight', new BufferAttribute(bytes, 2, true))
    return true
  }
}
