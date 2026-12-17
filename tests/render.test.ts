import { describe, expect, it } from 'vitest'
import { Scene } from '../src/game/scene'
import { Flight } from '../src/game/state'
import { Frame } from '../src/core/frame'
import { hex } from '../src/core/color'
import { C, H, S, W, depth, project } from '../src/core/math'
import { layers, stackOffset } from '../src/game/stack'
import { drawGrass } from '../src/biomes/grass'
import { LAND, MW, Terrain, mapX, mapY } from '../src/biomes/terrain'
import { WindGrid } from '../src/wind/field'
import { particles } from '../src/render/effects'
import { drawAircraft } from '../src/render/aircraft'

describe('software rasterizer', () => {
  it('renders finite opaque frames for all terrains and counts only viewport grass', () => {
    const scene = new Scene('?t=4')
    for (const key of ['Digit1', 'Digit2', 'Digit3']) {
      scene.game.press(key)
      scene.draw(1 / 60)
      expect(scene.frame.depth.every(Number.isFinite)).toBe(true)
      expect(scene.frame.color.every(c => c >>> 24 === 255)).toBe(true)
      if (key === 'Digit1') {
        expect(scene.grassCount).toBeGreaterThanOrEqual(15000)
        expect(scene.grassCount).toBeLessThanOrEqual(30000)
      } else expect(scene.grassCount).toBe(0)
    }
  })

  it('clips all bent blade segments to land, including along the bank', () => {
    const map = new Terrain('grass'), g = new Flight('?t=4')
    g.x = -92
    const f = new Frame(), wind = new WindGrid(), mask = new Uint8Array(W * H)
    f.begin(g.x, g.y, g.altitude)
    wind.update(f, g, 1 / 60)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      mask[y * W + x] = map.mask[mapY(f.top + y) * MW + mapX(f.left + x)]
    expect(drawGrass(f, map, wind, g, mask)).toBeGreaterThan(15000)
    expect(mask.some(m => m !== LAND)).toBe(true)
    expect(f.depth.every((d, k) => mask[k] === LAND || d === -Infinity)).toBe(true)
  })

  it('opens three distinct wing layers, doubles the silhouette and folds back exactly', () => {
    const g = new Flight('?t=4.15'), f = new Frame()
    // Park the rotors out of the two sampled wing columns.
    g.yaw = g.rpm = 0
    g.spin = -0.45
    g.tilt = Math.PI / 2
    function draw(spacing: number) {
      g.spacing = spacing
      f.begin(0, 0, g.altitude, spacing)
      f.color.fill(0)
      drawAircraft(f, g)
      const first = f.depth.findIndex(Number.isFinite)
      let last = f.depth.length - 1
      while (last > first && !Number.isFinite(f.depth[last])) last--
      return Math.floor(last / W) - Math.floor(first / W) + 1
    }
    function wingBands(x: number) {
      let bands = 0, gap = 0
      for (let y = 0; y < H; y++) {
        if (f.depth[y * W + W / 2 + x] === -Infinity) gap++
        else {
          if (gap >= 2) bands++
          gap = 0
        }
      }
      return bands
    }
    const closed = draw(1), original = f.color.slice()
    expect(wingBands(24)).toBe(1)
    const mid = draw(1.5), open = draw(2.15)
    expect(mid).toBeGreaterThan(closed)
    expect(mid).toBeLessThan(open)
    expect(open / closed).toBeGreaterThan(1.95)
    expect(open / closed).toBeLessThan(2.3)
    expect(wingBands(-24)).toBe(3)
    expect(wingBands(24)).toBe(3)
    draw(1)
    expect(f.color.every((c, i) => c === original[i])).toBe(true)
  })

  it('separates layer centres in depth without adding the screen displacement to depth', () => {
    const g = new Flight('?slice=1')
    g.altitude = 86
    for (const layer of layers) {
      const center = (layer.bottom + layer.top) / 2
      const offset = stackOffset(g, layer)
      expect(depth(offset.y, offset.z + center)).toBeCloseTo(depth(0, center) * g.spacing)
    }
    const f = new Frame()
    f.begin(g.x, g.y, g.altitude, g.spacing)
    drawAircraft(f, g)
    expect(f.depth.subarray(0, W).every(d => d === -Infinity)).toBe(true)
  })

  it('keeps a substantial hot core and orange shell on every terrain for the first half second', () => {
    const colors = ['#fff5bb', '#ffb530', '#fe6b32'].map(hex)
    for (const biome of ['grass', 'desert', 'arctic']) {
      const scene = new Scene('?t=4.15&slice=1&boom=1&biome=' + biome)
      const b = scene.game.blasts[0], f = scene.frame
      for (const age of [0, 0.19, 0.45, 0.5]) {
        b.age = age
        scene.draw(0)
        const y = Math.round(project(b.y, 9 + 14 * age)) - f.top
        const x = Math.round(b.x) - f.left
        // Count only the ball itself, excluding long spark trails.
        const counts = [0, 0, 0]
        for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) {
          const index = colors.indexOf(f.color[(y + j) * W + x + i])
          if (index >= 0) counts[index]++
        }
        expect(Math.min(...counts)).toBeGreaterThan(30)
      }
    }
  })

  it('keeps the core visible under sustained fire at one target', () => {
    const scene = new Scene('?t=4.15')
    scene.game.press('Space')
    for (let i = 0; i < 90; i++) scene.game.step(1 / 60)
    scene.draw(0)
    const hot = hex('#fff5bb')
    expect(scene.frame.color.filter(c => c === hot).length).toBeGreaterThan(55)
  })

  it('replaces fire with a rising, expanding plume that disperses', () => {
    const g = new Flight('?boom=1'), f = new Frame(), wind = new WindGrid()
    const b = g.blasts[0]
    function plume(age: number) {
      b.age = age
      f.begin(b.x, b.y, 0)
      f.color.fill(0)
      particles(f, g, wind)
      expect(f.color.includes(hex('#fff5bb'))).toBe(false)
      const pixels = f.depth.filter(Number.isFinite)
      return { top: Math.floor(f.depth.findIndex(Number.isFinite) / W), count: pixels.length }
    }
    const young = plume(0.95), full = plume(1.3), late = plume(1.8)
    expect(full.top).toBeLessThan(young.top)
    expect(full.count).toBeGreaterThan(young.count)
    expect(late.top).toBeLessThan(full.top)
    expect(late.count).toBeLessThan(full.count)
    expect(plume(2.7).count).toBe(0)
  })

  it('lets a rising smoke column cross a physical occluder without a fixed priority', () => {
    const g = new Flight('?t=4'), f = new Frame(), wind = new WindGrid()
    f.begin(0, 0, g.altitude)
    f.depth.fill(35)
    f.color.fill(123)
    const b = { x: 0, y: 0, age: 0.04, from: { x: 0, y: 0 }, height: 0 }
    g.blasts.push(b)
    particles(f, g, wind)
    expect(f.color.every(c => c === 123)).toBe(true)
    b.age = 1.6
    particles(f, g, wind)
    expect(f.color.some(c => c !== 123)).toBe(true)
    // Every billboard lies on a constant-depth plane through its centre.
    expect(f.depth.every(d => d >= 35 && d <= 12 * C + (3 + 1.6 * 51) * S)).toBe(true)
  })

  it('occludes the aircraft only where smoke is physically closer, folded or expanded', () => {
    const g = new Flight('?t=4.15'), wind = new WindGrid()
    g.blasts.push({ x: -8, y: 0, age: 1.3, from: { x: 0, y: 0 }, height: 0 })
    for (const spacing of [1, 2.15]) {
      g.spacing = spacing
      const smoke = new Frame(), combined = new Frame()
      for (const f of [smoke, combined]) f.begin(g.x, g.y, g.altitude, spacing)
      particles(smoke, g, wind)
      drawAircraft(combined, g)
      const plane = combined.depth.slice()
      particles(combined, g, wind)
      let front = 0, behind = 0
      for (let k = 0; k < plane.length; k++) {
        if (!Number.isFinite(plane[k]) || !Number.isFinite(smoke.depth[k])) continue
        if (smoke.depth[k] > plane[k]) front++
        else behind++
        expect(combined.depth[k]).toBe(Math.max(plane[k], smoke.depth[k]))
      }
      expect(front).toBeGreaterThan(0)
      expect(behind).toBeGreaterThan(0)
    }
  })
})
