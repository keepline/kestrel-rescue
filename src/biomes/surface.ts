import { blend, hex, shade } from '../core/color'
import { H, S, W, bayer, clamp, hash, mod } from '../core/math'
import type { Frame } from '../core/frame'
import type { Flight } from '../game/state'
import { groundDepth, windSample, type WindGrid } from '../wind/field'
import { drawGrass } from './grass'
import { firelight, lightDuration, lightRadius } from './firelight'
import { MH, MW, Terrain, WATER, mapX, mapY } from './terrain'
import { arctic, desert, type Biome } from './palette'

const shimmer = hex('#bce5d9'), honey = hex('#ffbb4a')
const field = windSample()
const mask = new Uint8Array(W * H)
const maps = new Map<Biome, Terrain>()

export function surface(frame: Frame, wind: WindGrid, game: Flight) {
  const biome = game.biome
  let map = maps.get(biome)
  if (!map) {
    map = new Terrain(biome)
    maps.set(biome, map)
  }
  const t = game.time, sx = mapX(frame.left)
  for (let y = 0; y < H; y++) {
    const gy = y + frame.top, row = mapY(gy) * MW, d = groundDepth(gy)
    const mist = 0.13 * Math.max(0, 1 - y / 74) ** 2
    for (let x = 0; x < W; x++) {
      const k = y * W + x, m = row + (sx + x) % MW, gx = x + frame.left
      let color = map.base[m]
      mask[k] = map.mask[m]
      if (biome === 'grass') {
        if (mask[k] === WATER && map.pattern[m] > 0.78) {
          const glint = Math.sin(t * 2.7 + gy * 0.45 + gx * 0.14 + map.pattern[m] * 6)
          if (glint > 0.66) color = blend(color, shimmer, glint * 0.58)
        }
      } else {
        wind.sample(gx, gy, field)
        const eye = clamp(field.eye * 1.56), rim = clamp(field.rim * 1.46)
        const grain = bayer(gx, gy)
        if (biome === 'desert') {
          const ridge = Math.sin(map.pattern[m] - t * 0.65 - field.x * 0.6 + field.y * 0.4)
          color = shade(color, 1 + (ridge > 0.75 ? 0.081 : ridge < -0.52 ? -0.063 : 0))
          if (mist) color = blend(color, desert[4], mist * 3.7)
        } else if (map.pattern[m] > 1.1 && grain < 0.23) color = arctic[4]
        if (eye) color = blend(color, map.exposed[m], clamp(eye + (grain - 0.5) * eye * (1 - eye)))
        if (rim > 0.05) color = blend(color, biome === 'desert' ? hex('#f8d290') : hex('#e1f7ff'),
          clamp(rim * (0.49 + 0.53 * grain)))
      }
      frame.color[k] = color
      frame.depth[k] = d
    }
  }
  for (const b of game.blasts) {
    if (b.age < 0 || b.age >= lightDuration) continue
    const cx = b.x - frame.left, cy = b.y * S - frame.top
    for (let y = Math.max(0, Math.ceil(cy - lightRadius * S)); y < Math.min(H, cy + lightRadius * S); y++) {
      const gy = frame.top + y
      for (let x = Math.max(0, Math.ceil(cx - lightRadius)); x < Math.min(W, cx + lightRadius); x++) {
        const gx = x + frame.left, d2 = (gx - b.x) ** 2 + (gy / S - b.y) ** 2, k = y * W + x
        const a = firelight(d2, b.age, bayer(gx, gy), biome === 'grass' ? 0.42 : 0.82)
        if (a) frame.color[k] = blend(frame.color[k], honey, a)
      }
    }
  }
  if (biome === 'grass') return drawGrass(frame, map, wind, game, mask)
  for (let n = 0; n < (biome === 'arctic' ? 164 : 330); n++) {
    const ax = hash(n, 13) * MW - MW / 2, ay = hash(n, 25) * MH - MH / 2
    const x = mod(ax - frame.left, MW), y = mod(ay - frame.top, MH)
    if (x > W || y > H) continue
    const gx = x + frame.left, gy = y + frame.top
    wind.sample(gx, gy, field)
    for (let i = -2; i <= 2; i++) {
      const z = 2 + 6 * hash(i, n)
      frame.line(gx, gy / S, 0, gx + i + field.x * 1.3, gy / S + field.y, z,
        biome === 'desert' ? (i & 1 ? desert[3] : desert[2]) : (i & 1 ? arctic[1] : arctic[3]))
    }
  }
  return 0
}
