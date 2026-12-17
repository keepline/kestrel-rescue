import { blend, hex } from '../core/color'
import type { Frame } from '../core/frame'
import { C, H, S, TAU, W, bayer, clamp, hash, mix, mod, noise, smooth } from '../core/math'
import type { Blast, Flight } from '../game/state'
import { windSample, type WindGrid } from '../wind/field'

const ember = hex('#fe6b32'), flame = hex('#ffb530'), core = hex('#fff5bb')
const red = hex('#c53421'), ash = hex('#1c2a38'), soot = hex('#354656'), haze = hex('#657989')
const snow = hex('#f0f7ff'), dust = hex('#ffdb99'), straw = hex('#cad964')
const sample = windSample()

export function particles(f: Frame, g: Flight, wind: WindGrid) {
  const grass = g.biome === 'grass', ice = g.biome === 'arctic'
  const color = grass ? straw : ice ? snow : dust
  for (const v of wind.vortices) {
    if (v.strength < 0.04) continue
    const n = grass ? 85 : 670
    for (let i = 0; i < n; i++) {
      const h = hash(i, v.sign, 5), life = mod(hash(i, 4) + g.time * (0.42 + h * 0.68), 1)
      const a = hash(i, 11) * TAU + v.sign * (g.time * 0.71 + life * 0.79)
      const r = v.radius * (0.74 + 0.48 * life + (h - 0.5) * 0.29)
      const x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r
      const z = 1.8 + (grass ? 12 : 22) * Math.sin(life * Math.PI) * (0.25 + h) * v.strength
      wind.sample(x, y * S, sample)
      const opacity = clamp(Math.sin(life * Math.PI) * v.strength * 1.65)
      const dx = x + sample.x * life, dy = y + sample.y * life
      f.point(dx, dy, z, color, opacity)
      if (h > 0.45) f.point(dx + sample.x * 0.45, dy + sample.y * 0.45, z - 0.3, color, opacity * 0.7)
      if (!grass && h > 0.81) {
        f.point(dx + 1, dy, z + 0.4, color, opacity * 0.56)
        f.point(dx, dy, z + 1.6, color, opacity * 0.44)
      }
    }
    // Narrow tangential streaks catch the light at the tips of the vortex.
    for (let i = 0; i < 52; i++) {
      const age = mod(g.time * 0.62 + hash(i, 99), 1)
      const a = TAU * hash(i, 82) + v.sign * (age * 0.92 + g.time * 0.42)
      const radius = v.radius * (0.85 + age * 0.29 + hash(i, 31) * 0.08)
      const z = 2 + 4 * hash(i, 7)
      for (let j = 0; j < 6; j++) {
        const angle = a + j * 0.023 * v.sign
        const x = v.x + radius * Math.cos(angle), y = v.y + radius * Math.sin(angle)
        f.point(x, y, z, color, (0.85 - j * 0.12) * Math.sin(age * Math.PI) * v.strength)
      }
    }
  }
  if (ice) for (let i = 0; i < 370; i++) {
    const x = f.left + mod(hash(i, 7) * W + g.time * (9 + hash(i, 2) * 18) - f.left, W)
    const gy = f.top + mod(hash(i, 6) * H + g.time * 3 - f.top, H)
    wind.sample(x, gy, sample)
    f.point(x + sample.x * 3, gy / S + sample.y * 3, 3 + hash(i, 1) * 11, snow, 0.81)
  }
  for (const b of g.blasts) explosion(f, b, g.blasts)
}

// Both billboards are perpendicular to the view ray. Their pixels have the
// physical depth of the centre, including when the aircraft crosses the plume.
function smoke(f: Frame, x: number, y: number, z: number, r: number, opacity: number, heat: number) {
  const cx = Math.round(x) - f.left, cy = Math.round(y * S - z * C) - f.top
  const radius = Math.ceil(r), d = y * C + z * S
  for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) {
    const dx = cx + i, dy = cy + j
    if (dx < 0 || dx >= W || dy < 0 || dy >= H) continue
    const rr = (i * i + j * j) / (r * r), threshold = bayer(f.left + dx, f.top + dy)
    if (rr > 0.86 + 0.24 * threshold || threshold > opacity) continue
    const value = 1 - rr * 0.52 - (i + j) * 0.34 / r + (threshold - 0.5) * 0.19
    let color = value > 1.09 ? haze : value > 0.76 ? soot : ash
    if (heat > 0) color = blend(color, ember, heat * clamp((j / r + 0.35) * 0.7))
    f.put(dx, dy, d, color, 0.42 + 0.58 * opacity)
  }
}

function fireball(f: Frame, x: number, y: number, z: number, r: number, t: number) {
  const cx = Math.round(x) - f.left, cy = Math.round(y * S - z * C) - f.top
  const size = Math.ceil(1.35 * r), d = y * C + z * S
  const cooling = smooth(0.48, 0.67, t)
  // Advect two scales of turbulence up through a single hot core. Separate
  // overlapping spheres would hide the centre behind their darker edges.
  for (let j = -size; j <= size; j++) for (let i = -size; i <= size; i++) {
    const u = i / r, v = j / r
    const rr = u * u + v * v
    if (rr > 1.8) continue
    const lobes = noise(2.7 * u + 0.4, 2.3 * v + t * 5, 9) - 0.5
    const tongues = noise(6.5 * u, 4 * v + t * 9, 17) - 0.5
    const heat = 1 - rr + lobes * (0.36 + rr * 0.74) + tongues * 0.46 - cooling * 0.8
    if (heat <= 0) continue
    f.put(cx + i, cy + j, d, heat > 0.76 ? core : heat > 0.44 ? flame : heat > 0.14 ? ember : red)
  }
}

function explosion(f: Frame, b: Blast, blasts: readonly Blast[]) {
  const t = b.age
  if (t < 0) {
    const u = clamp(1 + t / 0.125), v = Math.max(0, u - 0.22)
    f.line(mix(b.from.x, b.x, v), mix(b.from.y, b.y, v), b.height * (1 - v),
      mix(b.from.x, b.x, u), mix(b.from.y, b.y, u), b.height * (1 - u), core)
    if (u < 0.54) fireball(f, b.from.x, b.from.y, b.height, 3, 0)
    return
  }
  if (t < 0.67) {
    const r = (9 + 4 * smooth(0, 0.16, t)) * (1 - smooth(0.47, 0.71, t))
    fireball(f, b.x, b.y, 9 + 14 * t, r, t)
  }
  // Reignition at the same spot ends the old emitter. Puffs that have already
  // left the ground keep rising and depth-testing normally.
  let emissionEnd = Infinity
  for (const next of blasts) {
    if (next.age < 0 || next.age >= t) continue
    if ((next.x - b.x) ** 2 + (next.y - b.y) ** 2 < 12 ** 2)
      emissionEnd = Math.min(emissionEnd, t - next.age)
  }
  // Stagger emission so the first hot cloud rises above a narrower trail.
  for (let i = 0; i < 24; i++) {
    const delay = hash(i, 8), emittedAt = 0.38 + delay * 0.63
    const age = t - emittedAt
    if (emittedAt >= emissionEnd || age <= 0 || age >= 1.55) continue
    const radius = (4 + hash(i, 45) * 5 - delay * 3) * smooth(0, 0.19, age) * (1 + age * 0.51)
    const x = b.x + 13 * age + (hash(i, 32) - 0.5) * (9 + age * 9) + Math.sin(age * 6 + i) * 2
    const y = b.y + (hash(i, 17) - 0.5) * 10
    const z = 5 + age * (48 - delay * 24 + hash(i, 11) * 15)
    smoke(f, x, y, z, radius, 1 - smooth(0.29, 1.55, age), 1 - smooth(0.46, 0.86, t))
  }
  if (t > 0.95) return
  for (let i = 1; i <= 52; i++) {
    const a = i * 2.4, v = 48 + hash(i, 6) * 82, vz = 50 + hash(i, 9) * 90
    const z = vz * t - 148 * t * t
    if (z <= 0) continue
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v, x = b.x + dx * t, y = b.y + dy * t
    const trail = Math.max(0, t - 0.042 * (1 - smooth(0.16, 0.64, t)))
    f.line(x, y, z, b.x + dx * trail, b.y + dy * trail, vz * trail - 148 * trail * trail,
      t < 0.38 && i % 3 ? flame : ember)
    f.point(x, y, z, t < 0.32 ? core : flame)
  }
}
