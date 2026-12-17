import { blend, hex, shade } from '../core/color'
import type { Frame } from '../core/frame'
import { C, H, S, W, clamp, hash, mod, type Vec } from '../core/math'
import type { Flight } from '../game/state'
import { windSample, type WindGrid } from '../wind/field'
import { arctic, desert, grass, type Biome } from './palette'
import { MH, MW, streamCenter } from './terrain'

const ink = hex('#12232c'), steel = hex('#415566'), pale = hex('#a0b0b3')
const orange = hex('#ff5836'), cream = hex('#fee4b6')
const bark = hex('#473836'), dark = hex('#142722')
const leaves = ['#102d29', '#164239', '#245942', '#39764a', '#60974e', '#94b751'].map(hex)
const stone = {
  grass: ['#142728', '#21363c', '#354751', '#52636a', '#829290', '#aac2a0'].map(hex),
  desert: ['#3b2a28', '#633d39', '#8c5346', '#aa7053', '#d2996f', '#f4c493'].map(hex),
  arctic: ['#192b71', '#384181', '#586faa', '#7295c1', '#b2c8e4', '#efe6f0'].map(hex),
}

export class Spring {
  x = 0
  y = 0
  vx = 0
  vy = 0
  update(v: Vec, dt: number) {
    while (dt > 0) {
      const h = Math.min(dt, 1 / 90)
      this.vx += ((v.x - this.x) * 70 - 9 * this.vx) * h
      this.vy += ((v.y - this.y) * 70 - 9 * this.vy) * h
      this.x += this.vx * h
      this.y += this.vy * h
      dt -= h
    }
  }
}

// Prop offsets use projected ground pixels. Heights remain in world units.
class Prop {
  constructor(readonly f: Frame, readonly x: number, readonly gy: number, readonly biome: Biome) { }
  dot(x: number, y: number, z: number, c: number) {
    this.f.point(this.x + x, (this.gy + y) / S, z, c)
  }
  line(x: number, y: number, z: number, x1: number, y1: number, z1: number, c: number) {
    this.f.line(this.x + x, (this.gy + y) / S, z, this.x + x1, (this.gy + y1) / S, z1, c)
  }
  shadow(x: number, y: number, rx: number, ry: number, strength: number) {
    const cx = Math.round(this.x + x) - this.f.left, cy = Math.round(this.gy + y) - this.f.top
    const c = stone[this.biome][0]
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      if (i * i / (rx * rx) + j * j / (ry * ry) > 1 || cx + i < 0 || cx + i >= W || cy + j < 0 || cy + j >= H) continue
      const k = (cy + j) * W + cx + i
      if (this.f.depth[k] < (this.gy + y + j) * C / S + 9)
        this.f.color[k] = blend(this.f.color[k], c, strength)
    }
  }
  box(x: number, y: number, w: number, l: number, z: number, h: number, c: number) {
    const front = shade(c, 0.51), top = shade(c, 1.15)
    for (let i = 0; i < w; i++) {
      this.line(x + i, y, z, x + i, y, z + h, i === w - 1 ? ink : front)
      this.line(x + i, y - l, z + h, x + i, y, z + h, i === w - 1 ? shade(c, 0.9) : top)
    }
    this.line(x, y, z + h, x + w - 1, y, z + h, c)
  }
}

function crag(p: Prop, ox: number, oy: number, r: number, seed: number) {
  const colors = stone[p.biome], snow = p.biome === 'arctic'
  const height = r * (p.biome === 'desert' ? 1.85 : 1.12)
  p.shadow(ox + Math.ceil(r * 0.43), oy + Math.ceil(r * 0.4), Math.ceil(r * 1.3), Math.ceil(r * 0.7), 0.56)
  // Trace the top surface once per column. Only its front edge needs a wall.
  for (let i = -r; i <= r; i++) {
    const u = i / r, split = 0.15 * Math.sin(seed + u * 5)
    const side = colors[1 + Number(i < 0) + Number(hash(i, seed) > 0.74)]
    let edge = -Infinity, last = 0
    for (let j = -r; j <= r; j++) {
      const v = j / (r * 0.77), h = hash(i, j, seed)
      const face = Math.max(Math.abs(u + v * 0.21), Math.abs(v - u * 0.22), Math.abs(u - v) * 0.67, Math.abs(u + v) * 0.73)
      if (face > 0.93 + h * 0.08 + split * 0.36) continue
      const z = Math.round(height * (1 - face * 0.48 - u * 0.18 + split * 0.4))
      const tone = face > 0.76 ? 2 : u + v * 0.85 < -0.26 ? 5 : u + v * 0.65 < 0.47 ? 4 : 3
      const cap = snow ? colors[tone < 3 ? 4 : 5] : colors[clamp(tone + (h > 0.89 ? 1 : 0), 1, 5)]
      if (edge === -Infinity) p.dot(ox + i, oy + j, z, cap)
      else p.line(ox + i, oy + edge, last, ox + i, oy + j, z, cap)
      edge = j
      last = z
    }
    if (edge === -Infinity) continue
    p.line(ox + i, oy + edge, 0, ox + i, oy + edge, last, side)
    if (p.biome === 'desert' && last > 5) p.dot(ox + i, oy + edge, Math.floor(last * 0.45), colors[1])
  }
}

function rocks(p: Prop, r: number, seed: number) {
  for (let i = 0; i < (r > 12 ? 9 : 5); i++) {
    const s = Math.max(2, Math.floor(r * (0.18 + hash(i, seed, 7) * 0.68)))
    const x = Math.round((hash(i, seed) - 0.5) * r * 3.35), y = Math.round((hash(i, seed, 4) - 0.5) * r * 1.6)
    crag(p, x, y, s, i + seed)
  }
  crag(p, 0, 0, r, seed + 6)
}

function tree(p: Prop, w: Spring, seed: number, scale: number) {
  const bend = w.x * 2.5, lean = w.y * 2.3
  const h = 42 * scale, r = Math.round(18 * scale)
  p.shadow(11, 9, r + 3, r - 1, 0.57)
  p.shadow(4, 4, 7, 5, 0.61)
  for (let i = -2; i <= 2; i++) p.line(i, 0, 0, i + bend, lean, h, i < 0 ? bark : dark)
  for (let n = 0; n < 17; n++) {
    const a = n * 2.4, u = Math.sqrt(n / 17), rx = Math.round((6 + hash(seed, n) * 4) * scale)
    const x = Math.round(Math.cos(a) * r * u + bend * (1.05 + 0.36 * Math.sin(n)))
    const y = Math.round(Math.sin(a) * r * u * 0.79 + lean), z = h * (1.04 - 0.35 * u) + hash(n, seed) * 7
    p.line(0, 0, h * 0.37, x, y, z, dark)
    for (let j = -rx; j <= rx; j++) for (let i = -rx; i <= rx; i++) {
      const d = (i * i + j * j) / (rx * rx), q = hash(i, j, n + seed)
      if (d > 0.77 + q * 0.39) continue
      const lift = rx * (1 - d) * 0.8
      const value = 3.44 - (i + j) * 0.16 - 1.9 * d + q * 1.53 - (x + y) * 0.048 - u * 0.42
      const c = leaves[clamp(Math.floor(value), 0, 5)]
      p.line(x + i, y + j, z - 1, x + i, y + j, z + Math.round(lift), c)
      if (q > 0.68) p.dot(x + i + 1, y + j, z + Math.round(lift) + 1, c)
    }
  }
}

function signal(p: Prop, w: Spring, t: number) {
  const height = 43, grassland = p.biome === 'grass'
  p.shadow(3, 3, 6, 3, 0.64)
  p.box(-2, 2, 5, 4, 0, 4, steel)
  p.line(0, 0, 1, 0, 0, height, ink)
  p.line(-1, 0, 4, -1, 0, height - 1, pale)
  for (let z = 4; z < height; z += 9) p.line(0, 0, z, 0, 0, z + 3, orange)
  const speed = Math.hypot(w.x, w.y)
  const dx = w.x / (0.26 + speed), dy = w.y / (0.26 + speed)
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, x = dx * i, y = dy * i * S + Math.sin(t * 5 - i * 0.4) * u * 1.7
    const z = height - 3 - 8 * u / (0.86 + speed) + Math.sin(t * 4 - u * 6) * u * 2
    const size = grassland ? 7 - 4 * u : 9 - 2 * u
    const c = grassland && Math.floor(i / 5) % 2 ? cream : orange
    p.line(x, y, z - size, x, y, z + size, shade(c, 0.78))
    p.line(x, y, z - size * 0.4, x, y, z + size, c)
    p.dot(x, y, z + size, grassland ? cream : arctic[4])
  }
  p.dot(0, 0, height + 3, cream)
}

function post(p: Prop) {
  const snow = p.biome === 'arctic', sand = p.biome === 'desert'
  const edge = snow ? arctic[2] : sand ? desert[1] : grass[4]
  const wall = snow ? arctic[3] : sand ? desert[2] : steel
  const cap = snow ? arctic[4] : sand ? desert[0] : pale
  p.shadow(9, 8, 36, 15, 0.55)
  // Broken perimeter walls around a raised equipment pad.
  p.box(-24, 9, 50, 26, 0, 4, edge)
  p.box(-26, 9, 5, 27, 0, 11, wall)
  p.box(-24, -13, 48, 5, 3, 8, wall)
  p.box(20, 6, 6, 22, 2, 7, wall)
  for (let i = 0; i < 8; i++) {
    p.box(-23 + i * 6, -14, 5, 3, 11, 1, edge)
    if (i < 4) p.box(-25, 8 - i * 6, 4, 5, 11, 1, edge)
  }
  p.box(-19, 5, 12, 12, 4, 9, wall)
  for (let i = 0; i < 4; i++) p.box(-18 + i * 3, 4, 1, 10, 13, 1, ink)
  p.box(-7, 7, 20, 5, 4, 2, ink)
  for (let i = 0; i < 5; i++) p.line(-6 + i * 4, 7, 6, -4 + i * 4, 3, 6, cap)
  p.box(11, 7, 9, 8, 4, 6, edge)
  p.box(12, 7, 2, 8, 10, 1, orange)
  p.box(14, 7, 3, 8, 10, 1, cap)
  p.line(-18, -11, 8, -14, -9, 48, ink)
  p.line(-14, -9, 46, -4, -11, 8, steel)
  p.line(-14, -9, 42, -24, -4, 12, steel)
  p.line(-19, -9, 40, -9, -9, 40, pale)
  p.line(-14, -9, 44, -14, -9, 53, ink)
  p.line(-14, -9, 49, -14, -9, 53, orange)
  p.dot(-14, -9, 53, cream)
  if (snow) {
    p.box(-3, 0, 12, 10, 4, 11, steel)
    p.box(0, -3, 5, 4, 15, 16, pale)
    for (let i = -15; i <= 15; i++) {
      const w = Math.sqrt(225 - i * i)
      for (let j = -Math.floor(w); j <= w; j++) {
        const z = 39 - i * 0.79 + (i * i + j * j) * 0.024
        const c = i * i + j * j > 190 ? arctic[4] : j > 3 ? arctic[3] : arctic[2]
        p.dot(3 + i * 0.75, -4 + j * 0.72, z, c)
        p.dot(3 + i * 0.75, -4 + j * 0.72, z - 4, steel)
      }
    }
    p.line(-6, -4, 51, -5, -6, 65, ink)
    p.line(10, -2, 38, -5, -6, 65, ink)
    p.line(-5, -6, 62, -5, -6, 66, orange)
  } else if (sand) {
    for (const x of [-1, 10]) for (const y of [-9, 0]) p.line(x, y, 4, x, y, 27, ink)
    p.line(-1, 0, 4, 10, 0, 26, steel)
    p.line(10, 0, 4, -1, 0, 26, steel)
    p.box(-5, 2, 21, 14, 26, 5, wall)
    p.box(-3, 0, 17, 10, 31, 9, ink)
    p.box(-5, 2, 21, 14, 40, 3, desert[5])
    p.box(-2, 1, 2, 12, 43, 1, desert[4])
  }
}

function flowers(p: Prop, w: Spring, seed: number) {
  for (let i = 0; i < 21; i++) {
    const x = Math.round((hash(i, seed) - 0.5) * 21), y = Math.round((hash(seed, i) - 0.5) * 13)
    const h = 5 + hash(i, 45) * 9, dx = w.x * 2.45, dy = w.y * 2.45
    p.line(x, y, 0, x + dx, y + dy, h, grass[1])
    const c = i % 3 === 0 ? grass[6] : grass[5]
    p.dot(x + dx, y + dy, h, c)
    p.dot(x + dx + 1, y + dy, h, i % 4 === 0 ? cream : c)
    p.dot(x + dx, y + dy, h + 1.8, shade(c, 1.19))
  }
}

const sample = windSample()
export class Scenery {
  private readonly springs = new Map<number, Spring>()
  draw(f: Frame, g: Flight, wind: WindGrid, dt: number) {
    const grassland = g.biome === 'grass', ice = g.biome === 'arctic'
    const at = (x: number, y: number, render: (p: Prop, w: Spring) => void) => {
      const gx = f.left + mod(x - f.left + 100, MW) - 100, gy = f.top + mod(y - f.top + 100, MH) - 100
      if (gx > f.left + W + 74 || gy > f.top + H + 74 || gx < f.left - 74 || gy < f.top - 74) return
      const id = y * MW + x
      let spring = this.springs.get(id)
      wind.sample(gx, gy, sample)
      if (!spring) {
        spring = new Spring()
        spring.x = sample.x
        spring.y = sample.y
        this.springs.set(id, spring)
      }
      spring.update(sample, dt)
      render(new Prop(f, gx, gy, g.biome), spring)
    }
    for (let i = 0; i < 92; i++) {
      const x = Math.floor(hash(i, 56) * MW) - MW / 2, y = Math.floor(hash(i, 44) * MH) - MH / 2
      if (Math.abs(x) < 207 && Math.abs(y) < 140) continue
      if (grassland && Math.abs(x - streamCenter(y)) < 48) continue
      at(x, y, (p, w) => {
        if (i % 5 === 0) signal(p, w, g.time)
        else if (i % 3 === 0 && grassland) tree(p, w, i, 0.82)
        else rocks(p, 4 + i % 9, i)
      })
    }
    if (grassland) {
      at(-164, -73, (p, w) => tree(p, w, 7, 1.25))
      at(-186, -51, (p, w) => tree(p, w, 29, 0.91))
      at(-148, -48, p => rocks(p, 9, 12))
      at(-108, 70, p => rocks(p, 10, 4))
      at(-85, 76, (p, w) => flowers(p, w, 69))
      at(96, -85, p => rocks(p, 8, 7))
      at(158, 74, (p, w) => tree(p, w, 8, 1.36))
      at(132, 94, (p, w) => tree(p, w, 48, 0.92))
      at(178, 87, (p, w) => tree(p, w, 39, 1.16))
      at(109, 68, (p, w) => flowers(p, w, 71))
      at(-38, -84, (p, w) => flowers(p, w, 82))
      at(172, -16, p => rocks(p, 6, 1))
    } else {
      at(-169, -79, p => rocks(p, 22, 6))
      at(-129, -82, p => rocks(p, 14, 10))
      at(-189, -39, p => rocks(p, 15, 4))
      at(-112, 56, p => rocks(p, 7, 59))
      at(136, 85, p => rocks(p, 19, 1))
      at(183, 60, p => rocks(p, 17, 2))
      at(86, 64, p => rocks(p, 5, 25))
      at(-157, 16, (p, w) => signal(p, w, g.time))
      if (ice) at(-172, 85, p => rocks(p, 11, 72))
    }
    at(133, -67, post)
    at(165, -48, p => rocks(p, 8, 3))
    at(119, 12, (p, w) => signal(p, w, g.time))
  }
}
