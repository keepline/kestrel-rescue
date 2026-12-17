import './style.css'
import { H, S, W, scaleFor } from './core/math'
import { bindControls } from './controls'
import { Scene } from './game/scene'

const canvas = document.querySelector('canvas')!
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
  const width = canvas.width = Math.round(window.visualViewport?.width ?? innerWidth)
  const height = canvas.height = Math.round(window.visualViewport?.height ?? innerHeight)
  zoom = scaleFor(width, height)
  left = Math.floor((width - W * zoom) / 2)
  top = Math.floor((height - H * zoom) / 2)
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#090f14'
  ctx.fillRect(0, 0, width, height)
  document.documentElement.style.setProperty('--letterbox', top + 'px')
}
window.addEventListener('resize', resize)
window.addEventListener('orientationchange', resize)
window.visualViewport?.addEventListener('resize', resize)
resize()

bindControls(game, canvas, e => {
  game.target = { x: frame.left + (e.clientX - left) / zoom, y: (frame.top + (e.clientY - top) / zoom) / S }
})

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
  frames++
  if (now - start >= 750) {
    fps = Math.round((frames - 1) * 1000 / (now - start))
    frames = 1
    start = now
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
