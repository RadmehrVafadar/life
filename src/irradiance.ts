import { Data3DTexture, DataTexture, LinearFilter, RedFormat, Vector3 } from 'three'

// The two cascades share a pair of textures. Within each cascade the volume has
// eight slices of mean radiance, then eight slices of normalized first moments.
// Radiance alpha masks interiors. Moment alpha stores the sun's share of bounce.
// The third (single-channel) atlas packs ground solar luminance and night pools.
export const irradianceGLSL = /* glsl */ `
uniform highp sampler3D uTorontoVolume;
uniform sampler2D uTorontoGround;
uniform sampler2D uTorontoAux;
uniform float uBakeSun;
uniform vec3 uTorontoCity;
uniform vec3 uTorontoDetail;

// The bake stores irradiance from both the sun and sky. As the sun moves away
// from its reference direction, subtract its measured luminance using the
// reference colour. Preserve the original energy exactly at full alignment.
vec3 torontoSunCorrection(vec3 light, float code, float mask) {
  float loss = (1.0 - uBakeSun) * code * (255.0 / 64.0) / max(mask, 0.001);
  return light - min(light * 0.96, vec3(1.39, 0.96, 0.59) * loss);
}

// Night values are cosine-weighted illuminance of the ground. Fade their
// contribution on the lower facade instead of projecting pools up the towers.
vec3 torontoNight(vec3 p) {
  vec2 detail = (p.xz - uTorontoDetail.xy) / uTorontoDetail.z;
  vec2 edge = abs(detail - 0.5);
  float blend = smoothstep(0.42, 0.5, max(edge.x, edge.y));
  float cityLight = 0.0;
  float localLight = 0.0;
  if (p.y < 9.0 && blend > 0.0) {
    vec2 uv = (p.xz - uTorontoCity.xy) / uTorontoCity.z;
    vec2 margin = vec2(0.5) / vec2(textureSize(uTorontoAux, 0));
    vec2 coord = vec2(uv.x * (2.0 / 3.0), uv.y);
    cityLight = textureLod(uTorontoAux, clamp(coord, margin, vec2(2.0 / 3.0, 1.0) - margin), 0.0).r;
  }
  if (p.y < 9.0 && blend < 1.0) localLight = textureLod(uTorontoAux, (detail + 2.0) / 3.0, 0.0).r;
  float e = mix(localLight * localLight, cityLight * cityLight, blend) * (255.0 * 255.0 / 1600.0);
  return vec3(1.0, 0.68, 0.39) * e * (1.0 - smoothstep(0.1, 9.0, p.y));
}

vec3 torontoGrid(vec3 p, vec3 n, vec3 bounds, float cascade) {
  vec2 uv = (p.xz - bounds.xy) / bounds.z;
  float street = smoothstep(0.55, 0.95, n.y) * (1.0 - smoothstep(0.16, 0.7, p.y));
  vec3 floorGI = vec3(0.0);
  if (street > 0.0) {
    vec2 texel = vec2(0.5, 1.0) / vec2(textureSize(uTorontoGround, 0));
    vec2 coord = clamp(uv, texel, 1.0 - texel);
    vec4 lightmap = textureLod(uTorontoGround, vec2(coord.x, (coord.y + cascade) * 0.5), 0.0);
    floorGI = lightmap.rgb * (1.25 / max(lightmap.a, 0.001));
    if (uBakeSun < 1.0) {
      float solar = textureLod(uTorontoAux, (coord + vec2(2.0, cascade)) / 3.0, 0.0).r;
      floorGI = torontoSunCorrection(floorGI, solar, lightmap.a);
    }
    street *= smoothstep(0.02, 0.15, lightmap.a);
  }

  vec3 gi = floorGI;
  if (street < 1.0) {
    // The probe rows are at 1, 4, 10, 22, 46, 94, 190 and 382 metres.
    vec3 dimensions = vec3(textureSize(uTorontoVolume, 0));
    float slices = dimensions.z * 0.25;
    float layer = clamp(log2((max(p.y, 1.0) + 2.0) / 3.0), 0.0, slices - 1.0);
    vec2 surfaceOffset = n.xz * min(0.55 / dimensions.x, 7.0 / bounds.z);
    vec3 coord = vec3(uv + surfaceOffset, (layer + 0.5) / dimensions.z + cascade * 0.5);
    vec4 radiance = textureLod(uTorontoVolume, coord, 0.0);
    vec4 moment = textureLod(uTorontoVolume, coord + vec3(0.0, 0.0, 0.25), 0.0);
    float weight = max(radiance.a, 0.001);
    vec3 lobe = (moment.rgb / weight - 0.5) * 4.0;
    vec3 mean = torontoSunCorrection(radiance.rgb * (1.25 / weight), moment.a, weight);
    gi = mean * max(0.15, 1.0 + dot(n, lobe));
    // Narrow alleys can be smaller than one city probe cell.
    gi = mix(vec3(0.14, 0.16, 0.20), gi, smoothstep(0.01, 0.15, radiance.a));
  }
  return mix(gi, floorGI, street);
}

// Returns diffuse irradiance divided by pi. Direct sunlight is evaluated separately.
vec3 torontoIrradiance(vec3 worldPosition, vec3 worldNormal) {
  vec2 edge = abs((worldPosition.xz - uTorontoDetail.xy) / uTorontoDetail.z - 0.5);
  float blend = smoothstep(0.42, 0.5, max(edge.x, edge.y));
  vec3 detail = vec3(0.0);
  vec3 city = vec3(0.0);
  if (blend < 1.0) detail = torontoGrid(worldPosition, worldNormal, uTorontoDetail, 1.0);
  if (blend > 0.0) city = torontoGrid(worldPosition, worldNormal, uTorontoCity, 0.0);
  return mix(detail, city, blend);
}
`

export async function decodeIrradiance(response: Response) {
  if (!response.ok || !response.body) throw new Error(`Cannot load irradiance (${response.status})`)
  const stream = response.body.pipeThrough(new DecompressionStream('deflate'))
  const bytes = await new Response(stream).arrayBuffer()
  const header = new Float32Array(bytes, 0, 8)
  const [size, layers] = header
  const groundSize = size * 3
  const groundOffset = header.byteLength + size * size * layers * 4 * 4
  const auxOffset = groundOffset + groundSize * groundSize * 2 * 4
  const auxSize = groundSize * 3
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    layers !== 8 ||
    !header.every(Number.isFinite) ||
    header[4] <= 0 ||
    header[7] <= 0 ||
    bytes.byteLength !== auxOffset + auxSize * auxSize
  ) {
    throw new Error('Unexpected Toronto lighting layout')
  }

  const volume = new Data3DTexture(
    new Uint8Array(bytes, header.byteLength, groundOffset - header.byteLength),
    size,
    size,
    layers * 4,
  )
  const ground = new DataTexture(
    new Uint8Array(bytes, groundOffset, auxOffset - groundOffset),
    groundSize,
    groundSize * 2,
  )
  const aux = new DataTexture(new Uint8Array(bytes, auxOffset), auxSize, auxSize, RedFormat)
  for (const texture of [volume, ground, aux]) {
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter
    texture.needsUpdate = true
  }
  return {
    uniforms: {
      uTorontoVolume: { value: volume },
      uTorontoGround: { value: ground },
      uTorontoAux: { value: aux },
      uBakeSun: { value: 1 },
      uTorontoCity: { value: new Vector3().fromArray(header, 2) },
      uTorontoDetail: { value: new Vector3().fromArray(header, 5) },
    },
    dispose() {
      volume.dispose()
      ground.dispose()
      aux.dispose()
    },
  }
}

export async function loadIrradiance(baseUrl = `${import.meta.env.BASE_URL}lighting/`) {
  return decodeIrradiance(await fetch(`${baseUrl}irradiance.bin`))
}
