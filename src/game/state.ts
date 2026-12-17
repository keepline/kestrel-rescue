import { clamp, mix, smooth, TAU, type Vec } from '../core/math'
import type { Biome } from '../biomes/palette'
import { flightDirection } from './input'
import { belly, stackOffset, wing } from './stack'

export function options(search: string) {
  const q = new URLSearchParams(search), b = q.get('biome')
  const time = Number(q.get('t'))
  return {
    biome: (b === 'desert' || b === 'arctic' ? b : 'grass') as Biome,
    clean: q.get('clean') === '1', slice: q.get('slice') === '1',
    demo: q.get('demo') === '1', boom: q.get('boom') === '1',
    time: Number.isFinite(time) ? clamp(time, 0, 3600) : 0,
  }
}

export interface Blast extends Vec { age: number; from: Vec; height: number }
export const commands = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'Space', 'Digit1', 'Digit2', 'Digit3',
  'KeyV', 'KeyH', 'KeyP'])

export class Flight {
  biome: Biome
  slice: boolean
  spacing: number
  readonly clean: boolean
  hints = true
  mode: 'launch' | 'demo' | 'pilot'
  time: number
  x = 0
  y = 0
  vx = 0
  vy = 0
  yaw = 0.53
  altitude = 0
  rpm = 0
  spin = 0
  tilt = Math.PI / 4
  gun = 0
  target: Vec | undefined
  readonly held = new Set<string>()
  readonly blasts: Blast[] = []
  private stick: Vec = { x: 0, y: 0 }
  private cooldown = 0
  private autoFire: number
  private cruiseTime = 0
  private cruiseOrigin: Vec = { x: 0, y: 0 }
  private transition?: { altitude: number; yaw: number; rpm: number }

  constructor(search = '') {
    const o = options(search)
    this.biome = o.biome
    this.slice = o.slice
    this.spacing = o.slice ? 2.15 : 1
    this.clean = o.clean
    this.mode = o.demo ? 'demo' : 'launch'
    this.time = this.cruiseTime = o.time
    this.autoFire = o.boom ? 2.8 : Infinity
    this.autopilot()
    if (!o.demo && o.time >= 5) this.mode = 'pilot'
    this.spin = o.time * 30
    this.tilt = this.desiredTilt()
    if (o.boom) this.fire(0.19)
  }

  steer(direction?: Vec) {
    if (direction) this.mode = 'pilot'
    this.stick = direction ?? { x: 0, y: 0 }
  }

  press(key: string) {
    if (!commands.has(key) || this.held.has(key)) return
    this.held.add(key)
    if (key === 'KeyP') {
      if (this.mode === 'demo') this.mode = 'pilot'
      else if (this.mode === 'launch') this.mode = 'demo'
      else {
        this.mode = 'demo'
        this.cruiseTime = 5
        this.cruiseOrigin = { x: this.x, y: this.y }
        this.transition = { altitude: this.altitude, yaw: this.yaw, rpm: this.rpm }
      }
      return
    }
    this.mode = 'pilot'
    if (key === 'KeyV') this.slice = !this.slice
    if (key === 'KeyH') this.hints = !this.hints
    if (key === 'Digit1') this.biome = 'grass'
    if (key === 'Digit2') this.biome = 'desert'
    if (key === 'Digit3') this.biome = 'arctic'
    if (key === 'Space') this.fire()
  }

  private fire(age = -0.125) {
    if (this.cooldown > 0) return
    const a = this.yaw + this.gun
    const from = { x: this.x + Math.sin(this.yaw) * 35, y: this.y + Math.cos(this.yaw) * 35 }
    const target = this.target ?? { x: from.x + Math.sin(a) * 47, y: from.y + Math.cos(a) * 47 }
    // The gun travels with the bottom section. Keep the ground target fixed.
    const offset = stackOffset(this, belly)
    from.y += offset.y
    this.blasts.push({ ...target, age, from, height: this.altitude + 4 + offset.z })
    this.cooldown = 0.36
  }

  private autopilot() {
    const t = this.cruiseTime, flight = smooth(1.05, 3.1, t)
    const orbit = Math.max(0, t - 5) * 0.43
    this.rpm = smooth(0, 1.6, t)
    this.altitude = flight * (24 + 1.6 * Math.sin(t * 1.7) + 9 * Math.sin(orbit) ** 4)
    this.x = this.cruiseOrigin.x + 36 * Math.sin(orbit)
    this.y = this.cruiseOrigin.y + 18 * Math.sin(orbit * 2)
    this.yaw = 0.53 + 0.08 * Math.sin(t) + 0.64 * Math.sin(orbit)
    if (this.transition) {
      const start = this.transition, a = smooth(5, 6.6, t)
      const delta = this.yaw - start.yaw
      this.yaw = start.yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * a
      this.altitude = mix(start.altitude, this.altitude, a)
      this.rpm = mix(start.rpm, this.rpm, a)
      if (a === 1) this.transition = undefined
    }
  }

  private desiredTilt() {
    const speed = Math.hypot(this.vx, this.vy)
    return (Math.PI / 4 + 0.56 * smooth(0, 12, this.altitude)) *
      (1 - smooth(25, 84, this.altitude + 0.51 * speed))
  }

  step(dt: number) {
    this.time += dt
    this.cooldown -= dt
    this.autoFire -= dt
    for (const blast of this.blasts) blast.age += dt
    while (this.blasts.length && this.blasts[0].age > 3.3) this.blasts.shift()
    const follow = 1 - Math.exp(-dt * 6)
    if (this.mode !== 'pilot') {
      this.cruiseTime += dt
      this.autopilot()
      this.vx = this.vy = 0
      if (this.mode === 'launch' && this.cruiseTime >= 5) this.mode = 'pilot'
    } else {
      const { x: dx, y: dy } = flightDirection(this.held, this.stick)
      const moving = dx !== 0 || dy !== 0
      const lift = Number(this.held.has('KeyE')) - Number(this.held.has('KeyQ'))
      this.altitude = clamp(this.altitude + 35 * dt * lift, 0, 86)
      const speed = 32 + 62 * smooth(0, 49, this.altitude)
      this.vx = mix(this.vx, dx * speed, follow)
      this.vy = mix(this.vy, dy * speed, follow)
      this.x += this.vx * dt
      this.y += this.vy * dt
      if (moving) {
        const da = Math.atan2(dx, dy) - this.yaw
        this.yaw += Math.atan2(Math.sin(da), Math.cos(da)) * follow
      }
      const throttle = this.altitude <= 0 && !moving ? 0.32 : 1 - 0.26 * smooth(26, 86, this.altitude)
      this.rpm = mix(this.rpm, throttle, follow * 0.55)
    }
    const aim = this.target ? Math.atan2(this.target.x - this.x, this.target.y - this.y) - this.yaw : 0
    this.gun = mix(this.gun, Math.atan2(Math.sin(aim), Math.cos(aim)), follow)
    this.tilt = mix(this.tilt, this.desiredTilt(), follow * 0.72)
    this.spin = (this.spin + this.rpm * 32 * dt) % TAU
    const spacing = this.slice ? 2.15 : 1
    this.spacing = mix(this.spacing, spacing, follow)
    if (Math.abs(spacing - this.spacing) < 0.002) this.spacing = spacing
    if (this.held.has('Space') || this.autoFire <= 0) {
      this.fire()
      if (this.autoFire <= 0) this.autoFire = 2.8
    }
  }
}

export const WING = 47
export function hub(f: Flight, side: number) {
  const forward = -4 + Math.cos(f.tilt) * 11
  return {
    x: f.x + side * WING * Math.cos(f.yaw) + forward * Math.sin(f.yaw),
    y: f.y - side * WING * Math.sin(f.yaw) + forward * Math.cos(f.yaw),
    z: f.altitude + 11 + 11 * Math.sin(f.tilt) + stackOffset(f, wing).z,
  }
}
