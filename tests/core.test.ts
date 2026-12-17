import { describe, expect, it } from 'vitest'
import { Frame } from '../src/core/frame'
import { BAYER, C, S, W, bayer, depth, project, scaleFor, softLight } from '../src/core/math'
import { blend, hex, rgb, unpack } from '../src/core/color'
import { firelight } from '../src/biomes/firelight'

describe('orthographic camera and shared depth', () => {
  it('projects the two endpoint camera angles', () => {
    expect(depth(13, 7, 0)).toBe(13)
    expect(depth(13, 7, Math.PI / 2)).toBeCloseTo(7)
    expect(project(13, 7, 0)).toBe(-7)
    expect(project(13, 7, Math.PI / 2)).toBeCloseTo(13)
  })
  it('increases with y and z and preserves distance', () => {
    expect(depth(3, 4)).toBeCloseTo(3 * C + 4 * S)
    expect(depth(4, 4)).toBeGreaterThan(depth(3, 4))
    expect(depth(3, 5)).toBeGreaterThan(depth(3, 4))
    expect(depth(3, 4) ** 2 + project(3, 4) ** 2).toBeCloseTo(25)
  })
  it('occludes along a ray in either draw order, then clears every pixel', () => {
    const f = new Frame()
    f.begin(0, 0, 0)
    const k = -f.top * W - f.left
    for (const order of [[30, 34], [34, 30]]) {
      for (const d of order) f.point(0, C * d, S * d, d === 34 ? 123 : 456)
      expect(f.depth[k]).toBeCloseTo(34)
      expect(f.color[k]).toBe(123)
      f.begin(0, 0, 0)
      expect(f.depth.every(d => d === -Infinity)).toBe(true)
    }
  })
  it('round-trips opaque little-endian RGBA and blends channels separately', () => {
    const c = hex('#3a4350')
    expect(unpack(c)).toEqual([58, 67, 80])
    expect([...new Uint8Array(new Uint32Array([c]).buffer)]).toEqual([58, 67, 80, 255])
    expect(blend(rgb(0, 80, 12), rgb(240, 10, 64), 0.5)).toBe(rgb(120, 45, 38))
  })
  it('chooses the largest available integer scale with a 1x minimum', () => {
    expect(scaleFor(1920, 1080)).toBe(5)
    expect(scaleFor(1440, 900)).toBe(3)
    expect(scaleFor(150, 230)).toBe(1)
  })
})

describe('fire lighting', () => {
  it('warms facing tips more, falls off in space and time, and uses the world dither threshold', () => {
    const light = (distance: number, age: number, facing = 1) => firelight(distance ** 2, age, bayer(2, 3), facing)
    expect(light(20, 0.2)).toBe(1)
    expect(light(30, 0.45)).toBeGreaterThan(light(30, 0.45, 0.5))
    expect(light(30, 0.45)).toBeGreaterThan(light(50, 0.45))
    expect(light(30, 0.45)).toBeGreaterThan(light(30, 0.7))
    expect(light(10, -0.1)).toBe(0)
    expect(light(10, 0.9)).toBe(0)
    expect(light(65, 0.3)).toBe(0)
    const tones = BAYER.map((_, i) => firelight(40 ** 2, 0.4, bayer(i % 4, i >> 2)))
    expect(new Set(tones).size).toBe(2)
  })

  it('compresses high intensities and asymptotically bounds the result', () => {
    expect(softLight(0)).toBe(0)
    expect(softLight(3)).toBeCloseTo(3 / (1 + 0.68 * 3))
    for (const m of [0.01, 0.25, 1, 2, 4, 20, 1e6]) {
      expect(softLight(m)).toBeGreaterThan(softLight(m / 2))
      expect(softLight(m)).toBeLessThan(1 / 0.68)
      expect(softLight(m)).toBeLessThan(m)
    }
  })
  it('uses all sixteen thresholds and repeats at negative world coordinates', () => {
    expect([...BAYER].sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => i))
    const values = new Set<number>()
    for (let x = -4; x < 0; x++) for (let y = -4; y < 0; y++) {
      values.add(bayer(x, y))
      expect(bayer(x, y)).toBe(bayer(x + 8, y - 12))
    }
    expect(values.size).toBe(16)
    expect(bayer(-0.1, -0.1)).toBe(bayer(3, 3))
  })
  it('keeps a world sample fixed through a camera pan', () => {
    const f = new Frame()
    const sample = (x: number, y: number) => bayer(f.left + x, f.top + y)
    f.begin(0, 0, 0)
    const before = sample(53, 65)
    f.begin(7, 9 / S, 0)
    expect(sample(46, 56)).toBe(before)
    expect(sample(53, 65)).not.toBe(before)
  })
})
