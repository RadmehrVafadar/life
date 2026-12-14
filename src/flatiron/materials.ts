import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipMapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three'

export function randomStream(seed: number) {
  let next = seed
  return () => {
    next = (Math.imul(1664525, next) + 1013904223) >>> 0
    return next / 4294967296
  }
}

function repeat<T extends Texture>(texture: T) {
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 4
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipMapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// A shared mipmapped grain keeps metal, stone and timber from becoming
// uniformly glossy at eye level. The two channels are sampled in metres,
// independent of the UV layout of individual railings and slab faces.
let grain: DataTexture | undefined
function granules() {
  if (grain) return grain
  const rand = randomStream(1892)
  const size = 256
  const rgba = new Uint8Array(4 * size * size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = 4 * (x + size * y)
      const nx = (x * Math.PI * 2) / size,
        ny = (y * Math.PI * 2) / size
      rgba[i] = rand() * 255
      rgba[i + 1] =
        122 +
        36 * Math.sin(7 * nx + 2 * ny + Math.cos(5 * ny)) +
        31 * Math.cos(4 * ny + 3 * nx) +
        19 * Math.sin(13 * nx - 5 * ny) +
        (rand() - 0.5) * 51
      rgba[i + 2] = rand() > 0.96 ? 20 : 134
      rgba[i + 3] = 255
    }
  grain = repeat(new DataTexture(rgba, size, size))
  return grain
}

export function weathered(material: MeshStandardMaterial, strength: number) {
  material.customProgramCacheKey = () => 'street-weathering-v1'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGranules = { value: granules() }
    shader.uniforms.uExposureWear = { value: strength }
    shader.vertexShader =
      'varying vec3 weatherPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n weatherPos=position;',
      )
    shader.fragmentShader =
      'varying vec3 weatherPos;uniform sampler2D uGranules;uniform float uExposureWear;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      vec2 localXZ=weatherPos.xz+weatherPos.y*vec2(.678,-.728);
      vec3 grains=texture2D(uGranules,localXZ*1.69).rgb;
      float wash=texture2D(uGranules,localXZ*.273).g;
      float wear=dot(grains-.5,vec3(.61,.48,.84))+(wash-.48)*1.27;
      float foot=1.-smoothstep(.07,.66,weatherPos.y);
      diffuseColor.rgb*=1.+uExposureWear*(wear-foot*(.72-.36*wash));
      roughnessFactor=clamp(roughnessFactor-.21*uExposureWear*wear,.18,.97);
      // The exposed iron covers below the curb are oxidised and pitted.
      // Their upward facets scatter light more broadly than painted steel.
      if(weatherPos.y<-.055)roughnessFactor=clamp(.90-.13*wear,.78,.97);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Cut down the grazing highlight on the deeply pitted covers.
        // Keep the raised iron ribs distinct from the dark slots between them.
        if(weatherPos.y<-.055){
          outgoingLight-=.78*(reflectedLight.directSpecular+reflectedLight.indirectSpecular);
          outgoingLight=max(vec3(.0),outgoingLight);
        }
        #include <opaque_fragment>
        `,
        )
  }
  return material
}

// A four-metre sample of running bond. Variation belongs to each fired brick,
// while the heightfield rounds the edge into a recessed joint.
export function masonry(slate: boolean) {
  const size = 512
  const rand = randomStream(slate ? 117 : 1892)
  const nx = slate ? 14 : 18
  const ny = slate ? 20 : 50
  const tones = Array.from({ length: nx * ny }, () => (rand() - 0.5) * (slate ? 52 : 33))
  const rgba = new Uint8Array(size * size * 4)
  const height = new Uint8Array(rgba.length)
  for (let y = 0; y < size; y++) {
    const row = (y * ny) / size
    const v = row % 1
    for (let x = 0; x < size; x++) {
      const col = (x * nx) / size + 0.5 * (Math.floor(row) % 2)
      const u = col % 1
      const d = Math.min(u, 1 - u, (v * nx) / ny, ((1 - v) * nx) / ny) + rand() * 0.018
      const tone = tones[Math.floor(row) * nx + (Math.floor(col) % nx)]
      const grit = (rand() - 0.5) * 26 + 4 * Math.cos(x * 0.1 + y * 0.2)
      const joint = Math.min(1, d * 18)
      const i = 4 * (x + y * size)
      const c = (slate ? 164 - 18 * v : 175) + tone + grit
      const grout = slate ? 62 : 133
      const r = grout + (c - grout) * joint
      rgba[i] = r
      rgba[i + 1] = slate ? r + 2 : r * (0.72 - joint * 0.15) - tone * 0.22
      rgba[i + 2] = slate ? r + 5 : r * (0.62 - joint * 0.2) - tone * 0.33
      height[i] = 42 + joint * 148 + tone + grit * 0.65
      height[i + 1] = height[i + 2] = height[i]
      rgba[i + 3] = height[i + 3] = 255
    }
  }
  const map = repeat(new DataTexture(rgba, size, size))
  map.colorSpace = SRGBColorSpace
  const bumpMap = repeat(new DataTexture(height, size, size))
  return { map, bumpMap, bumpScale: slate ? 0.006 : 0.004 }
}

// The lower-left cell of the street atlas contains a running bond. An
// integer number of courses keeps the seam in a joint. Compute derivatives
// before wrapping and reuse the colour sample for mortar relief.
export function brickSurface(street?: Texture) {
  const brick = new MeshStandardMaterial({ vertexColors: true, roughness: 0.91 })
  if (!street) {
    Object.assign(brick, masonry(false))
    return brick
  }
  brick.map = street
  brick.bumpMap = street
  brick.customProgramCacheKey = () => 'old-town-masonry-v1'
  brick.onBeforeCompile = (shader) => {
    shader.fragmentShader =
      `
      float kilnHash(vec2 p){
        vec3 k=fract(p.xyx*vec3(.1125,.1381,.1213));
        k+=dot(k,k.yxz+32.18);
        return fract((k.x+k.y)*k.z);
      }
      float kilnNoise(vec2 p){
        vec2 cell=floor(p);
        vec2 t=fract(p); t=t*t*(3.-2.*t);
        return mix(mix(kilnHash(cell),kilnHash(cell+vec2(1.,0.)),t.x),
                   mix(kilnHash(cell+vec2(0.,1.)),kilnHash(cell+1.),t.x),t.y);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 brickUv=vMapUv*vec2(2.15,1.95);
      vec2 brickSpan=vec2(.4267,.475);
      vec3 clay=textureGrad(map,vec2(.045,.011)+fract(brickUv)*brickSpan,
        dFdx(brickUv)*brickSpan,dFdy(brickUv)*brickSpan).rgb;
      float variation=kilnNoise(vMapUv*vec2(2.37,1.57));
      float soot=.6*variation+.4*kilnNoise(vMapUv*vec2(21.,2.6));
      float bond=clamp((clay.r-clay.g)*5.,0.,1.);
      float weather=mix(.61,1.13,smoothstep(.07,.78,soot));
      float depthOfJoint=(bond*.21+clay.r*.16)*(1.-smoothstep(6.,29.,length(vViewPosition)));
      diffuseColor.rgb*=mix(clay*vec3(1.3,1.,.87),vec3(.227,.143,.103),
        .26*(1.-bond))*weather;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(depthOfJoint),dFdy(depthOfJoint)),faceDirection);
    `,
        )
  }
  return brick
}

type Pen = CanvasRenderingContext2D
function drawn(w: number, h: number, draw: (ctx: Pen) => void) {
  // Allow non-DOM geometry tests and offline light baking.
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  draw(ctx)
  const texture = repeat(new CanvasTexture(canvas))
  texture.colorSpace = SRGBColorSpace
  return texture
}

function sandstone(ctx: Pen) {
  const rand = randomStream(1865)
  ctx.fillStyle = '#eceff2'
  ctx.fillRect(0, 0, 512, 512)
  for (const scale of [8, 32, 128, 512]) {
    const layer = document.createElement('canvas')
    layer.width = layer.height = scale
    const source = layer.getContext('2d')
    if (!source) return
    const image = source.createImageData(scale, scale)
    for (let i = 0; i < image.data.length; i += 4) {
      const tone = rand() > 0.981 ? 33 : rand() * 124 + 120
      image.data[i] = image.data[i + 1] = image.data[i + 2] = tone
      image.data[i + 3] = scale === 512 ? 79 : 41
    }
    source.putImageData(image, 0, 0)
    ctx.drawImage(layer, 0, 0, 512, 512)
  }
  for (let j = 0; j < 324; j++) {
    ctx.fillStyle = j % 3 ? '#c2aea340' : '#fff7eb59'
    ctx.fillRect(rand() * 512, rand() * 512, rand() * 9 + 0.4, rand() * 1.1 + 0.2)
  }
}

function sheers(ctx: Pen) {
  const rand = randomStream(481)
  for (let i = 0; i < 256; i++) {
    const v =
      203 + 13 * Math.sin(i * 0.061) + 15 * Math.cos(i * 0.45) + 3 * Math.sin(i * 0.65) + rand() * 20
    ctx.fillStyle = `rgb(${v}, ${v}, ${v})`
    ctx.fillRect(i, 0, 1, 256)
  }
  for (let i = 0; i < 256; i += 2) {
    ctx.fillStyle = '#46352312'
    ctx.fillRect(0, i, 256, 1)
  }
}

// Only the near recesses use a painted room. Reflections and the curtains
// live on separate surfaces so the mullions always have physical depth.
function office(ctx: Pen) {
  const rand = randomStream(1893)
  const gradient = ctx.createLinearGradient(0, 0, 0, 384)
  gradient.addColorStop(0, '#302d29')
  gradient.addColorStop(0.45, '#635d54')
  gradient.addColorStop(1, '#202126')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 384)
  for (const x of [7, 64, 183, 211]) {
    ctx.fillStyle = '#14141599'
    ctx.fillRect(x, 30, 3, 354)
  }
  for (const x of [70, 172]) {
    ctx.fillStyle = '#ac9f8154'
    ctx.fillRect(x, 79, 38, 92)
    ctx.fillStyle = '#635850'
    ctx.fillRect(x + 6, 85, 26, 80)
  }
  ctx.fillStyle = '#28272a'
  ctx.fillRect(0, 230, 84, 154)
  ctx.fillRect(0, 218, 92, 8)
  ctx.fillRect(114, 231, 89, 53)
  ctx.fillRect(154, 280, 6, 29)
  ctx.fillRect(122, 310, 84, 4)
  ctx.fillStyle = '#9f8e76'
  for (let i = 0; i < 7; i++) ctx.fillRect(9 + i * 8, 232, 5, rand() * 20 + 31)
  ctx.fillStyle = '#172223'
  for (let i = 0; i < 32; i++) {
    ctx.beginPath()
    ctx.ellipse(215 + rand() * 42, 260 + rand() * 70, 4, 22, rand() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 1000; i++) {
    ctx.fillStyle = '#dfefff07'
    ctx.fillRect(rand() * 256, rand() * 384, rand() * 2, rand() * 11)
  }
}

function plaque(ctx: Pen) {
  ctx.fillStyle = '#1a3044'
  ctx.fillRect(0, 0, 512, 384)
  ctx.strokeStyle = '#ceb98a'
  ctx.lineWidth = 4
  ctx.strokeRect(10, 10, 492, 364)
  ctx.strokeRect(16, 16, 480, 352)
  ctx.fillStyle = '#f5e1b0'
  ctx.textAlign = 'center'
  ctx.font = 'bold 27px Georgia, serif'
  ctx.fillText('GOODERHAM BUILDING', 256, 87)
  ctx.font = '22px Georgia, serif'
  ctx.fillText('1892', 256, 126)
  ctx.fillText('49 Wellington Street East', 256, 199)
  ctx.fillText('David Roberts Jr., Architect', 256, 232)
  ctx.font = 'bold 18px Georgia, serif'
  ctx.fillText('S T.   L A W R E N C E', 256, 316)
}

function pub(ctx: Pen) {
  ctx.fillStyle = '#202020'
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = '#c79a56'
  ctx.lineWidth = 3
  ctx.strokeRect(11, 11, 490, 234)
  ctx.strokeRect(16, 16, 480, 224)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ecd09c'
  ctx.font = 'bold 32px Georgia, serif'
  ctx.fillText('T H E', 256, 65)
  ctx.fillText('A   F I R K I N   P U B', 256, 209)
  ctx.font = 'bold 80px Georgia, serif'
  ctx.fillStyle = '#fff8e8'
  ctx.fillText('FLATIRON', 256, 153, 446)
}

function inscription(ctx: Pen) {
  ctx.translate(512, 510)
  const title = 'GOODERHAM  BUILDING'
  ctx.font = 'bold 62px Georgia, serif'
  ctx.textAlign = 'center'
  for (let i = 0; i < title.length; i++) {
    ctx.save()
    ctx.rotate((i - (title.length - 1) / 2) * 0.135)
    ctx.fillStyle = '#f3ad7c'
    ctx.fillText(title[i], 1, -412, 51)
    ctx.fillStyle = '#693021'
    ctx.fillText(title[i], 0, -415, 51)
    ctx.restore()
  }
}

// Relief in the repeating terracotta frieze. The shadow offset keeps the
// interlaced leaf pattern legible after mipmapping.
function relief(ctx: Pen) {
  ctx.fillStyle = '#8c3b24'
  ctx.fillRect(0, 0, 256, 256)
  for (const [y, ink] of [
    [9, '#5c2419'],
    [-4, '#eb976a'],
    [0, '#c36443'],
  ] as const) {
    ctx.save()
    ctx.translate(128, 128 + y)
    ctx.strokeStyle = ink
    ctx.lineWidth = 15
    ctx.beginPath()
    ctx.ellipse(0, 0, 114, 109, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.rotate(Math.PI * 0.17)
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(-110, 20, -55, -125, 0, -84)
      ctx.bezierCurveTo(42, -54, 5, -15, -9, -56)
      ctx.stroke()
      ctx.rotate(Math.PI / 2)
    }
    ctx.restore()
  }
}

// An original painted false facade for the back wall facing Berczy Park.
function trompeLoeil(ctx: Pen) {
  ctx.scale(2, 2)
  ctx.beginPath()
  ctx.moveTo(3, 12)
  ctx.quadraticCurveTo(165, 32, 481, 4)
  ctx.quadraticCurveTo(500, 305, 460, 475)
  ctx.lineTo(362, 440)
  ctx.quadraticCurveTo(155, 478, 32, 461)
  ctx.closePath()
  ctx.clip()
  ctx.fillStyle = '#ac9683'
  ctx.fillRect(0, 0, 512, 512)
  const rng = randomStream(1980)
  for (let row = 0; row < 5; row++) {
    const y = row * 93 + 24
    ctx.fillStyle = '#654f40'
    ctx.fillRect(0, y, 512, 7)
    ctx.fillStyle = '#d1baa2'
    ctx.fillRect(0, y - 4, 512, 4)
    for (let i = 0; i < 7; i++) {
      const x = i * 64 + 31
      ctx.fillStyle = '#77614f'
      ctx.fillRect(x, y + 8, 54, 85)
      ctx.fillStyle = '#dfcdb0'
      ctx.fillRect(x + 6, y + 8, 48, 79)
      ctx.fillStyle = '#514940'
      ctx.fillRect(x + 10, y + 12, 40, 71)
      ctx.fillStyle = rng() > 0.45 ? '#807866' : '#393634'
      ctx.fillRect(x + 18, y + 22, 32, 61)
      ctx.fillStyle = '#b8a692'
      ctx.fillRect(x + 29, y + 12, 2, 71)
      ctx.fillRect(x + 10, y + 48, 40, 2)
      ctx.fillStyle = '#574238'
      ctx.fillRect(x + 4, y + 87, 52, 4)
    }
  }
  for (let i = 0; i < 5500; i++) {
    ctx.fillStyle = rng() > 0.5 ? '#33251526' : '#fff3c315'
    ctx.fillRect(rng() * 512, rng() * 512, 1.2, 3)
  }
  for (const y of [28, 183, 336, 439]) {
    for (const x of [34, 242, 454]) {
      ctx.fillStyle = '#201a16'
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

export function finishes(street?: Texture) {
  const finish = (roughness: number, metalness = 0, map: Texture | null = null) =>
    new MeshStandardMaterial({ vertexColors: true, roughness, metalness, map })
  const brick = brickSurface(street)
  const slate = finish(0.68, 0.14)
  Object.assign(slate, masonry(true))
  const mural = finish(0.94, 0, drawn(1024, 1024, trompeLoeil))
  const name = finish(0.86, 0, drawn(1024, 512, inscription))
  mural.alphaTest = name.alphaTest = 0.5
  const lamp = finish(0.5)
  lamp.emissive.set(0xffcc85)
  lamp.emissiveIntensity = 1.7
  const stoneMap = drawn(512, 512, sandstone)
  const stone = finish(0.84, 0, stoneMap)
  stone.bumpMap = stoneMap
  stone.bumpScale = 0.002
  const room = finish(0.163, 0.09, drawn(256, 384, office))
  room.emissiveMap = room.map
  room.emissive.set(0x554331)
  return {
    brick,
    slate,
    mural,
    name,
    lamp,
    stone,
    room,
    sheer: finish(0.22, 0.07, drawn(256, 256, sheers)),
    plaque: finish(0.46, 0.17, drawn(512, 384, plaque)),
    metal: weathered(finish(0.46, 0.52), 0.38),
    verdigris: weathered(finish(0.58, 0.24), 0.58),
    glass: finish(0.12, 0.28),
    pub: finish(0.72, 0, drawn(512, 256, pub)),
    relief: finish(0.87, 0, drawn(256, 256, relief)),
  }
}
