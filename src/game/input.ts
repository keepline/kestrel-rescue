import { clamp, type Vec } from '../core/math'

export const buttonCodes = {
  boom: 'Space', slice: 'KeyV', up: 'KeyE', down: 'KeyQ', auto: 'KeyP', hint: 'KeyH',
  grass: 'Digit1', desert: 'Digit2', arctic: 'Digit3',
} as const

export function stickVector(x: number, y: number, radius: number): Vec {
  const distance = Math.hypot(x, y)
  const dead = radius * 0.12
  if (radius <= 0 || distance <= dead) return { x: 0, y: 0 }
  const strength = clamp((distance - dead) / (radius - dead))
  return { x: x / distance * strength, y: y / distance * strength }
}

function limit(x: number, y: number): Vec {
  const length = Math.max(1, Math.hypot(x, y))
  return { x: x / length, y: y / length }
}

export function flightDirection(held: ReadonlySet<string>, stick: Vec): Vec {
  const down = (key: string, arrow: string) => Number(held.has(key) || held.has(arrow))
  // A keyboard diagonal has the same weight as a full stick deflection.
  const keys = limit(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'),
    down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp'))
  return limit(keys.x + stick.x, keys.y + stick.y)
}

export type UiMode = 'desktop' | 'touch'

export function uiMode(search: string, coarsePointer: boolean): UiMode {
  const params = new URLSearchParams(search)
  if (params.get('desktop') === '1') return 'desktop'
  if (params.get('touch') === '1') return 'touch'
  return coarsePointer ? 'touch' : 'desktop'
}

export function uiVisibility(clean: boolean, hints: boolean, collapsed: boolean) {
  return { hints: !clean && hints, controls: !clean && !collapsed, toggle: !clean }
}

export function uiLayers(mode: UiMode, clean: boolean, hints: boolean, collapsed: boolean, paused: boolean) {
  const touch = uiVisibility(clean || mode !== 'touch', hints, collapsed)
  const desktop = !clean && mode === 'desktop'
  // The biome and hint buttons are shared, and collapse only on touch screens.
  return { ...touch, hud: desktop || touch.controls, keys: desktop && hints, pause: desktop && paused }
}
