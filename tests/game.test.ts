import { describe, expect, it } from 'vitest'
import { Flight, options } from '../src/game/state'
import { palettes } from '../src/biomes/palette'

function advance(g: Flight, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) g.step(1 / 60)
}

describe('biomes, timeline and controls', () => {
  it('includes the design palette in each terrain', () => {
    expect(palettes.grass).toEqual(expect.arrayContaining(['#426849', '#294731', '#0b1a11', '#1f323b', '#3a4350']))
    expect(palettes.desert).toEqual(expect.arrayContaining(['#cdb28c', '#9b846a', '#8f7657', '#29231a', '#ad848d', '#653f4d']))
    expect(palettes.arctic).toEqual(expect.arrayContaining(['#192b71', '#383779', '#b2c8e4', '#8aadbd', '#efe6f0']))
  })
  it('parses screenshot parameters and sanitizes nonfinite or unknown values', () => {
    expect(options('?biome=arctic&slice=1&t=4.2&demo=1&clean=1&boom=1')).toEqual({
      biome: 'arctic', slice: true, time: 4.2, demo: true, clean: true, boom: true,
    })
    expect(options('?biome=ice&t=Infinity&slice=no')).toMatchObject({ biome: 'grass', time: 0, slice: false })
    expect(options('?t=-8').time).toBe(0)
  })
  it('spools up, hovers and hands over after the launch', () => {
    const g = new Flight()
    expect(g.rpm).toBe(0)
    expect(g.altitude).toBe(0)
    advance(g, 0.8)
    expect(g.rpm).toBeGreaterThan(0)
    expect(g.altitude).toBe(0)
    advance(g, 5)
    expect(g.altitude).toBeGreaterThan(20)
    expect(g.rpm).toBeCloseTo(1)
    expect(g.mode).toBe('pilot')
  })
  it('continues cruise until a recognized control immediately takes over', () => {
    const f = new Flight('?demo=1')
    advance(f, 9)
    expect(f.mode).toBe('demo')
    f.press('ShiftLeft')
    expect(f.mode).toBe('demo')
    f.press('KeyD')
    expect(f.mode).toBe('pilot')
    const x = f.x
    advance(f, 1)
    expect(f.x).toBeGreaterThan(x)
    f.held.clear()
    f.press('KeyP')
    expect(f.mode).toBe('demo')
    f.held.clear()
    f.press('KeyP')
    expect(f.mode).toBe('pilot')
  })
  it('switches scenes, hides hints and eases slice spacing between both endpoints', () => {
    const f = new Flight('?slice=1')
    expect(f.spacing).toBe(2.15)
    for (const [key, biome] of [['Digit2', 'desert'], ['Digit3', 'arctic'], ['Digit1', 'grass']]) {
      f.press(key)
      expect(f.biome).toBe(biome)
    }
    f.press('KeyH')
    expect(f.hints).toBe(false)
    f.press('KeyV')
    advance(f, 0.1)
    expect(f.spacing).toBeGreaterThan(1)
    expect(f.spacing).toBeLessThan(2.15)
    advance(f, 1.5)
    expect(f.spacing).toBe(1)
    f.held.clear()
    f.press('KeyV')
    advance(f, 2)
    expect(f.spacing).toBe(2.15)
  })
  it('links altitude and forward speed to tilt and throttle, and lands at zero', () => {
    const f = new Flight('?t=4')
    const hover = f.tilt
    f.press('KeyE')
    f.press('ArrowUp')
    advance(f, 3)
    expect(f.altitude).toBe(86)
    expect(f.tilt).toBeLessThan(hover * 0.1)
    expect(f.rpm).toBeLessThan(1)
    expect(f.y).toBeLessThan(0)
    f.held.clear()
    f.press('KeyQ')
    advance(f, 4)
    expect(f.altitude).toBe(0)
    expect(f.tilt).toBeCloseTo(Math.PI / 4, 2)
  })
  it('re-enters cruise without teleporting from high flight to hover', () => {
    const g = new Flight('?t=4')
    g.press('KeyE')
    advance(g, 2)
    g.held.clear()
    g.press('KeyP')
    g.step(1 / 60)
    expect(g.altitude).toBeGreaterThan(85)
    advance(g, 2)
    expect(g.altitude).toBeLessThan(35)
  })
  it('fires a travelling shot, then removes the smoke and repeats optional blasts', () => {
    const f = new Flight('?t=4')
    f.press('Space')
    f.held.clear()
    expect(f.blasts[0].age).toBeLessThan(0)
    advance(f, 0.2)
    expect(f.blasts[0].age).toBeGreaterThan(0)
    advance(f, 4)
    expect(f.blasts).toHaveLength(0)
    const show = new Flight('?boom=1')
    expect(show.blasts[0].age).toBeGreaterThan(0)
    advance(show, 3.1)
    expect(show.blasts.at(-1)!.age).toBeLessThan(1)
  })
})
