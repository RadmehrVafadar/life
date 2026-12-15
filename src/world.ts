import * as T from 'three'
import { buildSurfaces } from './surfaces.ts'
import { createDistrict } from './city.ts'
import { alignPoles } from './fixtures.ts'
import { esplanadeObstacles } from './esplanade.ts'
import { createConstruction, constructionFootprints } from './construction.ts'
import { retailObstacles } from './retail.ts'
import { beaverObstacle } from './refuge.ts'
import { createMedian, medianFootprints, medianTrees } from './median.ts'
import { bremnerFootprints, bremnerTrees } from './bremner.ts'
import { forecourtObstacles } from './forecourt.ts'
import { createTransit } from './transit.ts'
import { roadLights } from './headlamps.ts'
import { SolarClock } from './day.ts'
import { createPeople } from './people.ts'
import { createPavement } from './pavement.ts'
import { createFurniture, loadPanels, streetIndex, type Inventory, type SpeedData } from './furniture.ts'
import { createCanopy, frontTrees } from './trees.ts'
import { berczyTrees } from './berczy.ts'
import { harbourTrees } from './harbour.ts'
import { createSignage, shopFronts, streetUses, type Business } from './shops.ts'
import type { City, Paving } from './geo.ts'

async function data<T>(name: string): Promise<T> {
  const r = await fetch(`/data/${name}.json`)
  if (!r.ok) throw new Error(`Missing city data: ${name}`)
  return r.json()
}
export async function loadWorld(renderer: T.WebGLRenderer) {
  const scene = new T.Scene()
  const [city, paving, state, shops, streets, speeds, panels] = await Promise.all([
    data<City>('city'),
    data<Paving>('paving'),
    buildSurfaces(scene, renderer),
    data<Business[]>('shops'),
    data<Inventory>('streets'),
    data<SpeedData>('speeds'),
    loadPanels(),
  ])
  const clock = new SolarClock()
  alignPoles(paving.poles)
  const signs = shopFronts(city, shops)
  const { root, walk, update, signals } = createDistrict(city, paving, state, clock, streetUses(signs))
  const construction = createConstruction(state.material)
  const braces = construction.getObjectByName('Scaffold detail')
  state.shadeModel(construction)
  scene.add(construction)
  for (const ring of constructionFootprints) walk.add(ring)
  let august = true
  function setConstruction(show: boolean) {
    august = show
    walk.setActive(constructionFootprints, show)
    renderer.shadowMap.needsUpdate = true
    state.uniforms.uLocal.value = 0
  }
  const index = streetIndex(streets, speeds, walk)
  const median = createMedian(state.material, state.foliage)
  state.shadeModel(median)
  scene.add(median)
  for (const poly of medianFootprints) walk.add(poly)
  const furniture = createFurniture(index, state.material, panels)
  const tram = createTransit(city, paving, state.material, walk, streets.cycling)
  const headlights = roadLights(state.uniforms.uLamps, state.uniforms.uStreet)
  tram.group.add(headlights.mesh)
  const people = createPeople(city, paving, state.uniforms.uSun.value, state.uniforms, [
    ...index.obstacles,
    ...retailObstacles,
    beaverObstacle,
    ...constructionFootprints,
    ...medianFootprints,
    ...bremnerFootprints,
    ...forecourtObstacles,
    ...esplanadeObstacles,
  ])
  const pavement = createPavement(city, paving, state.material)
  const trees = createCanopy(
    {
      ...city,
      trees: [
        ...city.trees.filter(([x, z]) => !((x === 9.8 && z === 9.3) || (x === 17.4 && z === 6.1))),
        ...medianTrees,
        ...bremnerTrees,
        ...berczyTrees,
        ...frontTrees,
        ...harbourTrees,
      ],
    },
    state,
  )
  const signage = createSignage(signs)
  scene.add(root, tram.group, trees.group, signage.group, people.group, pavement.group)
  scene.add(tram.traffic, furniture.group)
  function step(t: number, x: number, z: number, height: number, low: boolean) {
    state.uniforms.uTime.value = t
    state.uniforms.uCheap.value = low ? 1 : 0
    state.setHour(clock.hour, x, z)
    const siteRange = Math.hypot(x + 80, z - 47, height)
    median.visible = Math.hypot(x + 5, z - 20, height) < (low ? 160 : 270)
    construction.visible = august && siteRange < (low ? 310 : 500)
    if (braces) braces.visible = siteRange < (low ? 63 : 95)
    update(x, z, height, low)
    trees.update(x, z, height, low)
    signage.update(x, z, height)
    headlights.update(tram.update(t, x, z), x, z, height)
    people.update(t, x, z, height, low)
    pavement.update(x, z, height, low)
    furniture.update(x, z, height, low)
  }
  return { scene, city, walk, step, state, clock, setConstruction, signals, signs }
}
export type World = Awaited<ReturnType<typeof loadWorld>>
