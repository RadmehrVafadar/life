import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import type { XRDevice } from 'iwer'
import { places } from '../src/geo.ts'
import { landmarks } from '../src/destinations.ts'

declare global {
  interface Window {
    device: XRDevice
  }
}
type Info = {
  x: number
  y: number
  z: number
  triangles: number
  calls: number
  low: boolean
  scaffold: boolean
  fps: number
  geometries: number
  hour: number
  yaw: number
  sun: number
}
const stats = async (p: Page): Promise<Info> => JSON.parse(await p.locator('output').innerText())
async function load(p: Page) {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 1200))
  })
  await p.goto('/?stats')
  await expect(p.locator('#loading')).toBeHidden({ timeout: 80000 })
  await expect(p.locator('output')).toContainText('triangles')
  return errors
}
async function capture(page: Page, name: string) {
  await page.screenshot({
    path: test.info().outputPath(`${name}.jpg`),
    quality: 93,
    animations: 'disabled',
    style: 'output{visibility:hidden}',
  })
}
test('the road has textured aggregate without high-frequency glitter at walking height', async ({
  page,
}) => {
  const errors = await load(page)
  await page.locator('#help').click()
  await page.locator('#quality').selectOption('high')
  await page.keyboard.press('Escape')
  await page.keyboard.press('h')
  // Fixed 1200 x 750 camera. Sample the roadway below the crosswalk,
  // away from the passing streetcar, bench, metal grate and UI.
  const width = 300,
    height = 46
  const patch = await page.screenshot({ clip: { x: 43, y: 640, width, height } })
  const data = await sharp(patch).greyscale().raw().toBuffer()
  let difference = 0
  for (let i = width; i < data.length; i++) difference += Math.abs(data[i] - data[i - width])
  const contrast = difference / (data.length - width)
  console.log('Asphalt vertical pixel contrast', contrast)
  expect(contrast).toBeGreaterThan(1)
  expect(contrast).toBeLessThan(10)
  // Sunlight should pick out the raised edges of the foreground drain,
  // leaving the cast iron and the gaps between its bars readable.
  const cover = await page.screenshot({ clip: { x: 528, y: 611, width: 28, height: 7 } })
  const levels = await sharp(cover).greyscale().raw().toBuffer()
  const iron = levels.reduce((n, v) => n + v, 0) / levels.length
  console.log('Drain average', iron)
  expect(levels.filter((v) => v > 240).length / levels.length).toBeLessThan(0.16)
  expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(10)
  await page.keyboard.press('h')
  await page.locator('#help').click()
  await page.locator('#solar').fill('1320')
  await page.keyboard.press('Escape')
  await page.keyboard.press('h')
  await expect.poll(async () => (await stats(page)).hour).toBe(22)
  const dark = await page.screenshot({ clip: { x: 43, y: 640, width, height } })
  const shadows = await sharp(dark).greyscale().raw().toBuffer()
  let noise = 0
  for (let i = width; i < shadows.length; i++) noise += Math.abs(shadows[i] - shadows[i - width])
  noise /= shadows.length - width
  console.log('Dark asphalt vertical pixel contrast', noise)
  expect(noise).toBeLessThan(6)
  expect(iron).toBeLessThan(175)
  expect(errors).toEqual([])
})
test('exposing the original turret retains the viewing position and can be reversed', async ({ page }) => {
  const errors = await load(page)
  const initial = await stats(page)
  expect(initial.scaffold).toBe(true)
  await page.locator('#help').click()
  await page.locator('#construction').uncheck()
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await stats(page)).scaffold).toBe(false)
  const after = await stats(page)
  expect([after.x, after.z, after.yaw]).toEqual([initial.x, initial.z, initial.yaw])
  await capture(page, 'heritage')
  await page.locator('#help').click()
  await page.locator('#construction').check()
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await stats(page)).scaffold).toBe(true)
  expect(errors).toEqual([])
})
test('walk, fly and land, pan across the survey, jump to every landmark', async ({ page }) => {
  const errors = await load(page)
  const start = await stats(page)
  await capture(page, 'start')
  await page.keyboard.down('w')
  await expect.poll(async () => (await stats(page)).x).toBeLessThan(start.x - 0.38)
  await page.keyboard.up('w')
  await page.keyboard.press('f')
  await expect(page.locator('#travel')).toHaveText(/Land/)
  await page.keyboard.down('e')
  await expect.poll(async () => (await stats(page)).y).toBeGreaterThan(4)
  await page.keyboard.up('e')
  await page.keyboard.press('f')
  await expect.poll(async () => (await stats(page)).y).toBeLessThan(2)
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await capture(page, 'map')
  await page.getByLabel('Zoom out').click()
  await page.getByLabel('Zoom in').click()
  const map = page.locator('#map')
  const box = await map.boundingBox()
  if (!box) throw Error('Map has no layout')
  await page.mouse.move(box.x + 180, box.y + 180)
  await page.mouse.down()
  await page.mouse.move(box.x + 200, box.y + 220)
  await page.mouse.up()
  await expect(page.locator('#atlas')).toBeVisible()
  await map.click({ position: { x: 160, y: 160 } })
  await expect(page.locator('#pin')).toBeVisible()
  await page.locator('#go').click()
  await expect(page.locator('#atlas')).toBeHidden()
  for (const [i, p] of places.entries()) {
    await page.keyboard.press('m')
    await page.locator('#stops button').nth(i).click()
    await expect(page.locator('#pin-title')).toHaveText(p.label)
    await page.locator('#go').click()
    await expect
      .poll(async () => {
        const s = await stats(page)
        return Math.hypot(s.x - p.x, s.z - p.z)
      })
      .toBeLessThan(2)
    await expect(page.locator('#street-name')).toHaveText(i ? p.label : 'Front St E & Church St')
    await page.waitForTimeout(250)
    console.log(p.label, await stats(page))
    await capture(page, `stop-${i}`)
  }
  await page.locator('#help').click()
  await page.locator('#quality').selectOption('low')
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await stats(page)).low).toBe(true)
  await page.getByLabel('City sound').click()
  await expect(page.getByLabel('City sound')).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('City sound').click()
  expect(errors).toEqual([])
})

test('preview a walk, follow it, find the Eaton Centre bridge and reset there', async ({ page }) => {
  const errors = await load(page)
  const before = await stats(page)
  await page.keyboard.press('m')
  const search = page.getByRole('searchbox')
  await search.pressSequentially('market')
  await page.locator('#stops button').filter({ hasText: 'St. Lawrence Market' }).click()
  await expect(page.locator('#pin-detail')).toHaveText(/on foot/)
  await page.keyboard.press('Escape')
  await expect(page.locator('#pin')).toBeHidden()
  await expect(page.locator('#atlas')).toBeVisible()
  await search.fill('Union Station')
  await search.press('Enter')
  await expect(page.locator('#pin-title')).toHaveText('Union Station')
  await expect(page.locator('#pin-detail')).toHaveText(/About 6\d\d m on foot/)
  // The selected pin replaces the tour marker. A second label can obscure the route.
  const labels = await page.locator('canvas#map').evaluate((map: HTMLCanvasElement) => {
    const ctx = map.getContext('2d')
    if (!ctx) throw Error('Missing map context')
    const printed: string[] = []
    const draw = ctx.fillText
    ctx.fillText = (text, x, y) => {
      printed.push(text)
      draw.call(ctx, text, x, y)
    }
    document.querySelector<HTMLButtonElement>('#minus')?.click()
    ctx.fillText = draw
    return printed
  })
  expect(labels.filter((name) => name === 'Union Station')).toHaveLength(1)
  await capture(page, 'route')
  await page.locator('#directions').click()
  await expect(page.locator('#route-map')).toContainText('Union Station')
  await expect(page.locator('#navigation')).toBeVisible()
  expect((await stats(page)).x).toBe(before.x)
  await capture(page, 'following')
  const remaining = () => page.locator('#route-map small').innerText()
  const initial = await remaining()
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(remaining).not.toBe(initial)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await page.locator('#route-map').click()
  await expect(page.locator('#pin-title')).toHaveText('Union Station')
  await page.locator('#directions').click()
  await page.locator('#fit').click()
  await capture(page, 'whole-map')
  await page.locator('#locate').click()
  await capture(page, 'street-map')
  await search.fill('Eaton Centre Bridge')
  await search.press('Enter')
  await page.locator('#go').click()
  await expect(page.locator('#navigation')).toBeHidden()
  const bridge = landmarks.find((p) => p.label === 'Eaton Centre Bridge')
  if (!bridge) throw Error('Missing Queen Street viewpoint')
  await expect(page.locator('#street-name')).toHaveText(bridge.label)
  await expect.poll(async () => (await stats(page)).x).toBeCloseTo(bridge.x, 1)
  await capture(page, 'queen')
  await page.keyboard.down('w')
  await expect.poll(async () => (await stats(page)).x).toBeLessThan(bridge.x - 0.5)
  await page.keyboard.up('w')
  await page.keyboard.press('r')
  await expect.poll(async () => (await stats(page)).x).toBeCloseTo(bridge.x, 1)
  await page.locator('#help').click()
  await page.locator('#solar').fill('1320')
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await stats(page)).hour).toBe(22)
  await capture(page, 'queen-night')
  await page.keyboard.press('m')
  await search.fill('Sankofa Square')
  await search.press('Enter')
  await expect(page.locator('#pin-title')).toHaveText('Yonge & Dundas')
  await page.locator('#go').click()
  await expect(page.locator('#street-name')).toHaveText('Yonge & Dundas')
  await capture(page, 'sankofa-night')
  await page.locator('#help').click()
  await page.locator('#solar').fill('900')
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await stats(page)).hour).toBe(15)
  await capture(page, 'sankofa')
  expect(errors).toEqual([])
})

test('a pin on open water stays put and a shop search lands facing its sign', async ({ page }) => {
  const errors = await load(page)
  const start = await stats(page)
  await page.keyboard.press('m')
  await page.locator('#fit').click()
  const canvas = page.locator('#map')
  const bounds = await canvas.boundingBox()
  if (!bounds) throw Error('Missing survey')
  await canvas.click({ position: { x: bounds.width / 2, y: bounds.height - 26 } })
  await expect(page.locator('#map-hint')).toContainText('No landing')
  await expect(page.locator('#pin')).toBeHidden()
  expect((await stats(page)).x).toBe(start.x)
  const search = page.getByRole('searchbox')
  await search.fill('xyzzyzz')
  await expect(page.locator('#stops')).toHaveText('No matching places')
  await search.fill('Tim Hortons')
  await expect(page.locator('#stops button').first()).toContainText('Church St')
  await page.locator('#stops button').first().click()
  await expect(page.locator('#pin-title')).toHaveText('Tim Hortons')
  for (const [width, height] of [
    [320, 568],
    [640, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('#go')).toBeInViewport({ ratio: 1 })
    await expect(search).toBeInViewport({ ratio: 1 })
    await expect(canvas).toBeInViewport({ ratio: 1 })
    await capture(page, `shop-${width}`)
  }
  await page.setViewportSize({ width: 1200, height: 750 })
  await page.locator('#go').click()
  await expect.poll(async () => (await stats(page)).z).toBeCloseTo(102, 0)
  await capture(page, 'shop')
  expect(errors).toEqual([])
})

test('sky drag changes daylight continuously while dragging a building turns the camera', async ({
  page,
}) => {
  const errors = await load(page)
  const base = await stats(page)
  await page.mouse.move(319, 129)
  await page.mouse.down()
  await page.mouse.move(545, 129, { steps: 8 })
  await expect(page.locator('#time-hud')).toBeVisible()
  await page.mouse.up()
  await expect.poll(async () => (await stats(page)).sun).toBeLessThan(-0.27)
  const night = await stats(page)
  expect(night.yaw).toBe(base.yaw)
  await capture(page, 'night')
  await page.mouse.move(590, 359)
  await page.mouse.down()
  await page.mouse.move(721, 360, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await stats(page)).yaw).toBeLessThan(base.yaw - 0.2)
  expect((await stats(page)).hour).toBe(night.hour)
  await page.keyboard.press('r')
  await page.locator('#help').click()
  await page.locator('#solar').fill('780')
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await stats(page)).sun).toBeGreaterThan(0.53)
  await capture(page, 'midday')
  await page.keyboard.press('BracketRight')
  await expect.poll(async () => (await stats(page)).hour).toBe(13.25)
  expect(errors).toEqual([])
})

test('Quest 3 emulation renders stereo, tracks head pose and uses both Touch controllers', async ({
  page,
}) => {
  const runtime = readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8')
  await page.addInitScript({
    content: `${runtime}\nwindow.device=new IWER.XRDevice(IWER.metaQuest3);device.stereoEnabled=true;device.installRuntime({forceInstall:true});`,
  })
  const errors = await load(page)
  const base = await stats(page)
  await page.locator('#vr').click()
  await expect(page.locator('body')).toHaveClass(/immersive/)
  await page.waitForTimeout(1100)
  console.log('First XR view', await stats(page), errors)
  await capture(page, 'stereo')
  expect((await stats(page)).triangles).toBeLessThan(550000)
  expect(
    await page.evaluate(() => window.device.activeSession?.inputSources.length),
  ).toBeGreaterThanOrEqual(2)
  await page.evaluate(() => {
    const hand = window.device.controllers.right
    if (!hand) throw Error('Missing right Touch controller')
    hand.quaternion.set(Math.sin(0.55), 0, 0, Math.cos(0.55))
    hand.updateButtonValue('trigger', 1)
  })
  await page.waitForTimeout(400)
  await page.evaluate(() => {
    const hand = window.device.controllers.right
    if (!hand) throw Error('Missing right Touch controller')
    hand.quaternion.set(
      Math.sin(0.55) * Math.cos(0.4),
      -Math.sin(0.4) * Math.cos(0.55),
      Math.sin(0.4) * Math.sin(0.55),
      Math.cos(0.4) * Math.cos(0.55),
    )
  })
  await expect.poll(async () => (await stats(page)).hour).toBeGreaterThan(base.hour + 1)
  await page.evaluate(() => window.device.controllers.right?.updateButtonValue('trigger', 0))
  const afterSweep = await stats(page)
  expect(afterSweep.yaw).toBeCloseTo(base.yaw, 2)
  expect(afterSweep.sun).toBeLessThan(0.05)
  await page.evaluate(() => {
    window.device.position.x += 0.56
  })
  await expect
    .poll(async () => {
      const p = await stats(page)
      return Math.hypot(base.x - p.x, base.z - p.z)
    })
    .toBeGreaterThan(0.4)
  await page.evaluate(() => window.device.controllers.left?.updateAxes('thumbstick', 0, -1))
  await expect
    .poll(async () => {
      const p = await stats(page)
      return Math.hypot(base.x - p.x, base.z - p.z)
    })
    .toBeGreaterThan(1)
  await page.evaluate(() => {
    window.device.controllers.left?.updateAxes('thumbstick', 0, 0)
    window.device.controllers.right?.updateButtonValue('a-button', 1)
    window.device.controllers.right?.updateAxes('thumbstick', 0, -1)
  })
  await expect.poll(async () => (await stats(page)).y).toBeGreaterThan(3)
  await page.evaluate(() => {
    window.device.controllers.right?.updateAxes('thumbstick', 1, 0)
    window.device.controllers.right?.updateButtonValue('a-button', 0)
  })
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    window.device.controllers.right?.updateAxes('thumbstick', 0, 0)
    window.device.controllers.right?.updateButtonValue('b-button', 1)
  })
  await expect.poll(async () => (await stats(page)).x).toBeLessThan(-530)
  for (let i = 1; i < places.length; i++) {
    if (i > 1) {
      await page.evaluate(() => window.device.controllers.right?.updateButtonValue('b-button', 1))
    }
    const stop = places[i]
    await expect
      .poll(async () => {
        const pose = await stats(page)
        return Math.hypot(pose.x - stop.x, pose.z - stop.z)
      })
      .toBeLessThan(1.2)
    await page.evaluate(() => window.device.controllers.right?.updateButtonValue('b-button', 0))
    // Let the controller observe the release before advancing to the next stop.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const session = window.device.activeSession
          if (!session) throw new Error('Lost immersive session')
          session.requestAnimationFrame(() => session.requestAnimationFrame(() => resolve()))
        }),
    )
    const landing = await stats(page)
    console.log('Stereo', stop.label, landing.triangles, landing.calls)
    expect(landing.low).toBe(true)
    expect(landing.triangles).toBeGreaterThan(10000)
    expect(landing.triangles).toBeLessThan(550000)
    await capture(page, `xr-${i}`)
  }
  const last = await stats(page)
  await page.evaluate(() => window.device.activeSession?.end())
  await expect(page.locator('.hud')).toBeVisible()
  await expect(page.getByLabel('Enter VR')).toBeEnabled()
  await page.waitForTimeout(500)
  const desktop = await stats(page)
  expect(Math.hypot(last.x - desktop.x, last.z - desktop.z)).toBeLessThan(0.18)
  expect(errors).toEqual([])
})

test('small touch screen shows the map and flight controls without overflow', async ({ browser }) => {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  })
  const errors = await load(p)
  const start = await stats(p)
  const session = await p.context().newCDPSession(p)
  for (const [type, x] of [
    ['touchStart', 144],
    ['touchMove', 255],
    ['touchEnd', 0],
  ] as const) {
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 143 }] : [] })
  }
  await expect.poll(async () => (await stats(p)).hour).not.toBe(start.hour)
  await session.detach()
  // Chromium sometimes drops click just after a fling, even when both
  // pointer events arrive on the button. Force that case on every run.
  await p.locator('#travel').evaluate((button) => {
    const box = button.getBoundingClientRect()
    for (const type of ['pointerdown', 'pointerup']) {
      button.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: 'touch',
          pointerId: 47,
          isPrimary: true,
          clientX: box.x + box.width / 2,
          clientY: box.y + box.height / 2,
        }),
      )
    }
  })
  await expect(p.getByLabel('Ascend')).toBeVisible({ timeout: 3500 })
  await p.locator('#travel').tap()
  await expect(p.getByLabel('Ascend')).toBeHidden()
  await p.locator('#travel').tap()
  await expect(p.getByLabel('Ascend')).toBeVisible()
  await capture(p, 'phone')
  const hint = await p.locator('#hint').boundingBox()
  const arrows = await p.locator('#elevation').boundingBox()
  if (!hint || !arrows) throw Error('Missing mobile flight guidance')
  expect.soft(hint.x - arrows.x - arrows.width).toBeGreaterThanOrEqual(8)
  expect
    .soft(await p.locator('#street-name').evaluate((d) => d.scrollWidth - d.clientWidth))
    .toBeLessThanOrEqual(1)
  await p.locator('#atlas-button').tap()
  await capture(p, 'phone-map')
  expect(await p.locator('#atlas').evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1)
  const map = await p.locator('#map').boundingBox()
  if (!map) throw Error('Map has no layout')
  const pinch = await p.context().newCDPSession(p)
  const scale = () =>
    p
      .locator('#map-scale')
      .evaluate((ruler) => ruler.clientWidth / Number.parseFloat(ruler.textContent ?? ''))
  const scaleBefore = await scale()
  const finger = (id: number, dx: number) => ({
    id,
    x: map.x + map.width / 2 + dx,
    y: map.y + map.height / 2,
  })
  const right = finger(2, 35)
  await pinch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger(1, -35), right] })
  await pinch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finger(1, -112), right] })
  await pinch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await pinch.detach()
  // Ending a pinch with a stationary finger must not count as a tap.
  await expect(p.locator('#atlas')).toBeVisible()
  await expect(p.locator('#pin')).toBeHidden()
  expect(await scale()).toBeGreaterThan(scaleBefore * 1.9)
  await p.locator('#stops button').nth(1).tap()
  await expect(p.locator('#pin-title')).toHaveText(places[1].label)
  await capture(p, 'phone-route')
  await p.locator('#go').tap()
  await expect(p.locator('#street-name')).toHaveText(places[1].label)
  expect(errors).toEqual([])
  await p.close()
})
