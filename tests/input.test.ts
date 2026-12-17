import { describe, expect, it } from 'vitest'
import { buttonCodes, flightDirection, stickVector, uiVisibility } from '../src/game/input'
import { commands, Flight, options } from '../src/game/state'
import { scaleFor } from '../src/core/math'

describe('analogue flight input', () => {
  it('keeps a circular 12% dead zone and remaps the remaining travel linearly', () => {
    for (const [x, y] of [[0, 0], [6, 8], [-12, 0]]) {
      expect(stickVector(x, y, 100)).toEqual({ x: 0, y: 0 })
    }
    expect(stickVector(0, -56, 100)).toEqual({ x: 0, y: -0.5 })
    expect(stickVector(17, 0, 50)).toEqual({ x: 0.25, y: 0 })
    expect(stickVector(0, 39, 50)).toEqual({ x: 0, y: 0.75 })
  })

  it('clamps over-travel radially and preserves the screen direction', () => {
    const v = stickVector(-300, 400, 40)
    expect(v.x).toBeCloseTo(-0.6)
    expect(v.y).toBeCloseTo(0.8)
    expect(Math.hypot(v.x, v.y)).toBeLessThanOrEqual(1)
    expect(stickVector(0, -40, 40)).toEqual(flightDirection(new Set(['KeyW']), { x: 0, y: 0 }))
  })

  it('combines independent keyboard and stick vectors without a diagonal speed bonus', () => {
    const keys = new Set(['ArrowRight', 'KeyD'])
    expect(flightDirection(keys, { x: -0.75, y: 0 })).toEqual({ x: 0.25, y: 0 })
    expect(flightDirection(keys, { x: -1, y: 0 })).toEqual({ x: 0, y: 0 })
    const v = flightDirection(keys, { x: 0, y: -1 })
    expect(v.x).toBeCloseTo(Math.SQRT1_2)
    expect(v.y).toBeCloseTo(-Math.SQRT1_2)
    expect(Math.hypot(v.x, v.y)).toBeLessThanOrEqual(1)
    keys.add('KeyS')
    const diagonal = flightDirection(keys, { x: 1, y: 1 })
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2)
    expect(diagonal.y).toBeCloseTo(Math.SQRT1_2)
  })

  it.each(['', '?demo=1&t=8'])('takes over, scales actual speed and coasts to rest (%s)', search => {
    const full = new Flight(search), half = new Flight(search)
    full.press('ArrowUp')
    half.steer(stickVector(0, -56, 100))
    expect(half.mode).toBe('pilot')
    full.step(0.05)
    half.step(0.05)
    expect(half.vy).toBeCloseTo(full.vy / 2)
    expect(half.yaw).toBeCloseTo(full.yaw)
    half.steer()
    for (let i = 0; i < 60; i++) half.step(0.05)
    expect(half.vy).toBeCloseTo(0)
  })
})

describe('screen controls', () => {
  it('maps every button to the existing keyboard command', () => {
    expect(buttonCodes).toEqual({
      boom: 'Space', slice: 'KeyV', up: 'KeyE', down: 'KeyQ', auto: 'KeyP', hint: 'KeyH',
      grass: 'Digit1', desert: 'Digit2', arctic: 'Digit3',
    })
    for (const code of Object.values(buttonCodes)) expect(commands.has(code)).toBe(true)
  })

  it('holds to climb, descend and repeat fire without repeating toggle actions', () => {
    const game = new Flight()
    game.press(buttonCodes.up)
    game.press(buttonCodes.boom)
    game.press(buttonCodes.slice)
    game.press(buttonCodes.slice)
    expect(game.blasts).toHaveLength(1)
    for (let i = 0; i < 60; i++) game.step(1 / 60)
    expect(game.altitude).toBeCloseTo(35)
    expect(game.blasts).toHaveLength(3)
    expect(game.slice).toBe(true)
    game.held.clear()
    game.press(buttonCodes.down)
    for (let i = 0; i < 30; i++) game.step(1 / 60)
    expect(game.altitude).toBeCloseTo(17.5)
    expect(game.blasts).toHaveLength(3)
  })

  it('keeps collapse and hints independent while clean=1 overrides both', () => {
    expect(uiVisibility(options('').clean, true, false)).toEqual({ hints: true, controls: true, toggle: true })
    expect(uiVisibility(options('?clean=0').clean, false, false)).toEqual({ hints: false, controls: true, toggle: true })
    expect(uiVisibility(false, true, true)).toEqual({ hints: true, controls: false, toggle: true })
    const clean = options('?biome=arctic&clean=1&demo=1').clean
    for (const collapsed of [true, false]) {
      expect(uiVisibility(clean, true, collapsed)).toEqual({ hints: false, controls: false, toggle: false })
    }
  })

  it('keeps the largest integer scale on phones and tablets in both orientations', () => {
    expect(scaleFor(390, 844)).toBe(1)
    expect(scaleFor(844, 390)).toBe(1)
    expect(scaleFor(360, 640)).toBe(1)
    expect(scaleFor(960, 480)).toBe(2)
    expect(scaleFor(768, 1024)).toBe(2)
  })
})
