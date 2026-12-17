import { clamp } from './math'

// ImageData is RGBA in memory, ABGR as a little-endian word.
export const rgb = (r: number, g: number, b: number) =>
  (0xff000000 | (b << 16) | (g << 8) | r) >>> 0
export const hex = (value: string) => {
  const c = parseInt(value.slice(1), 16)
  return rgb(c >> 16, (c >> 8) & 255, c & 255)
}
export const unpack = (c: number) => [c & 255, (c >> 8) & 255, (c >> 16) & 255] as const
export function blend(a: number, b: number, t: number) {
  const u = 1 - t
  return rgb((a & 255) * u + (b & 255) * t,
    ((a >> 8) & 255) * u + ((b >> 8) & 255) * t,
    ((a >> 16) & 255) * u + ((b >> 16) & 255) * t)
}
export function shade(c: number, f: number) {
  return rgb(clamp((c & 255) * f, 0, 255), clamp(((c >> 8) & 255) * f, 0, 255),
    clamp(((c >> 16) & 255) * f, 0, 255))
}
