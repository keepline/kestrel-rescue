import { blend, hex, shade } from '../core/color'
import { bayer, clamp, hash, mod, noise, smooth, TAU } from '../core/math'
import { arctic, desert, grass, type Biome } from './palette'

// The map is indexed in projected ground pixels. All details including the
// stream mask and blade roots use this same seamless, repeating coordinate space.
export const MW = 768, MH = 512
export const mapX = (gx: number) => mod(gx + MW / 2, MW)
export const mapY = (gy: number) => mod(gy + MH / 2, MH)
export const LAND = 0, WATER = 1, BANK = 2
const water = ['#103039', '#174552', '#20596a', '#286f79', '#3a8590', '#68a6a1'].map(hex)
const bank = ['#233839', '#41504b', '#6c756a', '#888670', '#a3a086', '#c8bda1'].map(hex)
const snow = ['#657ead', '#8aadbd', '#a4bbd8', '#b2c8e4', '#c5d5ec', '#d8deee', '#efe6f0'].map(hex)
const sand = ['#73534d', '#8f6954', '#8f7657', '#9b846a', '#ad916f', '#c1a47e', '#cdb28c', '#dec09a'].map(hex)
const turf = ['#122d26', '#19382b', '#21432e', '#294731', '#315639', '#426849', '#537b48', '#71934b'].map(hex)

export function streamCenter(gy: number) {
  const a = gy * TAU / MH
  return -134 - 44 * Math.sin(a) + 16 * Math.sin(3 * a + 0.5) + 6 * Math.sin(5 * a)
}

function periodic(x: number, y: number, size: number, seed: number) {
  const a = smooth(MW - 56, MW, x), b = smooth(MH - 56, MH, y)
  let n = noise(x / size, y / size, seed)
  if (a) n += a * (noise((x - MW) / size, y / size, seed) - n)
  if (b) n += b * ((1 - a) * noise(x / size, (y - MH) / size, seed) +
    a * noise((x - MW) / size, (y - MH) / size, seed) - n)
  return n
}

export class Terrain {
  readonly base = new Uint32Array(MW * MH)
  readonly mask = new Uint8Array(MW * MH)
  readonly tone = new Uint8Array(MW * MH)
  readonly pattern = new Float32Array(MW * MH)
  readonly exposed = new Uint32Array(MW * MH)
  readonly biome: Biome

  constructor(biome: Biome) {
    this.biome = biome
    for (let j = 0; j < MH; j++) {
      const y = j - MH / 2, center = streamCenter(y)
      const width = 14 + 4 * Math.sin(y * TAU / 128) + 2 * Math.sin(y * TAU / 64)
      for (let i = 0; i < MW; i++) {
        const x = i - MW / 2, k = j * MW + i, h = hash(i, j)
        const big = periodic(i, j, 57, 5), mid = periodic(i, j, 17, 21)
        const patch = periodic(i, j, 5, 43), grain = bayer(x, y)
        if (biome === 'grass') {
          const edge = Math.abs(x - center) - width + (patch - 0.5) * 4 + h
          const light = 0.53 * big + 0.29 * mid + 0.18 * patch
          const tone = clamp(Math.floor((light - 0.16) * 11 + h * 0.55), 0, 7)
          this.tone[k] = tone
          this.base[k] = turf[tone]
          if (edge < 0) {
            this.mask[k] = WATER
            const glint = noise(i * 0.084, j * 0.41, 8)
            const v = clamp(Math.floor(0.85 + glint * 1.6 + 2.35 * smooth(-14, 0, edge) + 0.3 * grain), 0, 5)
            this.base[k] = edge > -1.55 ? water[0] : water[v]
            this.pattern[k] = glint + mid * 0.25
          } else if (edge < 5 + 5 * mid + h) {
            this.mask[k] = BANK
            this.base[k] = bank[Math.floor(h * 3)]
          }
        } else if (biome === 'desert') {
          const phase = TAU * (y / 64 + x / 192) + 4.1 * big + mid
          const dune = Math.sin(phase) + 0.25 * Math.sin(2 * phase)
          const brightness = 3.65 + 1.6 * dune + big * 1.35 + (patch - 0.5) * 0.9
          this.base[k] = sand[clamp(Math.floor(brightness + grain * 0.48), 0, 7)]
          this.pattern[k] = phase * 7 + mid * 3 + patch * 0.32
          this.exposed[k] = blend(desert[3], desert[2], clamp((mid + patch * 0.6 + h * 0.23 - 0.56) * 0.68))
        } else {
          const drift = Math.sin((x / 128 + y / 32) * TAU + 6 * big + mid)
          const v = clamp(Math.floor(1.3 + 3.3 * big + 1.4 * mid + drift * 0.59 + patch + grain * 0.37), 0, 6)
          this.base[k] = snow[v]
          this.pattern[k] = drift + h * 0.34
          const seam = Math.abs(mid - 0.53 + (patch - 0.5) * 0.18)
          const ice = blend(arctic[0], hex('#588ccc'), Math.floor((mid + big + patch) * 3) * 0.092)
          this.exposed[k] = seam < 0.018 ? arctic[2] : seam < 0.04 ? arctic[1] : ice
        }
      }
    }
    if (biome === 'grass') this.pebbles()
    else {
      this.scratches()
      if (biome === 'arctic') this.fractures()
      else this.tracks()
    }
  }

  private pebbles() {
    for (let j = 0; j < MH; j++) {
      for (let i = 0; i < MW; i++) {
        const k = j * MW + i
        if (this.mask[k] !== BANK || hash(i, j, 9) > 0.27) continue
        const r = hash(i, j, 14) ** 3 * 2.9 + 0.68
        const c = bank[2 + Math.floor(hash(i, j, 2) * 3)]
        for (let dy = -3; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) {
          const p = mod(j + dy, MH) * MW + i + dx
          const d = (dx * dx * 0.76 + dy * dy * 1.58) / (r * r)
          if (d > 1.3 || this.mask[p] !== BANK) continue
          this.base[p] = d > 1 ? grass[3] : shade(c, 0.92 - (dx * 0.2 + dy * 0.55) / r)
        }
      }
    }
  }

  private scratches() {
    for (let n = 0; n < 3200; n++) {
      const i = Math.floor(hash(n, 5) * MW), j = Math.floor(hash(n, 29) * MH)
      const len = 1 + Math.floor(hash(n, 13) ** 4 * 16)
      for (let a = 0; a < len; a++) {
        const k = mod(j - (a >> 2), MH) * MW + mod(i + a, MW)
        this.base[k] = shade(this.base[k], n & 1 ? 1.07 : 0.88)
      }
    }
  }

  private fractures() {
    // Interrupted seams and a bright ice lip on the sun-facing edge.
    const fissure = (x: number, y: number, angle: number, length: number, seed: number, branch: boolean) => {
      for (let i = 0; i < length; i++) {
        if (i % 7 === 0) angle += (hash(i, seed) - 0.5) * 0.98
        if (branch && i % 31 === 19) fissure(x, y, angle + 1.1, 21, seed + i, false)
        x += Math.cos(angle)
        y += Math.sin(angle)
        if (hash(i, seed, 6) < 0.13) continue
        const k = mapY(Math.round(y)) * MW + mapX(Math.round(x))
        const a = (1 - i / length) * (branch ? 0.59 : 0.38)
        this.base[k] = blend(this.base[k], arctic[0], a)
        if (k >= MW) this.base[k - MW] = arctic[4]
      }
    }
    fissure(-192, 48, -0.27, 126, 49, true)
    fissure(189, 36, -2.85, 104, 3, true)
    fissure(-73, -122, 1.2, 58, 12, true)
    fissure(31, 95, -0.59, 124, 7, true)
  }

  private tracks() {
    // Weathered double track leading away from the desert observation post.
    for (let j = 0; j < 155; j++) {
      const x = 133 + Math.sin(j * 0.031) * 19 + j * 0.16
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const k = mapY(j - 56) * MW + mapX(Math.round(x) + i + side * 6)
        const wear = (1 - j / 155) * hash(i, j) * (j % 4 === 0 ? 0.41 : 0.26)
        this.base[k] = blend(this.base[k], desert[3], wear)
      }
    }
  }
}
