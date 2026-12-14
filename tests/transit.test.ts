import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh, MeshBasicMaterial } from 'three'
import { type City, extent, type Paving, Walkable } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'
import { createTransit } from '../src/transit.ts'

const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
const paving: Paving = JSON.parse(
  readFileSync(new URL('../public/data/paving.json', import.meta.url), 'utf8'),
)

class Parked extends Walkable {
  centers: { x: number; z: number }[] = []
  override add(r: number[]) {
    this.centers.push(extent(r))
    super.add(r)
  }
}

test('Nearest parked cars have curved glazing and bodywork, shaded wheel contact and no missing spaces', () => {
  const parking = new Parked(city.bounds)
  const { group, update } = createTransit(city, paving, new MeshBasicMaterial(), parking)
  const car = parking.centers.find((p) => Math.hypot(p.x + 85.17, p.z - 31.14) < 0.1)
  assert.ok(car)
  update(0, -30.2, 35.45)
  const parked = group.getObjectByName('Parked vehicles')
  assert.ok(parked instanceof Mesh)
  const { position, tile, normal } = parked.geometry.attributes
  const finishes = new Map<number, Set<string>>()
  let contact = 0
  for (let i = 0; i < position.count; i++) {
    assert.ok(
      Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) > 0.999,
      'reflective and curved surfaces have valid normals',
    )
    if (Math.hypot(position.getX(i) - car.x, position.getZ(i) - car.z) > 2.7) continue
    const k = tile.getZ(i)
    if (k === Surface.asphalt && position.getY(i) < -0.09) contact++
    const normals = finishes.get(k) ?? new Set()
    normals.add([normal.getX(i), normal.getY(i), normal.getZ(i)].map((n) => Math.round(n * 45)).join(','))
    finishes.set(k, normals)
  }
  assert.ok((finishes.get(Surface.darkGlass)?.size ?? 0) >= 16, 'windshields curve from centre to pillars')
  assert.ok((finishes.get(Surface.car)?.size ?? 0) >= 64, 'the shoulder and bumper roll around the shell')
  assert.ok(contact >= 12, 'contact shading preserves the asphalt texture')
  for (const [x, z] of [
    [-30.2, 35.45],
    [-175, 111],
    [-614, 345],
    [-241.38, -631.03],
    [110, -59],
  ]) {
    update(35, x, z)
    const active = parking.centers.filter((c) => Math.hypot(c.x - x, c.z - z) < 160)
    const mesh = group.getObjectByName('Parked vehicles')
    assert.ok(mesh instanceof Mesh)
    const pos = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    assert.ok(index)
    const rendered = active.filter((c) =>
      index.array.some((i: number) => Math.hypot(c.x - pos.getX(i), c.z - pos.getZ(i)) < 1.55),
    )
    assert.ok(rendered.length >= Math.min(active.length, 36))
    const tris = group.children.reduce(
      (n, m) => n + (m instanceof Mesh ? m.geometry.index.count / 3 : 0),
      0,
    )
    assert.ok(tris <= 20000, 'reserve room for both complete streetcars')
  }
})
