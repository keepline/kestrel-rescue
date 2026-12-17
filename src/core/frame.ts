import { C, H, S, W } from './math'
import { blend } from './color'

export class Frame {
  readonly color = new Uint32Array(W * H)
  readonly depth = new Float32Array(W * H)
  // Origin in the projected world, snapped once so the entire scene scrolls together.
  left = 0
  top = 0

  begin(x: number, y: number, altitude: number, spacing = 1) {
    this.left = Math.round(x) - W / 2
    // Keep the upper fin layer in view at full climb.
    const headroom = Math.max(0, altitude - 54) * 0.35 * (spacing - 1)
    this.top = Math.round(y * S - Math.min(26, 9 + altitude * 0.29) - headroom) - H / 2
    this.depth.fill(-Infinity)
  }

  // No sprite priorities. Smoke, terrain and aircraft share the same comparison.
  put(x: number, y: number, d: number, color: number, alpha = 1) {
    if (x < 0 || x >= W || y < 0 || y >= H || alpha <= 0) return
    const i = y * W + x
    // Quantize both operands identically so a coplanar detail can replace
    // the face it was painted on without adding a depth offset.
    if (Math.fround(d) < this.depth[i]) return
    this.depth[i] = d
    this.color[i] = alpha === 1 ? color : blend(this.color[i], color, alpha)
  }

  point(x: number, y: number, z: number, color: number, alpha = 1) {
    this.put(Math.round(x) - this.left, Math.round(y * S - z * C) - this.top,
      y * C + z * S, color, alpha)
  }

  line(x: number, y: number, z: number, x2: number, y2: number, z2: number, color: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x), Math.abs((y2 - y) * S - (z2 - z) * C))))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      this.point(x + t * (x2 - x), y + t * (y2 - y), z + t * (z2 - z), color)
    }
  }
}
