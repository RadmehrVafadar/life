// Original municipal sign drawings. All dimensions in atlas texels.
// Run with node tools/panels.mjs after importing the street inventory.
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { bladeTile, mapTile, panels, speedTile } from '../src/panels.ts'
const data = async (name) =>
  JSON.parse(await readFile(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const { roads, parks, water } = await data('city')
const streets = await data('streets')
const txt = (s, x, y, size, fill = 'white', weight = 700) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" font-family="Arial, sans-serif" font-weight="' +
  weight +
  '" font-size="' +
  size +
  '" fill="' +
  fill +
  '" text-anchor="middle">' +
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
  '</text>'
const box = (x, y, w, h, fill, r = 0) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" fill="' +
  fill +
  '" rx="' +
  r +
  '"/>'
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
function tile([x, y, w, h], bg, body) {
  if (x + w > 2048 || y + h > 2048) throw Error('Panels exceed the atlas')
  return (
    '<svg x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" overflow="hidden">' +
    box(0, 0, w, h, bg) +
    body +
    '</svg>'
  )
}
async function save(name, body) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048">' +
    box(0, 0, 2048, 2048, '#44494b') +
    body +
    '</svg>'
  const out = await sharp(Buffer.from(svg))
    .webp({ quality: 94, smartSubsample: true, effort: 5 })
    .toFile(fileURLToPath(new URL(`../public/textures/${name}.webp`, import.meta.url)))
  console.log(name, out.size)
}
const blue = '#103989',
  black = '#141c20',
  white = '#f5f4e9'
const names = [...new Set(streets.blades.map((r) => r[3]))].sort()
if (names.length > 168) throw Error('Expand street plate slots')
let signs = names
  .map((name, i) => {
    const size = Math.min(37, 535 / name.length)
    return tile(
      bladeTile(i),
      blue,
      box(3, 3, 334, 46, white, 5) +
        box(5, 5, 330, 42, blue, 4) +
        txt(name, 170, 26 + size * 0.35, size) +
        dot(12, 26, 2, '#c9c9ba') +
        dot(328, 26, 2, '#c9c9ba'),
    )
  })
  .join('')
for (const limit of [20, 30, 40, 50, 60]) {
  signs += tile(
    speedTile(limit),
    white,
    box(7, 7, 218, 290, black, 15) +
      box(12, 12, 208, 280, white, 11) +
      txt('MAXIMUM', 116, 57, 38, black) +
      '<g transform="translate(116,0) scale(.78,1)">' +
      txt(String(limit), 0, 261, 219, black) +
      '</g>' +
      dot(116, 21, 3, '#959588') +
      dot(116, 282, 3, '#777b78'),
  )
}
for (const [id, label, color] of [
  ['recycling', 'Recycling', '#134a78'],
  ['litter', 'Litter', '#272932'],
  ['paper', 'Paper', '#355275'],
]) {
  const art =
    id === 'litter'
      ? '<path d="M94 56h54l-6 65H100Z M88 41h66v9H88Z M108 29h25v8h-25Z" fill="white"/>'
      : Array.from(
          { length: 3 },
          (_, i) =>
            '<path transform="rotate(' +
            i * 120 +
            ' 120 79)" d="M90 53l20 -34h20l16 28l10 -6l-9 33l-32 -10l11 -6l-9 -17l-12 21Z" fill="white"/>',
        ).join('')
  signs += tile(panels[id], color, art + txt(label, 120, 163, 26))
}
signs += tile(
  panels.transit,
  '#ba2228',
  txt('TTC', 212, 109, 115) + txt('TORONTO TRANSIT COMMISSION', 212, 151, 21),
)
signs += tile(
  panels.poster,
  '#005353',
  dot(44, 240, 155, '#55b5ac') +
    dot(274, 321, 180, '#ff653c') +
    dot(133, 267, 90, '#eaac57') +
    txt('TORONTO', 150, 59, 45) +
    txt('JAZZ', 150, 181, 97, black) +
    txt('FESTIVAL', 150, 243, 56, black) +
    txt('YORKVILLE', 150, 493, 38),
)
signs += tile(
  panels.theatre,
  '#282441',
  txt('ST. LAWRENCE', 150, 48, 32) +
    txt('CENTRE FOR THE ARTS', 150, 82, 21) +
    Array.from(
      { length: 14 },
      (_, i) =>
        '<ellipse cx="150" cy="265" rx="58" ry="167" fill="none" stroke="' +
        (i % 2 ? '#deca86' : '#f56864') +
        '" stroke-width="5" transform="rotate(' +
        i * 13 +
        ' 150 265)" />',
    ).join('') +
    txt('27 FRONT ST E', 150, 496, 31),
)
signs += tile(
  panels.nostop,
  white,
  dot(128, 106, 94, '#af2f31') +
    dot(128, 106, 80, white) +
    dot(128, 106, 29, black) +
    '<path d="M65 41l126 130M65 171L191 41" stroke="#c12528" stroke-width="12"/>' +
    txt('↔', 128, 246, 61, black),
)
signs += tile(
  panels.bike,
  white,
  box(10, 10, 236, 161, black, 6) +
    '<path d="M28 89l38 -51l38 51l-38 51Z" fill="white"/><g fill="none" stroke="white" stroke-width="7"><circle cx="144" cy="109" r="23"/><circle cx="209" cy="109" r="23"/><path d="M144 109l16 -38h36l-24 38h-28m28 0l-17 -50h-9m63 50l-17 -61h16"/></g>' +
    txt('BIKES ONLY', 128, 244, 38, black),
)
signs += tile(
  panels.bikeSignal,
  white,
  box(2, 2, 72, 56, black, 3) +
    box(4, 4, 68, 52, white, 2) +
    txt('BICYCLE', 38, 26, 14, black) +
    txt('SIGNAL', 38, 44, 14, black),
)
await save('signs', signs)

function map(x, z, name) {
  const x0 = x - 325,
    z0 = z - 416,
    s = 0.164
  function path(r) {
    return r
      .flatMap((v, i) =>
        i % 2 ? [] : [`${Math.round((v - x0) * s)},${Math.round((r[i + 1] - z0) * s + 35)}`],
      )
      .join(' ')
  }
  function near(r) {
    for (let k = 0; k < r.length; k += 2)
      if (Math.abs(r[k] - x) < 490 && Math.abs(r[k + 1] - z) < 590) return true
    return false
  }
  let body = ''
  for (const [rings, col] of [
    [water, '#86c2d5'],
    [parks, '#9bb997'],
  ])
    for (const r of rings) if (near(r)) body += `<polygon points="${path(r)}" fill="${col}"/>`
  const labels = []
  for (const [street, type, width, r] of roads) {
    if (type === 'lane' || type === 'rail' || !near(r)) continue
    body +=
      '<polyline points="' +
      path(r) +
      '" stroke="#fffef3" fill="none" stroke-width="' +
      Math.max(1, width * s * 1.52) +
      '"/>'
    if (!street || (type !== 'major' && type !== 'minor') || labels.some((v) => v[0] === street)) continue
    const dx = r[2] - r[0],
      dz = r[3] - r[1],
      mx = (r[0] + dx * 0.5 - x0) * s,
      my = (r[1] + dz * 0.5 - z0) * s + 35
    if (Math.hypot(dx, dz) < 92 || mx < 7 || mx > 100 || my < 40 || my > 161) continue
    let a = (Math.atan2(dz, dx) * 180) / Math.PI
    if (Math.abs(a) > 90) a += 180
    labels.push([
      street,
      '<g transform="translate(' +
        mx +
        ' ' +
        my +
        ') rotate(' +
        a +
        ')">' +
        txt(street, 0, 1.2, 3.6, '#36404a', 500) +
        '</g>',
    ])
  }
  return (
    body +
    labels.map((r) => r[1]).join('') +
    '<circle cx="53" cy="103" r="43" fill="none" stroke="#576e69" stroke-width=".7" stroke-dasharray="2 2"/>' +
    dot(53, 103, 4, '#ffffff') +
    dot(53, 103, 2.9, '#d4321e') +
    box(0, 0, 107, 34, '#21363d') +
    dot(13, 13, 9, white) +
    txt('i', 13, 18, 14, black) +
    txt('TORONTO', 64, 15, 10) +
    txt(name, 53, 29, Math.min(8, 149 / name.length), white) +
    box(0, 170, 107, 16, '#27434d') +
    txt('5 min walk      •      TO360', 53, 180, 6)
  )
}
await save(
  'to360',
  streets.pillars.map((r, i) => tile(mapTile(i), '#ccd0bd', map(...r.slice(0, 2), r[3]))).join(''),
)
