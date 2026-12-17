import './style.css'
import { H, S, W, viewportScale } from './core/math'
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
let dpr = 0, fps = 0
let view: ReturnType<typeof viewportScale>

function present() {
  const { left, top, zoom } = view
  ctx.drawImage(buffer, left, top, W * zoom, H * zoom)
}

function resize() {
  const cssW = window.visualViewport?.width ?? innerWidth
  const cssH = window.visualViewport?.height ?? innerHeight
  dpr = window.devicePixelRatio || 1
  view = viewportScale(cssW, cssH, dpr)
  canvas.style.width = cssW + 'px'
  canvas.style.height = cssH + 'px'
  canvas.width = view.backingW
  canvas.height = view.backingH
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#090f14'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  present() // Resizing clears the canvas, even while the simulation is paused.
  const style = document.documentElement.style
  style.setProperty('--letterbox', view.top / dpr + 'px')
  style.setProperty('--field-left', view.left / dpr + 'px')
  style.setProperty('--field-scale', String(view.zoom / dpr))
}
window.addEventListener('resize', resize)
window.addEventListener('orientationchange', resize)
window.visualViewport?.addEventListener('resize', resize)
resize()

bindControls(scene, canvas, e => {
  const { left, top, zoom } = view
  game.target = {
    x: frame.left + (e.clientX * dpr - left) / zoom,
    y: (frame.top + (e.clientY * dpr - top) / zoom) / S,
  }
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
  get paused() { return scene.paused },
})
Object.defineProperty(window, '__kestrel', { value: debug })

let last = 0, start = 0, frames = 0
function tick(now: number) {
  const dt = last ? Math.min((now - last) / 1000, 0.065) : 0
  requestAnimationFrame(tick)
  // A display switch can change DPR without a resize or media-query event.
  if ((window.devicePixelRatio || 1) !== dpr) resize()
  if (!scene.draw(dt)) {
    last = start = frames = fps = 0
    return
  }
  last = now
  if (!start) start = now
  low.putImageData(image, 0, 0)
  present()
  frames++
  if (now - start >= 750) {
    fps = Math.round((frames - 1) * 1000 / (now - start))
    frames = 1
    start = now
  }
}
requestAnimationFrame(tick)
