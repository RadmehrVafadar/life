// Reproducible 360-degree street inspection from within the running tour.
// Use against the local dev server only. No remote images are fetched.
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
const origin = new URL(process.argv[2] || 'http://127.0.0.1:5177')
origin.searchParams.set('stats', '1')
const dir = process.argv[3] || '.cache/angles'
const hour = Number(process.argv[4] || 15)
const views = process.argv.includes('--bremner')
  ? [
      ['arrival', 292, 4, -968, 755.2],
      ['tower', 292, 48, -968, 755.2],
      ['aquarium', 297, 6, -970.5, 743],
      ['concession', 314, 1, -1003, 745.02],
      ['bus', 53, 0, -1017, 759.8],
      ['entrance', 13, 6, -1084.3, 774.7],
      ['facade', 350, 9, -1031, 776.2],
      ['park', 202, 0, -970, 743],
    ]
  : process.argv.includes('--detail')
    ? [
        ['beaver', 286, -20, -34.42, 35.67],
        ['cycle', 57, -8, 28.65, 156.24],
        ['bike', 152, -8, -20.15, 35.33],
        ['hydrant', 337, -15, -56.83, 24.4],
        ['pillar', 354, -9, -33.5, 17.7],
        ['crossride', 54, -5, -0.6, 182.04],
        ['signals', 263, 5, -30.2, 35.45],
        ['arcade', 70, 2, 11.2, 175.6],
      ]
    : [258, 303, 348, 33, 78, 123, 168, 213].map((h) => [h, h, h === 258 ? 5 : 1])
const edge =
  process.platform === 'win32' && existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')
const engine = await chromium.launch({
  channel: edge ? 'msedge' : undefined,
  args: edge ? ['--enable-gpu', '--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'],
})
await mkdir(dir, { recursive: true })
try {
  const p = await engine.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 800))
  })
  await p.goto(origin.href)
  await p.locator('#loading').waitFor({ state: 'hidden', timeout: 80000 })
  await p.locator('#help').click()
  await p.locator('#quality').selectOption(process.argv.includes('--low') ? 'low' : 'high')
  await p.locator('#solar').fill(String(Math.round(hour * 60)))
  if (process.argv.includes('--heritage') && (await p.locator('#construction').count()))
    await p.locator('#construction').uncheck()
  // The dialog closes before its close event restores keyboard navigation.
  await p.locator('#guidance').evaluate(
    (dialog) =>
      new Promise((resolve) => {
        dialog.addEventListener('close', () => resolve(), { once: true })
        dialog.close()
      }),
  )
  await p.keyboard.press('h')
  await p.addStyleTag({ content: '.hud,output{visibility:hidden!important}' })
  const sheet = []
  for (const [i, [key, yaw, pitch, x, z]] of views.entries()) {
    await p.evaluate(
      async (pose) => {
        const url = performance
          .getEntriesByType('resource')
          .find((e) => new URL(e.name).pathname === '/src/geo.ts')
        if (!url) throw Error('Expected /src/geo.ts on a local Vite server')
        const { places } = await import(url.name)
        Object.assign(places[0], pose)
      },
      x === undefined ? { yaw, pitch } : { yaw, pitch, x, z },
    )
    await p.keyboard.press('r')
    await p.waitForFunction(
      ({ yaw, hour }) => {
        const raw = document.querySelector('output')?.textContent
        if (!raw) return false
        const pose = JSON.parse(raw)
        return Math.abs(pose.yaw + (yaw * Math.PI) / 180) < 0.001 && Math.abs(pose.hour - hour) < 0.01
      },
      { yaw, hour },
    )
    await p.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 10
          function next() {
            if (--frames === 0) resolve()
            else requestAnimationFrame(next)
          }
          next()
        }),
    )
    const jpg = await p.screenshot({ quality: 95, path: `${dir}/${key}.jpg` })
    sheet.push({
      input: await sharp(jpg).resize(540).toBuffer(),
      left: (i % 2) * 540,
      top: Math.floor(i / 2) * 338,
    })
    console.log('Captured', key)
  }
  if (errors.length) throw Error(errors.join('\n').slice(0, 1050))
  await sharp({ create: { channels: 3, width: 1080, height: 1352, background: '#101414' } })
    .composite(sheet)
    .jpeg({ quality: 92 })
    .toFile(`${dir}/full.jpg`)
} finally {
  await engine.close()
}
