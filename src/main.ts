import './style.css'
import { H, S, W, scaleFor } from './core/math'
import { commands } from './game/state'
import { Scene } from './game/scene'

const canvas = document.querySelector('canvas')!
const hints = document.querySelector('aside')!
const ctx = canvas.getContext('2d', { alpha: false })!
const buffer = document.createElement('canvas')
buffer.width = W
buffer.height = H
const low = buffer.getContext('2d', { alpha: false })!
const scene = new Scene(location.search)
const { game, frame } = scene
const image = new ImageData(new Uint8ClampedArray(frame.color.buffer), W, H)
let zoom = 1, left = 0, top = 0, fps = 0

function resize() {
  canvas.width = innerWidth
  canvas.height = innerHeight
  zoom = scaleFor(innerWidth, innerHeight)
  left = Math.floor((innerWidth - W * zoom) / 2)
  top = Math.floor((innerHeight - H * zoom) / 2)
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#090f14'
  ctx.fillRect(0, 0, innerWidth, innerHeight)
  hints.style.left = Math.max(12, left + 12) + 'px'
  hints.style.bottom = Math.max(8, innerHeight - top - H * zoom + 8) + 'px'
}
window.addEventListener('resize', resize)
resize()

window.addEventListener('keydown', e => {
  if (!commands.has(e.code) || e.altKey || e.metaKey || e.ctrlKey) return
  e.preventDefault()
  if (!e.repeat) game.press(e.code)
})
window.addEventListener('keyup', e => game.held.delete(e.code))
window.addEventListener('blur', () => {
  game.held.clear()
  game.target = undefined
})
function aim(e: PointerEvent) {
  game.target = { x: frame.left + (e.clientX - left) / zoom, y: (frame.top + (e.clientY - top) / zoom) / S }
}
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  aim(e)
  game.press('Space')
})
canvas.addEventListener('pointermove', e => { if (game.target) aim(e) })
function release() {
  game.held.delete('Space')
  game.target = undefined
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', release)

const debug = Object.freeze({
  get biome() { return game.biome },
  get slice() { return game.slice },
  get spacing() { return game.spacing },
  get altitude() { return game.altitude },
  get mode() { return game.mode },
  get rpm() { return game.rpm },
  get grassCount() { return scene.grassCount },
  get fps() { return fps },
  get time() { return game.time },
})
Object.defineProperty(window, '__kestrel', { value: debug })

let last = 0, start = 0, frames = 0
function tick(now: number) {
  const dt = last ? Math.min((now - last) / 1000, 0.065) : 0
  last = now
  if (!start) start = now
  scene.draw(dt)
  low.putImageData(image, 0, 0)
  ctx.drawImage(buffer, left, top, W * zoom, H * zoom)
  hints.hidden = game.clean || !game.hints
  frames++
  if (now - start >= 750) {
    fps = Math.round((frames - 1) * 1000 / (now - start))
    frames = 1
    start = now
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
