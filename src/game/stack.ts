import { C, S } from '../core/math'
import type { Flight } from './state'

// Inclusive local voxel ranges. Leave a full wing chord between the three
// wing layers at maximum spread, and keep the painted fin tips intact.
export interface Layer { bottom: number; top: number; up: number }
export const belly = { bottom: -7, top: -5, up: -39 }
export const wing = { bottom: 1, top: 1, up: 0 }
export const layers = [
  belly,
  { bottom: -4, top: -2, up: -27 },
  { bottom: -1, top: 0, up: -16 },
  wing,
  { bottom: 2, top: 3, up: 16 },
  { bottom: 4, top: 6, up: 25 },
  { bottom: 7, top: 13, up: 34 },
]

// At this elevation one voxel projects to only half a pixel. Expand the
// centres in z and fan them along screen-up (0, -sin E, cos E). This second
// translation is perpendicular to the view ray and contributes zero depth.
export function stackOffset(g: Flight, layer: Layer) {
  const spread = g.spacing - 1
  const up = layer.up * spread
  const center = (layer.bottom + layer.top) * 0.5
  // Raise the whole assembly near the ground so its belly cannot go below it.
  const lift = Math.max(0, -(belly.up * C + (belly.bottom + belly.top) * 0.5) * spread - g.altitude)
  return { y: -S * up, z: C * up + center * spread + lift }
}
