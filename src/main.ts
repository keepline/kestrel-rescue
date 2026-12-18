import './style.css'
import { H, S, W } from './core/math'
import { bindControls } from './controls'
import { Scene } from './game/scene'
import { layoutViewport, type Grid, type Rect, type TouchLayout } from './layout'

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
let view: ReturnType<typeof layoutViewport>['view']
const root = document.documentElement
const safeArea = document.getElementById('safe-area')!

function position(selector: string, box: Rect | Grid) {
  const el = document.querySelector<HTMLElement>(selector)!
  el.style.setProperty('--x', box.x + 'px')
  el.style.setProperty('--y', box.y + 'px')
  el.style.setProperty('--w', box.width + 'px')
  el.style.setProperty('--h', box.height + 'px')
  if ('columns' in box) {
    el.dataset.columns = String(box.columns)
    el.style.setProperty('--gap', box.gap + 'px')
  }
}

function positionTouch(touch: TouchLayout) {
  position('#stick', touch.stick)
  position('.actions', touch.actions)
  position('.biomes', touch.biomes)
  position('#toggle', touch.toggle)
  position('[data-action="hint"]', touch.hint)
  const aside = document.querySelector('aside')!
  aside.classList.toggle('no-space', !touch.help)
  aside.classList.toggle('stacked', !!touch.help?.stacked)
  if (touch.help) position('aside', touch.help)
}

function present() {
  const { left, top, zoom } = view
  ctx.drawImage(buffer, left, top, W * zoom, H * zoom)
}

function resize() {
  const cssW = window.visualViewport?.width ?? innerWidth
  const cssH = window.visualViewport?.height ?? innerHeight
  dpr = window.devicePixelRatio || 1
  const touch = root.dataset.ui === 'touch' && !game.clean
  const inset = touch ? getComputedStyle(safeArea) : null
  const layout = layoutViewport(cssW, cssH, dpr, touch ? 'touch' : 'desktop', inset ? {
    top: parseFloat(inset.top) || 0, right: parseFloat(inset.right) || 0,
    bottom: parseFloat(inset.bottom) || 0, left: parseFloat(inset.left) || 0,
  } : undefined)
  view = layout.view
  if (layout.touch) positionTouch(layout.touch)
  canvas.style.width = cssW + 'px'
  canvas.style.height = cssH + 'px'
  canvas.width = view.backingW
  canvas.height = view.backingH
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#090f14'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  present() // Resizing clears the canvas, even while the simulation is paused.
  const style = root.style
  style.setProperty('--letterbox', view.top / dpr + 'px')
  style.setProperty('--field-left', view.left / dpr + 'px')
  style.setProperty('--field-scale', String(view.zoom / dpr))
}

bindControls(scene, canvas, e => {
  const { left, top, zoom } = view
  game.target = {
    x: frame.left + (e.clientX * dpr - left) / zoom,
    y: (frame.top + (e.clientY * dpr - top) / zoom) / S,
  }
}, resize)

window.addEventListener('resize', resize)
window.addEventListener('orientationchange', resize)
window.visualViewport?.addEventListener('resize', resize)
// Insets can settle after rotation, even while the controls are collapsed.
new ResizeObserver(() => {
  if (root.dataset.ui === 'touch' && !game.clean) resize()
}).observe(safeArea)
resize()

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
