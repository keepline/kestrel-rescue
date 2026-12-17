import { clamp, smooth, softLight } from '../core/math'

export const lightRadius = 60
export const lightDuration = 0.78

// Light stays near peak as the fireball expands. Quantize after compression
// using the receiving ground pixel or blade root's world-space Bayer value.
export function firelight(distance2: number, age: number, threshold: number, facing = 1) {
  const falloff = 1 - distance2 / (lightRadius * lightRadius)
  if (falloff <= 0 || age < 0 || age >= lightDuration) return 0
  const m = 6300 * (1 - smooth(0.22, lightDuration, age)) / (220 + distance2)
  const light = clamp(softLight(m) * falloff * facing)
  return Math.floor(light * 6 + threshold) / 6
}
