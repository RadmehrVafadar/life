import * as T from 'three'
import { buildSurfaces } from './surfaces.ts'
import { createDistrict } from './city.ts'
import { createTransit } from './transit.ts'
import { SolarClock } from './day.ts'
import { createPeople } from './people.ts'
import { createPavement } from './pavement.ts'
import { createCanopy, frontTrees } from './trees.ts'
import { berczyTrees } from './berczy.ts'
import { harbourTrees } from './harbour.ts'
import { createSignage, type Business } from './shops.ts'
import type { City, Paving } from './geo.ts'

async function data<T>(name: string): Promise<T> {
  const r = await fetch(`/data/${name}.json`)
  if (!r.ok) throw new Error(`Missing city data: ${name}`)
  return r.json()
}
export async function loadWorld(renderer: T.WebGLRenderer) {
  const scene = new T.Scene()
  const [city, paving, state, shops] = await Promise.all([
    data<City>('city'),
    data<Paving>('paving'),
    buildSurfaces(scene, renderer),
    data<Business[]>('shops'),
  ])
  const clock = new SolarClock()
  const { root, walk, update } = createDistrict(city, paving, state, clock)
  const tram = createTransit(city, paving, state.material, walk)
  const people = createPeople(city, paving, state.uniforms.uSun.value)
  const pavement = createPavement(city, paving, state.material)
  const trees = createCanopy(
    { ...city, trees: [...city.trees, ...berczyTrees, ...frontTrees, ...harbourTrees] },
    state,
  )
  const signage = createSignage(city, shops)
  scene.add(root, tram.group, trees.group, signage.group, people.group, pavement.group)
  function step(t: number, x: number, z: number, height: number, low: boolean) {
    state.uniforms.uTime.value = t
    state.uniforms.uCheap.value = low ? 1 : 0
    state.setHour(clock.hour, x, z)
    update(x, z, height, low)
    trees.update(x, z, height, low)
    signage.update(x, z, height)
    tram.update(t, x, z)
    people.update(t, x, z, height, low)
    pavement.update(x, z, height, low)
  }
  return { scene, city, walk, step, state, clock }
}
export type World = Awaited<ReturnType<typeof loadWorld>>
