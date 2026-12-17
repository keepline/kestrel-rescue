import { describe, expect, it } from 'vitest'
import { viewportScale } from '../src/core/math'
import { uiLayers, uiMode } from '../src/game/input'
import { Scene } from '../src/game/scene'

describe('desktop and touch UI', () => {
  it('follows the primary pointer unless a URL override takes precedence', () => {
    expect(uiMode('', false)).toBe('desktop')
    expect(uiMode('', true)).toBe('touch')
    expect(uiMode('?desktop=1', true)).toBe('desktop')
    expect(uiMode('?touch=1', false)).toBe('touch')
    expect(uiMode('?touch=1&desktop=1', true)).toBe('desktop')
    expect(uiMode('?desktop=0&touch=0', true)).toBe('touch')
  })

  it('shows the compact HUD without the stick, action pad or collapse button on desktop', () => {
    expect(uiLayers('desktop', false, true, false, false)).toEqual({
      hud: true, keys: true, pause: false, hints: false, controls: false, toggle: false,
    })
    expect(uiLayers('desktop', false, false, true, true)).toMatchObject({
      hud: true, keys: false, pause: true,
    })
  })

  it('keeps touch hints independent of the collapsible buttons and stick', () => {
    expect(uiLayers('touch', false, true, false, false)).toEqual({
      hud: true, keys: false, pause: false, hints: true, controls: true, toggle: true,
    })
    expect(uiLayers('touch', false, true, true, false)).toMatchObject({
      hud: false, controls: false, hints: true, toggle: true,
    })
  })

  it.each(['desktop', 'touch'] as const)('hides every layer in clean %s mode, even on pause', mode => {
    expect(Object.values(uiLayers(mode, true, true, false, true)).every(value => !value)).toBe(true)
  })
})

describe('integer device-pixel scaling', () => {
  it.each([
    [1920, 1080, 1, 1920, 1080, 5, 0, 0],
    [1440, 900, 1, 1440, 900, 3, 144, 126],
    [1440, 900, 2, 2880, 1800, 7, 96, 144],
    [1280, 720, 1, 1280, 720, 3, 64, 36],
    [1365, 767, 1.25, 1706, 959, 4, 85, 47],
    [1365, 767, 1.5, 2048, 1151, 5, 64, 35],
    [360, 640, 1, 360, 640, 1, -12, 212],
  ])('centres %i × %i at DPR %s', (width, height, dpr, backingW, backingH, zoom, left, top) => {
    expect(viewportScale(width, height, dpr)).toEqual({ backingW, backingH, zoom, left, top })
  })
})

it('preserves the frame, flight, wind and blast while paused, then resumes', () => {
  const scene = new Scene('?t=4.15&boom=1')
  const { game, frame, wind } = scene
  game.press('KeyE')
  scene.draw(0.05)
  const { time, altitude, spin } = game
  const age = game.blasts[0].age, vortices = wind.vortices, pixels = frame.color.slice()
  scene.paused = true
  expect(scene.draw(1)).toBe(false)
  expect(game).toMatchObject({ time, altitude, spin })
  expect(game.blasts[0].age).toBe(age)
  expect(wind.vortices).toBe(vortices)
  expect(frame.color.every((pixel, i) => pixel === pixels[i])).toBe(true)
  scene.paused = false
  expect(scene.draw(0.05)).toBe(true)
  expect(game.time).toBeCloseTo(time + 0.05)
  expect(game.altitude).toBeGreaterThan(altitude)
  expect(game.blasts[0].age).toBeGreaterThan(age)
})
