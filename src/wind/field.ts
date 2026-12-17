import { C, H, S, W, clamp, mix, smooth, type Vec } from '../core/math'
import { hub, WING, type Flight } from '../game/state'
import type { Frame } from '../core/frame'

export interface Vortex extends Vec { sign: number; strength: number; radius: number }
export interface Pulse extends Vec { age: number }
export interface Wind extends Vec { eye: number; rim: number }
export function washStrength(altitude: number, rpm: number) {
  return rpm * rpm / (1 + (altitude / 45) ** 2)
}
export function rotors(f: Flight): Vortex[] {
  return [-1, 1].map(sign => ({
    ...hub(f, sign), sign, strength: washStrength(f.altitude, f.rpm) * Math.sin(f.tilt),
    radius: WING * (0.91 + 0.09 * smooth(0, 21, f.altitude)),
  }))
}

export function springWind(x: number, y: number, t: number) {
  const wave = Math.sin(x * 0.044 + y * 0.023 - t * 1.6)
  const noise = Math.sin(0.109 * y - x * 0.056 + t * 2.3)
  return {
    x: 0.69 + 0.24 * wave + 0.09 * noise,
    y: 0.23 * Math.sin(0.43 * t + 0.015 * x) + 0.14 * wave + 0.08 * noise
  }
}

// Tangential core and outward annulus. The strongest footprint drives exposure,
// while velocities add (including at the narrow join between the two rings).
export function windField(x: number, y: number, t: number,
  vortices: readonly Vortex[] = [], pulses: readonly Pulse[] = []): Wind {
  const wind = springWind(x, y, t)
  let vx = wind.x, vy = wind.y, eye = 0, rim = 0
  for (const v of vortices) {
    const dx = x - v.x, dy = y - v.y, d2 = dx * dx + dy * dy
    if (d2 > v.radius * v.radius * 2.25) continue
    const d = Math.sqrt(d2), r = d / v.radius
    const phase = 0.08 * (dx + dy) - v.sign * t * 2.2
    const u = r + 0.022 * Math.sin(phase) + 0.015 * Math.cos(0.17 * dy - phase)
    const core = 1 - smooth(0.62, 1.015, u)
    const edge = 1 - smooth(0.01, 0.235, Math.abs(u - 1))
    const a = v.strength / Math.max(d, 4)
    const swirl = a * v.sign * (4.9 * core + 2.2 * edge)
    const radial = a * (3.9 * edge + 1.65 * core)
    vx += dx * radial - dy * swirl
    vy += dy * radial + dx * swirl
    eye = Math.max(eye, core * v.strength)
    rim = Math.max(rim, edge * v.strength)
  }
  for (const p of pulses) {
    if (p.age < 0 || p.age >= 0.84) continue
    const dx = x - p.x, dy = y - p.y, d = Math.sqrt(dx * dx + dy * dy)
    const a = (1 - smooth(2, 14, Math.abs(d - 98 * p.age))) * (1 - p.age / 0.84) * 7 / Math.max(1, d)
    vx += dx * a
    vy += dy * a
  }
  return { x: vx, y: vy, eye, rim }
}

// Samples stay anchored to a 4 px world grid. Reuse the previous cells when
// scrolling so the delayed grass tips do not follow the camera.
const STEP = 4, NX = W / STEP + 6, NY = H / STEP + 6
const buffer = () => new Float32Array(NX * NY * 4)
export class WindGrid {
  private data = buffer()
  private last = buffer()
  private originX = Infinity
  private originY = Infinity
  vortices: Vortex[] = []
  update(frame: Frame, f: Flight, dt: number) {
    const x0 = Math.floor(frame.left / STEP) - 2, y0 = Math.floor(frame.top / STEP) - 2
    const prev = this.data
    this.data = this.last
    this.last = prev
    this.vortices = rotors(f)
    const a = 1 - Math.exp(-dt * 13)
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const x = i + x0, y = j + y0
        const v = windField(x * STEP, y * STEP / S, f.time, this.vortices, f.blasts)
        const k = (j * NX + i) * 4
        const ox = x - this.originX, oy = y - this.originY, old = (oy * NX + ox) * 4
        const valid = ox >= 0 && ox < NX && oy >= 0 && oy < NY
        this.data[k] = valid ? mix(prev[old], v.x, a) : v.x
        this.data[k + 1] = valid ? mix(prev[old + 1], v.y, a) : v.y
        this.data[k + 2] = v.eye
        this.data[k + 3] = v.rim
      }
    }
    this.originX = x0
    this.originY = y0
  }

  // gx, gy are projected ground coordinates. Caller reuses the output in hot loops.
  sample(gx: number, gy: number, out: Wind) {
    const u = gx / STEP - this.originX, v = gy / STEP - this.originY
    const i = clamp(Math.floor(u), 0, NX - 2), j = clamp(Math.floor(v), 0, NY - 2)
    const k = (j * NX + i) * 4, d = this.data, b = k + NX * 4
    const fx = clamp(u - i), fy = clamp(v - j)
    const ul = (1 - fx) * (1 - fy), ur = fx * (1 - fy), bl = (1 - fx) * fy, br = fx * fy
    out.x = d[k] * ul + d[k + 4] * ur + d[b] * bl + d[b + 4] * br
    out.y = d[k + 1] * ul + d[k + 5] * ur + d[b + 1] * bl + d[b + 5] * br
    out.eye = d[k + 2] * ul + d[k + 6] * ur + d[b + 2] * bl + d[b + 6] * br
    out.rim = d[k + 3] * ul + d[k + 7] * ur + d[b + 3] * bl + d[b + 7] * br
  }
}
export const windSample = (): Wind => ({ x: 0, y: 0, eye: 0, rim: 0 })
export const groundDepth = (gy: number) => gy * C / S
