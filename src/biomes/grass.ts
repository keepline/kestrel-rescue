import { blend, hex, shade } from '../core/color'
import { C, H, S, W, bayer, clamp, hash, mod, TAU } from '../core/math'
import type { Frame } from '../core/frame'
import type { Flight } from '../game/state'
import { windSample, type WindGrid } from '../wind/field'
import { LAND, MW, WATER, mapX, mapY, streamCenter, type Terrain } from './terrain'
import { grass } from './palette'
import { firelight, lightDuration, lightRadius } from './firelight'

const stems = ['#203f2c', '#264932', '#2e5638', '#396342', '#46704a', '#54804c', '#74954e', '#8da953'].map(hex)
const tips = ['#335839', '#416a43', '#517d49', '#608d4c', '#75a14f', '#8dab55', '#a8bc60', '#bec96b'].map(hex)
const shadeRoots = stems.map(c => shade(c, 0.72))
const gold = hex('#ffce63'), amber = hex('#e78b32'), lime = hex('#cede64'), pale = hex('#ffef99')
const depths = hex('#0a2522'), wake = hex('#206054'), foam = hex('#d9fff2')
const sample = windSample()

// Rasterize each segment against the receiving pixel's mask as well as the
// root's mask. A blade leaning sideways can never cross the pebble boundary.
function segment(f: Frame, mask: Uint8Array, x: number, y: number, d: number,
  x1: number, y1: number, d1: number, color: number) {
  const n = Math.max(1, Math.abs(x1 - x), Math.abs(y1 - y))
  for (let p = 1; p <= n; p++) {
    const sx = Math.round(x + (x1 - x) * p / n), sy = Math.round(y + (y1 - y) * p / n)
    if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue
    const idx = sy * W + sx, depth = d + (d1 - d) * p / n
    if (mask[idx] !== LAND || depth < f.depth[idx]) continue
    f.depth[idx] = depth
    f.color[idx] = color
  }
}

export function drawGrass(f: Frame, land: Terrain, wind: WindGrid, game: Flight, mask: Uint8Array) {
  let visible = 0
  const t = game.time, blasts = game.blasts.filter(b => b.age >= 0 && b.age < lightDuration)
  const maxY = f.top + H + 8, maxX = f.left + W + 8
  for (let cy = (f.top - 8) & ~1; cy < maxY; cy += 2) {
    for (let cx = (f.left - 8) & ~1; cx < maxX; cx += 2) {
      const mx = mapX(cx), my = mapY(cy), random = hash(mx, my, 2)
      // 1.25 roots per 2x2 cell, staggered to avoid rows in the wind.
      const count = random < 0.25 ? 2 : 1
      for (let q = 0; q < count; q++) {
        const r = hash(mx, my, 7 + q), s = hash(mx, my, 12 + q)
        const ox = Number(r > 0.5), oy = Number(s > 0.5)
        const gx = cx + ox, gy = cy + oy, k = (my + oy) * MW + mx + ox
        if (land.mask[k] !== LAND) continue
        const x = gx - f.left, y = gy - f.top
        if (x >= 0 && x < W && y >= 0 && y < H) visible++
        wind.sample(gx, gy, sample)
        const vx = sample.x, vy = sample.y, speed2 = vx * vx + vy * vy
        const length = 4.6 + (r * 13 % 1) * 3.9
        const bend = length / Math.sqrt(2.3 + speed2)
        const dx = vx * bend + (s - 0.5) * 1.85
        const dy = vy * bend
        const h = length / Math.sqrt(1 + speed2 * 0.53)
        const tone = land.tone[k], threshold = bayer(gx, gy)
        const eye = clamp(sample.eye * 1.52), rim = clamp(sample.rim * 1.37)
        let root = shadeRoots[tone], stem = stems[tone], tip = tips[tone]
        if (eye > 0.01) {
          root = blend(root, grass[2], eye)
          stem = blend(stem, depths, eye)
          tip = blend(tip, blend(depths, wake, s * 0.78), eye)
        }
        // Anisotropic glints depend on the bent tangent and view direction.
        if (rim > 0.04) {
          const viewDot = (dy * C + h * S) / length
          const sheen = clamp(1 - viewDot * viewDot) ** 3
          const gloss = clamp(rim * (0.82 + 0.56 * sheen + r * 0.34) - 0.21 * threshold)
          root = blend(root, lime, gloss * 0.22)
          stem = blend(stem, lime, gloss * 0.73)
          tip = blend(tip, s + sheen * 0.53 > 0.95 ? pale : lime, gloss)
        }
        for (const b of blasts) {
          const bx = b.x - gx, by = b.y - gy / S, dist2 = bx * bx + by * by
          if (dist2 >= lightRadius * lightRadius) continue
          const toward = clamp(0.88 + 0.45 * (bx * dx + by * dy) / (length * Math.sqrt(dist2 + 1)), 0.5, 1.1)
          const warm = firelight(dist2, b.age, threshold, toward)
          tip = blend(tip, gold, warm)
          stem = blend(stem, amber, warm * 0.56)
        }
        const baseD = gy * C / S
        let px = x, py = y, pd = baseD
        for (let a = 1; a <= 3; a++) {
          const u = a / 3, curve = u * (0.48 + u * 0.52)
          const nx = x + Math.round(dx * curve)
          const ny = y + Math.round(dy * curve * S - h * u * C)
          const nd = baseD + dy * curve * C + h * u * S
          segment(f, mask, px, py, pd, nx, ny, nd, a === 1 ? root : a === 2 ? stem : tip)
          px = nx; py = ny; pd = nd
        }
        if (random > 0.991 && eye < 0.3 && px >= 0 && py >= 0 && px < W && py < H && mask[py * W + px] === LAND) {
          f.put(px, py, pd, s < 0.46 ? grass[5] : s < 0.72 ? grass[6] : pale)
        }
      }
    }
  }
  drawRipples(f, wind, mask, t)
  return visible
}

function drawRipples(f: Frame, wind: WindGrid, mask: Uint8Array, t: number) {
  for (let j = Math.floor((f.top - 30) / 19); j * 19 < f.top + H + 30; j++) {
    const gy = j * 19, gx = streamCenter(gy) + (hash(j, 0) - 0.5) * 21 +
      MW * Math.round((f.left + W / 2 - streamCenter(gy)) / MW)
    wind.sample(gx, gy, sample)
    const speed = Math.hypot(sample.x, sample.y)
    if (speed < 0.25) continue
    for (let r = 0; r < 3; r++) {
      const radius = mod(t * 6.4 + hash(j, 1) * 24 + r * 8, 24)
      const alpha = clamp(speed * 0.92) * (1 - radius / 25)
      for (let i = 0; i < radius * 6; i++) {
        const a = i / (radius * 6) * TAU
        const x = Math.round(gx + Math.cos(a) * radius) - f.left
        const y = Math.round(gy + Math.sin(a) * radius * S) - f.top
        const k = y * W + x
        if (x >= 0 && x < W && mask[k] === WATER && bayer(x + f.left, y + f.top) * 0.52 < alpha)
          f.color[k] = blend(f.color[k], foam, 0.42 + alpha * 0.54)
      }
    }
  }
}
