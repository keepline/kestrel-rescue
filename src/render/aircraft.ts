import { blend, hex, shade } from '../core/color'
import type { Frame } from '../core/frame'
import { C, H, S, W, bayer, clamp, smooth } from '../core/math'
import { WING, hub, type Flight } from '../game/state'
import { belly, layers, stackOffset } from '../game/stack'
import {
  GLASS, METAL, RED, RUBBER, cannon, fuselage, nacelle, paint,
  propeller, wear, type Volume
} from './model'

interface Vector { x: number; y: number; z: number }
type Basis = [Vector, Vector, Vector]
const sky = hex('#defaff'), blue = hex('#4fb6cf'), deep = hex('#0b2538')
const under = hex('#132433'), shadow = hex('#101e2a')
function axes(yaw: number, tilt = 0, spin = 0): Basis {
  const c = Math.cos(yaw), s = Math.sin(yaw), u = Math.cos(tilt), v = Math.sin(tilt)
  const p = Math.cos(spin), q = Math.sin(spin)
  return [
    { x: c * p - s * v * q, y: -s * p - c * v * q, z: u * q },
    { x: s * u, y: c * u, z: v },
    { x: -c * q - s * v * p, y: s * q - c * v * p, z: u * p },
  ]
}

function material(vol: Volume, k: number, basis: Basis, lx: number, ly: number) {
  const id = vol.material[k], [a, b, c] = basis
  if (vol === propeller) return paint[id]
  const x = vol.nx[k], y = vol.ny[k], z = vol.nz[k]
  const nx = x * a.x + y * b.x + z * c.x, ny = x * a.y + y * b.y + z * c.y, nz = x * a.z + y * b.z + z * c.z
  const sun = Math.max(0, -0.6 * nx - 0.4 * ny + 0.693 * nz)
  const half = clamp(-0.36 * nx + 0.08 * ny + 0.928 * nz)
  const rim = 1 - clamp(C * ny + S * nz)
  const specular = id === METAL ? half ** 34 : half ** 9
  if (id === GLASS) {
    const glint = clamp(-0.35 * nx + 0.23 * ny + 0.91 * nz) ** 23
    const reflection = clamp(0.15 + 0.54 * sun + 0.27 * rim + 0.11 * Math.sin(lx * 0.7 + ly * 0.24))
    return blend(blend(deep, blue, reflection), sky, clamp(glint * 1.7 + (lx === -3 ? 0.28 : 0)))
  }
  const diffuse = 0.64 + sun * 0.57 + wear(lx, ly)
  const strength = id === METAL ? 0.92 : id === RED || id === RUBBER ? 0.09 : 0.27
  return blend(shade(paint[id], diffuse), sky, clamp(specular * strength + rim ** 4 * 0.13))
}

const sx = (v: Vector) => v.x
const sy = (v: Vector) => v.y * S - v.z * C
const sd = (v: Vector) => v.y * C + v.z * S
function extent(v: Volume, basis: Basis, fn: (v: Vector) => number) {
  return Math.ceil(Math.abs(fn(basis[0])) * (v.rx + 1) + Math.abs(fn(basis[1])) * (v.ry + 1) +
    Math.abs(fn(basis[2])) * (v.rz + 1))
}

// Orthographic inverse mapping. Clip each camera ray to the local box, then
// march toward the far plane. The first occupied voxel is the closest hit.
function renderPart(f: Frame, v: Volume, pos: Vector, basis: Basis, opacity = 1,
  bottom = -v.rz, top = v.rz, edge = 0) {
  const cx = pos.x - f.left, cy = sy(pos) - f.top, cd = sd(pos)
  const w = extent(v, basis, sx), h = extent(v, basis, sy)
  const [a, b, c] = basis, ax = sy(a), ay = sy(b), az = sy(c)
  const dx = sd(a), dy = sd(b), dz = sd(c)
  const rx = v.rx + 0.5, ry = v.ry + 0.5, rz = (top - bottom + 1) * 0.5
  const midZ = (top + bottom) * 0.5
  const front = Math.round(a.y * 1.9) + Math.round(b.y * 1.9) * v.width
  const ix = 1 / (dx || 1e-10), iy = 1 / (dy || 1e-10), iz = 1 / (dz || 1e-10)
  const ex = Math.abs(rx * ix), ey = Math.abs(ry * iy), ez = Math.abs(rz * iz)
  const endY = Math.min(H, cy + h), endX = Math.min(W, cx + w)
  for (let y = Math.max(0, Math.floor(cy - h)); y < endY; y++) {
    const sy0 = y - cy
    for (let x = Math.max(0, Math.floor(cx - w)); x < endX; x++) {
      const sx0 = x - cx
      const ox = sx0 * a.x + sy0 * ax, oy = sx0 * b.x + sy0 * ay, oz = sx0 * c.x + sy0 * az
      const tx = -ox * ix, ty = -oy * iy, tz = (midZ - oz) * iz
      const near = Math.min(tx + ex, ty + ey, tz + ez)
      const far = Math.max(tx - ex, ty - ey, tz - ez, f.depth[y * W + x] - cd)
      for (let d = near - 0.001; d >= far; d -= 0.56) {
        const lz = Math.round(oz + d * dz)
        const lx = Math.round(ox + d * dx), ly = Math.round(oy + d * dy)
        const k = (lz + v.rz) * v.plane + (ly + v.ry) * v.width + lx + v.rx
        if (!v.material[k]) continue
        let color = material(v, k, basis, lx, ly)
        if (edge) {
          if (!v.material[k + front]) color = blend(color, under, edge * 0.9)
          else if (!v.material[k + 2 * front]) color = blend(color, paint[METAL], edge * 0.52)
          else if (lz === top && v.material[k + v.plane] && v.material[k] !== GLASS) {
            const face = shade(paint[v.material[k]], 1.18 + 0.05 * top + wear(lx, ly))
            color = blend(color, face, edge * 0.84)
          }
        }
        f.put(x, y, cd + d, color, v === propeller && lx * lx + lz * lz > 17 ? opacity : 1)
        break
      }
    }
  }
}

export function aircraftShadow(f: Frame, g: Flight) {
  const scale = 1 + g.altitude * 0.004
  const ox = g.x + 4 + g.altitude * 0.43, oy = g.y + 6 + g.altitude * 0.58
  const c = Math.cos(g.yaw), s = Math.sin(g.yaw)
  const opacity = 0.65 - g.altitude * 0.005
  for (let y = 0; y < H; y++) {
    const dy = ((f.top + y) / S - oy) / scale
    if (Math.abs(dy) > 78) continue
    for (let x = 0; x < W; x++) {
      const dx = (f.left + x - ox) / scale
      if (Math.abs(dx) > 78) continue
      const a = Math.abs(dx * c - dy * s), b = dx * s + dy * c
      const silhouette = (a / 11) ** 2 + (b / 40) ** 2 < 1 || (a < 47 && Math.abs(b + a * 0.12) < 9 - a * 0.07) ||
        (a < 20 && Math.abs(b + 34) < 4) || (Math.abs(a - WING) < 6 && Math.abs(b + 4) < 10)
      const disk = (a - WING) ** 2 + (b + 2) ** 2 < 604
      if (silhouette || disk) {
        const k = y * W + x
        f.color[k] = blend(f.color[k], shadow, opacity * (silhouette ? 1 : 0.28 * g.rpm))
      }
    }
  }
}

function rotorBlur(f: Frame, pos: Vector, normal: Vector, rpm: number) {
  const dot = sd(normal)
  if (Math.abs(dot) < 0.08 || rpm < 0.3) return
  const x0 = Math.round(pos.x) - f.left, y0 = Math.round(sy(pos)) - f.top
  for (let y = -26; y <= 26; y++) for (let x = -26; x <= 26; x++) {
    const d = -(x * normal.x + y * sy(normal)) / dot, r2 = x * x + y * y + d * d
    if (r2 > 654 || r2 < 18) continue
    const threshold = bayer(pos.x + x, pos.y + y * S + d * C)
    const edge = r2 > 578
    if (threshold < (edge ? 0.68 : 0.47) * rpm)
      f.put(x0 + x, y0 + y, sd(pos) + d, edge ? sky : paint[METAL], edge ? 0.44 : 0.19)
  }
}

export function drawAircraft(frame: Frame, g: Flight) {
  const base = axes(g.yaw), z = g.altitude + 10
  if (g.spacing === 1) {
    renderPart(frame, fuselage, { x: g.x, y: g.y, z }, base)
  } else {
    const edge = smooth(1, 1.55, g.spacing)
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i], offset = stackOffset(g, layer)
      const pos = { x: g.x, y: g.y + offset.y, z: z + offset.z }
      // Preserve the original canopy glints and fin markings on the top skin.
      renderPart(frame, fuselage, pos, base, 1, layer.bottom, layer.top, i === layers.length - 1 ? 0 : edge)
    }
  }
  const gun = stackOffset(g, belly)
  renderPart(frame, cannon, { x: g.x + base[1].x * 32, y: g.y + base[1].y * 32 + gun.y, z: z - 6 + gun.z },
    axes(g.yaw + g.gun, -0.25))
  for (const side of [-1, 1]) {
    const p = hub(g, side), mount = axes(g.yaw, g.tilt)
    renderPart(frame, nacelle, { x: p.x - 11 * mount[1].x, y: p.y - 11 * mount[1].y, z: p.z - 11 * mount[1].z }, mount)
    rotorBlur(frame, p, mount[1], g.rpm)
    renderPart(frame, propeller, p, axes(g.yaw, g.tilt, g.spin * side + side * 0.45), 1 - g.rpm * 0.22)
  }
}
