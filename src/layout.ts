import { clamp, H, viewportScale, W } from './core/math'
import type { UiMode } from './game/input'

export interface Insets { top: number; right: number; bottom: number; left: number }
export interface Rect { x: number; y: number; width: number; height: number }
export interface Grid extends Rect { columns: number; gap: number }

export interface TouchLayout {
  stick: Rect
  actions: Grid
  biomes: Grid
  hint: Rect
  toggle: Rect
  help: (Rect & { stacked: boolean }) | null
  compact: boolean
}

const button = 44, pad = 96, gap = 4
const pair = 2 * button + gap
const triple = 3 * button + 2 * gap
const stackedHeight = 3 * (button + gap) + pad
const noInsets = { top: 0, right: 0, bottom: 0, left: 0 }

function rect(x: number, y: number, width: number, height: number): Rect {
  return { x, y, width, height }
}

function toolbar(right: number, y: number, width: number, height: number, gap: number) {
  const size = Math.min(height, Math.floor((width - gap) / 2))
  const hintWidth = Math.min(80, width - size - gap)
  return {
    toggle: rect(right - size, y, size, height),
    hint: rect(right - size - gap - hintWidth, y, hintWidth, height),
  }
}

function grid(x: number, y: number, columns: number, rows: number, size: number, gap: number, rowHeight = size): Grid {
  const width = columns * size + (columns - 1) * gap
  const height = rows * rowHeight + (rows - 1) * gap
  return { x, y, width, height, columns, gap }
}

// Put the instruction line in the upper letterbox only if the whole line fits.
function instructions(left: number, right: number, top: number, bottom: number) {
  const width = Math.min(right - left, 340)
  if (width < 280 || bottom - top < 32) return null
  const y = bottom - Math.min(54, (bottom - top + 26) / 2)
  return { ...rect((left + right - width) / 2, y, width, 26), stacked: false }
}

function portrait(area: Rect, field: Rect): TouchLayout {
  const gap = area.width >= 300 ? 6 : 4
  const edge = clamp(Math.floor(area.width * .045), 0, Math.min(32, (area.width - pad - pair - 8) / 2))
  const left = area.x + edge, width = area.width - 2 * edge, right = left + width
  const above = field.y - area.y, below = area.y + area.height - field.y - field.height
  const biomeCols = width >= 5 * button + 5 * gap ? 3 : 2
  const biomeRows = biomeCols === 3 ? 1 : 2
  const unit = clamp(Math.floor(width / (biomeCols + 2) - gap), button, 62)
  const height = clamp(Math.min(unit, Math.floor(above / biomeRows - gap)), button, 52)
  const headerH = biomeRows * height + (biomeRows - 1) * gap
  const top = area.y + clamp(Math.floor((above - headerH) * .4), 0, 120)
  const biomes = grid(left, top, biomeCols, biomeRows, unit, gap, height)

  const columns = width >= pad + 3 * button + 4 * gap ? 3 : 2
  const rows = 6 / columns // BOOM spans two cells.
  const size = clamp(Math.floor(Math.min(area.width * .15, (width - pad - (columns + 1) * gap) / columns,
    below / rows - gap)), button, 66)
  const actions = grid(0, 0, columns, rows, size, gap)
  const diameter = clamp(Math.floor(Math.min(area.width * .36, width - actions.width - 2 * gap, below - gap)), pad, 172)
  const band = Math.max(actions.height, diameter)
  const cy = area.y + area.height - band / 2 - clamp((below - band) / 2, 0, 100)
  return {
    ...toolbar(right, top, width - biomes.width - 2 * gap, height, gap),
    biomes,
    stick: rect(left, cy - diameter / 2, diameter, diameter),
    actions: { ...actions, x: right - actions.width, y: cy - actions.height / 2 },
    help: instructions(area.x, area.x + area.width, top + headerH + gap, field.y),
    compact: above < headerH || below < band,
  }
}

function landscape(area: Rect, field: Rect, left: number, right: number): TouchLayout {
  // Below four button rows, spread the controls horizontally even in the 1× fallback.
  const minLeft = area.height < 2 * (button + gap) + pad ? triple : pad
  const minRight = area.height < 4 * button + 3 * gap ? triple : pair
  const compact = left < minLeft || right < minRight
  const leftWidth = clamp(left, minLeft, 240), rightWidth = clamp(right, minRight, 240)
  const leftX = area.x + leftWidth / 2, rightX = area.x + area.width - rightWidth / 2
  const edge = clamp(Math.floor((area.height - stackedHeight) / 4), 0, 20)
  const top = area.y + edge, bottom = area.y + area.height - edge
  const available = bottom - top
  const height = clamp(Math.floor((available - 3 * gap) / 4), button, 50)

  const columns = minRight === triple || rightWidth >= 160 ? 3 : 2
  const rows = 6 / columns
  const gutter = rightWidth >= 120 && available >= 200 ? 6 : gap
  // Give up edge padding before reducing the button size below 48px.
  const preferred = columns * 48 + (columns - 1) * gutter
  const inner = rightWidth - clamp(rightWidth - preferred, 2, 20)
  const size = clamp(Math.floor(Math.min((inner - (columns - 1) * gutter) / columns,
    (available - height) / rows - gutter)), button, 64)
  const actions = grid(0, 0, columns, rows, size, gutter)
  const toolbarW = Math.min(actions.width, 80 + height + gutter)

  const biomeCols = minLeft === triple || leftWidth >= 160 ? 3 : available >= stackedHeight ? 1 : 2
  const biomeRows = Math.ceil(3 / biomeCols)
  const biomeH = clamp(Math.floor((available - pad) / biomeRows - gap), button, height)
  const bw = biomeCols === 1 ? Math.min(88, leftWidth - 12) : clamp(leftWidth - 12, biomeCols === 3 ? triple : pair, 192)
  const bh = biomeRows * biomeH + (biomeRows - 1) * gap
  const stickWidth = leftWidth - Math.min(20, (leftWidth - pad) / 2)
  const diameter = clamp(Math.floor(Math.min(stickWidth, available - bh - gap)), pad, 172)
  // Align both thumbs if the taller top group still has enough clearance.
  const cy = bottom - Math.max(diameter, actions.height) / 2
  const stickY = clamp(cy - diameter / 2, top + bh + gap, bottom - diameter)
  actions.x = rightX - actions.width / 2
  actions.y = clamp(cy - actions.height / 2, top + height + gap, bottom - actions.height)
  let help = instructions(area.x + leftWidth, area.x + area.width - rightWidth, area.y, field.y)
  // With almost no letterbox, three short lines can fit between HINT and the pad.
  const space = actions.y - top - height
  if (!help && space >= 76 && !compact) {
    help = { ...rect(actions.x, top + height + (space - 66) / 2, actions.width, 66), stacked: true }
  }
  return {
    ...toolbar(rightX + toolbarW / 2, top, toolbarW, height, gutter),
    actions, help, compact,
    biomes: { ...rect(leftX - bw / 2, top, bw, bh), columns: biomeCols, gap },
    stick: rect(leftX - diameter / 2, stickY, diameter, diameter),
  }
}

// Two rows of groups need only 240 × 144 CSS pixels in a very small window.
function compactRows(area: Rect): TouchLayout {
  const right = area.x + area.width, bottom = area.y + area.height
  return {
    ...toolbar(right, area.y, pair, button, gap),
    biomes: grid(area.x, area.y, 3, 1, button, gap),
    stick: rect(area.x, bottom - pad, pad, pad),
    actions: grid(right - triple, bottom - pair, 3, 2, button, gap),
    help: null, compact: true,
  }
}

// Only view uses backing pixels. All control and playfield bounds use CSS pixels.
export function layoutViewport(width: number, height: number, dpr: number, mode: UiMode, safe: Insets = noInsets) {
  const area = rect(safe.left, safe.top, width - safe.left - safe.right, height - safe.top - safe.bottom)
  let view = viewportScale(width, height, dpr)
  for (;;) {
    const field = rect(view.left / dpr, view.top / dpr, W * view.zoom / dpr, H * view.zoom / dpr)
    if (mode === 'desktop') return { view, field, touch: null, sidebars: null }
    const left = Math.max(0, field.x - safe.left)
    const right = Math.max(0, width - safe.right - field.x - field.width)
    let touch = width > height ? landscape(area, field, left, right) : portrait(area, field)
    if (touch.compact && view.zoom === 1 && area.width < 2 * triple && area.height < stackedHeight) {
      touch = area.width >= pad + gap + triple ? compactRows(area) : landscape(area, field, 0, 0)
    }
    if (!touch.compact || view.zoom === 1) return { view, field, touch, sidebars: { left, right } }
    view = viewportScale(width, height, dpr, view.zoom - 1)
  }
}
