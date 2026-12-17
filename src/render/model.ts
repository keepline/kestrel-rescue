import { hex } from '../core/color'
import { clamp, hash } from '../core/math'

export const DARK = 1, HULL = 2, TOP = 3, EDGE = 4, GLASS = 5, METAL = 6,
  RED = 7, WHITE = 8, RUBBER = 9, PANEL = 10, LIGHT = 11
export const paint = ['#000000', '#1f323b', '#3a4350', '#647787', '#9cafb6', '#1d5873',
  '#829aa7', '#f65b43', '#d5dcd2', '#14212d', '#485866', '#fff3bb'].map(hex)

type Shape = (x: number, y: number, z: number) => number

// Dense local slices. Occupancy gradients are calculated once in object space,
// then transformed by each joint's current basis at shading time.
export class Volume {
  readonly rx: number
  readonly ry: number
  readonly rz: number
  readonly width: number
  readonly plane: number
  readonly material: Uint8Array
  readonly nx: Float32Array
  readonly ny: Float32Array
  readonly nz: Float32Array

  constructor(rx: number, ry: number, rz: number, shape: Shape) {
    this.rx = rx
    this.ry = ry
    this.rz = rz
    const w = this.width = rx * 2 + 1, p = this.plane = w * (ry * 2 + 1)
    const count = p * (rz * 2 + 1)
    const m = this.material = new Uint8Array(count)
    this.nx = new Float32Array(count)
    this.ny = new Float32Array(count)
    this.nz = new Float32Array(count)
    for (let z = -rz; z <= rz; z++) for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      m[(z + rz) * p + (y + ry) * w + x + rx] = shape(x, y, z)
    }
    for (let k = 0; k < count; k++) {
      if (!m[k]) continue
      let nx = 0, ny = 0, nz = 0
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        if (m[k + a + b * w + c * p]) continue
        nx += a
        ny += b
        nz += c
      }
      const r = Math.hypot(nx, ny, nz) || 1
      this.nx[k] = nx / r
      this.ny[k] = ny / r
      this.nz[k] = nz / r
    }
  }
}

function airframe(x: number, y: number, z: number) {
  const a = Math.abs(x), h = Math.abs(z)
  // Narrow tail boom, chamfered shoulder, forward sensor fairing.
  const width = y < -11 ? 10 + (y + 11) * 0.264 :
    y < 18 ? 10.3 - Math.abs(y - 4) * 0.052 : 9.6 - (y - 18) * 0.19
  const radius = clamp(1 - (Math.max(0, y - 29) / 12) ** 2)
  const body = y >= -41 && y <= 40 &&
    (a / width) ** 2 + (z / (width * 0.64 + 0.9)) ** 2 < radius
  let m = 0
  if (body) {
    m = z < -3 ? DARK : z <= 1 ? HULL : z >= 6 ? TOP : PANEL
    if (a >= width - 2 && z >= 0) m = EDGE
    if ((y === 7 || y === -12 || y === -23 || y === 34) && z > 0) m = HULL
    if (y < -25 && y > -30) m = y === -26 ? WHITE : RED
    if (y > 35) m = y === 36 ? METAL : DARK
    if (a < 2 && z >= 5 && y < 9) m = y < -4 ? HULL : EDGE
    if (a >= 4 && a <= 7 && y >= -10 && y <= 4 && z >= 4)
      m = y % 3 === 0 ? METAL : RUBBER
    if (a === 8 && y > 10 && y < 29 && z >= 1) m = y < 16 ? RED : WHITE
  }
  // Curved blue canopy with a centre mullion and two transverse frames.
  if (z >= 2 && (x / 7.65) ** 2 + ((y - 20) / 13.8) ** 2 + ((z - 3.5) / 6.65) ** 2 < 1.02) {
    m = a === 0 || y === 12 || y === 23 || y >= 32 ? DARK : GLASS
    if (y < 11 || (y === 24 && a > 3)) m = METAL
  }
  if (a <= 3 && y >= -26 && y <= -7 && z >= 3 && z < 7 + (y + 12) * 0.18)
    m = a === 3 ? EDGE : y <= -22 ? DARK : TOP
  if (a <= 1 && y === -14 && z >= 7 && z <= 11) m = DARK
  if (a >= 8 && a <= 12 && y >= -16 && y <= 8 && Math.abs(z) < 4 - (a - 9) * 0.5)
    m = y > 5 ? RUBBER : y === 5 || y === -13 ? METAL : z > 1 ? TOP : HULL
  // Broad swept main plane with a trailing flap, hardpoints and rescue stripes.
  const chord = y + (a - 8) * 0.145
  if (a >= 9 && a <= 47 && chord >= -10 + a * 0.073 && chord <= 10.5 - a * 0.1 &&
    Math.abs(z - 1) <= (a < 24 ? 2 : 1)) {
    m = z < 1 ? DARK : chord > 7 - a * 0.1 ? EDGE : chord < -4 ? HULL : TOP
    if (a === 16 || a === 28 || Math.abs(chord + 3.6) < 0.56) m = HULL
    if (a === 29 || a === 37) m = WHITE
    if (a >= 32 && a <= 35) m = RED
    if (a >= 39 && a < 42) m = PANEL
    if (a < 22 && chord > 4) m = METAL
  }
  if (a >= 18 && a <= 20 && y >= -10 && y <= 11 && z >= -4 && z <= 0)
    m = y >= 8 ? DARK : METAL
  // Twin canted vertical fins and horizontal stabilizer.
  if (a <= 20 && y >= -40 + a * 0.1 && y <= -30 - a * 0.15 && h <= 1 && !body)
    m = y < -36 ? HULL : a < 15 ? TOP : EDGE
  if (z >= 0 && z <= 13 && Math.abs(a - 15 - z * 0.22) < 1.65 &&
    y >= -39 - z * 0.26 && y <= -26 - z * 0.83)
    m = z > 11 ? WHITE : z > 8 ? RED : y < -37 ? DARK : TOP
  if (a <= 2 && y < -33 && y > -42 && z >= 0 && z < 5) m = METAL
  return m
}

export const fuselage = new Volume(49, 45, 15, airframe)
export const nacelle = new Volume(9, 16, 9, (x, y, z) => {
  const r = Math.hypot(x, z)
  if (r < 2.35 && y >= 6 && y <= 13) return METAL
  if (r > 6.35 - Math.max(0, Math.abs(y) - 6) * 0.46 || y < -13 || y > 9) return 0
  if (y < -10 || y > 7) return r > 3.2 ? METAL : RUBBER
  if (y === -9 || y === 6) return DARK
  if (y === 5 || y === -6) return EDGE
  if (y >= 2 && y < 5) return RED
  if (Math.abs(x) <= 2 && z > 3 && y <= 0) return y & 1 ? DARK : METAL
  return z < -2 ? HULL : x < -2 ? EDGE : TOP
})
export const propeller = new Volume(28, 4, 28, (x, y, z) => {
  const r = Math.hypot(x, z)
  if (r <= 3.5 && Math.abs(y) <= (r < 2 ? 3 : 2)) return y >= 2 ? EDGE : DARK
  if (y !== 0 || r > 25.6) return 0
  const angle = Math.atan2(z, x) * 3 + r * 0.026
  const across = Math.sin(angle) * r
  if (Math.cos(angle) < 0 || Math.abs(across) > 5.3) return 0
  return r > 23 ? WHITE : r > 20.5 ? RED : r < 7 ? METAL : across < -2.2 ? EDGE : HULL
})
export const cannon = new Volume(5, 14, 5, (x, y, z) => {
  if (x * x + y * y + z * z <= 15) return z > 1 ? METAL : DARK
  if (y > 1 && y < 13 && Math.abs(x) < 1.6 && Math.abs(z) < 1.2)
    return y === 11 || y === 5 ? METAL : RUBBER
  return 0
})
export const wear = (x: number, y: number) => hash(x, y, 15) * 0.085 - 0.04
