import { describe, expect, it } from 'vitest'
import { rotors, springWind, washStrength, windField } from '../src/wind/field'
import { Flight, WING, hub } from '../src/game/state'
import { Spring } from '../src/biomes/scenery'

describe('shared wind field', () => {
  it('keeps the travelling breeze predominantly easterly with bounded variation', () => {
    for (let i = 0; i < 100; i++) {
      const { x, y } = springWind(-i * 12, i * 7, i / 3)
      expect(x).toBeGreaterThan(0.3)
      expect(Math.abs(y)).toBeLessThan(0.48)
      expect(Math.hypot(x, y)).toBeLessThan(1.2)
    }
    expect(springWind(0, 0, 0)).not.toEqual(springWind(0, 0, 3))
  })
  it('centres opposite vortices beneath the articulated rotors', () => {
    const flight = new Flight('?t=4')
    const pair = rotors(flight)
    const [l, r] = pair
    expect(l.x).toBe(hub(flight, -1).x)
    expect(r.y).toBe(hub(flight, 1).y)
    expect(Math.hypot(l.x - r.x, l.y - r.y)).toBeCloseTo(2 * WING)
    const tangent = pair.map(p => windField(p.x, p.y - 14, 2, pair).x - springWind(p.x, p.y - 14, 2).x)
    expect(tangent[0]).toBeLessThan(-1)
    expect(tangent[1]).toBeCloseTo(-tangent[0])
    const edge = windField(r.x + r.radius, r.y, 2, pair)
    expect(edge.x).toBeGreaterThan(2)
    expect(edge.rim).toBeGreaterThan(0.5)
    expect(windField(r.x, r.y, 2, pair).eye).toBeGreaterThan(0.5)
  })
  it('decays with altitude and increases with rotor RPM', () => {
    expect(washStrength(0, 0)).toBe(0)
    expect(washStrength(12, 1)).toBeGreaterThan(washStrength(12, 0.5))
    expect(washStrength(40, 1)).toBeGreaterThan(washStrength(80, 1))
    expect(washStrength(0, 1)).toBeGreaterThan(washStrength(40, 1))
  })
  it('propagates a transient radial impulse without tangential drift', () => {
    for (const [x, y] of [[0, 20], [-20, 0], [12, -16]]) {
      const v = windField(x, y, 1, [], [{ x: 0, y: 0, age: 0.2 }])
      const base = springWind(x, y, 1)
      const dx = v.x - base.x, dy = v.y - base.y
      expect(dx * y - dy * x).toBeCloseTo(0)
      expect(dx * x + dy * y).toBeGreaterThan(0)
      for (const age of [-1, 1]) expect(windField(x, y, 1, [], [{ x: 0, y: 0, age }])).toMatchObject(base)
    }
  })
  it('lets fabric and branches respond with inertia and settle again', () => {
    const spring = new Spring()
    spring.update({ x: 3, y: -2 }, 0.1)
    expect(spring.x).toBeGreaterThan(0)
    expect(spring.x).toBeLessThan(3)
    expect(spring.y).toBeLessThan(0)
    spring.update({ x: 0, y: 0 }, 2)
    expect(spring.x).toBeCloseTo(0, 2)
  })
})
