export const W = 384, H = 216
export const TAU = 2 * Math.PI
export const ELEVATION = 58 * Math.PI / 180
export const S = Math.sin(ELEVATION), C = Math.cos(ELEVATION)

export interface Vec { x: number; y: number }
export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(n, high))
export const mix = (a: number, b: number, w: number) => a + (b - a) * w
export function smooth(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export const mod = (x: number, n: number) => x - n * Math.floor(x / n)
export const depth = (y: number, z: number, e = ELEVATION) => y * Math.cos(e) + z * Math.sin(e)
export const project = (y: number, z: number, e = ELEVATION) => y * Math.sin(e) - z * Math.cos(e)
export const softLight = (m: number) => m / (1 + 0.68 * m)
export const scaleFor = (width: number, height: number) =>
  Math.max(1, Math.floor(Math.min(width / W, height / H)))

// The drawing rectangle and its offsets are all in device pixels.
export function viewportScale(cssW: number, cssH: number, dpr: number, maxZoom = Infinity) {
  const backingW = Math.round(cssW * dpr), backingH = Math.round(cssH * dpr)
  const zoom = Math.min(scaleFor(backingW, backingH), Math.max(1, Math.floor(maxZoom)))
  const left = Math.floor((backingW - W * zoom) / 2)
  const top = Math.floor((backingH - H * zoom) / 2)
  return { backingW, backingH, zoom, left, top }
}

export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const
export function bayer(wx: number, wy: number) {
  return (BAYER[(Math.floor(wx) & 3) + ((Math.floor(wy) & 3) << 2)] + 0.5) / 16
}

// Integer hash for stable scenery, independent of frame count and travel direction.
export function hash(x: number, y: number, seed = 0) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ Math.imul(seed, 1103515245)
  n = Math.imul(n ^ n >>> 16, 0x7feb352d)
  n = Math.imul(n ^ n >>> 15, 0x846ca68b)
  return ((n ^ n >>> 16) >>> 0) / 4294967296
}

export function noise(x: number, y: number, seed = 0) {
  const i = Math.floor(x), j = Math.floor(y)
  const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j)
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), u),
    mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v)
}
