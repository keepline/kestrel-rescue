import { describe, expect, it } from 'vitest'
import { H, viewportScale, W } from '../src/core/math'
import { layoutViewport, type Grid, type Insets, type Rect, type TouchLayout } from '../src/layout'

const none = { left: 0, right: 0, top: 0, bottom: 0 }
const portrait = { ...none, top: 59, bottom: 34 }
const landscape = { ...none, left: 59, right: 59, bottom: 21 }

function intersects(a: Rect, b: Rect) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function buttons(grid: Grid, count: number): Rect[] {
  const { x, y, columns, gap } = grid
  const rows = Math.ceil(count / columns)
  const width = (grid.width - (columns - 1) * gap) / columns
  const height = (grid.height - (rows - 1) * gap) / rows
  return Array.from({ length: count }, (_, i) => ({
    x: x + i % columns * (width + gap),
    y: y + Math.floor(i / columns) * (height + gap),
    width: i === count - 1 ? grid.width - (i % columns) * (width + gap) : width,
    height,
  }))
}

function checkControls(ui: TouchLayout, w: number, h: number, safe: Insets, field?: Rect) {
  const targets = [ui.stick, ui.toggle, ui.hint, ...buttons(ui.biomes, 3), ...buttons(ui.actions, 5)]
  for (const box of targets) {
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(box === ui.stick ? 96 : 44)
  }
  if (ui.help) targets.push(ui.help)
  for (const [i, box] of targets.entries()) {
    expect(box.x).toBeGreaterThanOrEqual(safe.left)
    expect(box.y).toBeGreaterThanOrEqual(safe.top)
    expect(box.x + box.width).toBeLessThanOrEqual(w - safe.right)
    expect(box.y + box.height).toBeLessThanOrEqual(h - safe.bottom)
    if (field) expect(intersects(box, field)).toBe(false)
    for (const other of targets.slice(i + 1)) expect(intersects(box, other)).toBe(false)
  }
}

describe('touch playfield and controls', () => {
  it.each([[440, 956, 3, 3], [390, 844, 3, 3], [375, 667, 2, 1], [320, 568, 2, 1]])(
    'keeps controls above and below the full portrait field at %i × %i @ %i', (w, h, dpr, zoom) => {
      for (const safe of [none, portrait]) {
        const { view, field, touch } = layoutViewport(w, h, dpr, 'touch', safe)
        expect(view).toEqual(viewportScale(w, h, dpr))
        expect(view.zoom).toBe(zoom)
        expect(touch!.compact).toBe(false)
        checkControls(touch!, w, h, safe, field)
        expect(touch!.biomes.y + touch!.biomes.height).toBeLessThanOrEqual(field.y)
        expect(touch!.stick.y).toBeGreaterThanOrEqual(field.y + field.height)
        expect(touch!.actions.y).toBeGreaterThanOrEqual(field.y + field.height)
        expect(touch!.actions.columns).toBe(3)
      }
    })

  it.each([
    // CSS width, height, DPR, zoom and usable width per side without / with a cutout.
    [956, 440, 3, 5, 158, 5, 99],
    [844, 390, 2, 3, 134, 2, 171],
    [844, 390, 3, 5, 102, 4, 107],
    [667, 375, 2, 2, 141.5, 1, 178.5],
    [932, 430, 3, 5, 146, 4, 151],
  ])('maximizes integer landscape zoom at %i × %i @ %i', (w, h, dpr, zoom, side, safeZoom, safeSide) => {
    for (const safe of [none, landscape]) {
      const { view, field, touch, sidebars } = layoutViewport(w, h, dpr, 'touch', safe)
      const expected = safe === none ? side : safeSide
      expect(sidebars).toEqual({ left: expected, right: expected })
      expect(view.zoom).toBe(safe === none ? zoom : safeZoom)
      expect(view.zoom).toBeLessThanOrEqual(viewportScale(w, h, dpr).zoom)
      expect(view.left).toBe(Math.floor((view.backingW - W * view.zoom) / 2))
      expect(view.top).toBe(Math.floor((view.backingH - H * view.zoom) / 2))
      expect(field).toEqual({ x: view.left / dpr, y: view.top / dpr, width: W * view.zoom / dpr, height: H * view.zoom / dpr })
      expect(touch!.compact).toBe(false)
      expect(touch!.actions.columns).toBe(expected >= 160 ? 3 : 2)
      checkControls(touch!, w, h, safe, field)
      for (const box of [touch!.biomes, touch!.stick]) expect(box.x + box.width).toBeLessThanOrEqual(field.x)
      for (const box of [touch!.hint, touch!.toggle, touch!.actions]) expect(box.x).toBeGreaterThanOrEqual(field.x + field.width)
    }
  })

  it('fits each side independently at the minimum widths', () => {
    const safe = { left: 6, right: 10, top: 8, bottom: 21 }
    const { view, field, sidebars, touch } = layoutViewport(844, 390, 3, 'touch', safe)
    expect(view.zoom).toBe(5)
    expect(sidebars).toEqual({ left: 96, right: 92 })
    checkControls(touch!, 844, 390, safe, field)
    for (const edge of ['left', 'right'] as const) {
      expect(layoutViewport(844, 390, 3, 'touch', { ...safe, [edge]: safe[edge] + 1 }).view.zoom).toBe(4)
    }
  })

  it('uses the screen edges when even 1× has insufficient space', () => {
    const { view, field, touch } = layoutViewport(480, 320, 1, 'touch')
    expect(view.zoom).toBe(1)
    expect(touch!.compact).toBe(true)
    checkControls(touch!, 480, 320, none)
    expect(touch!.stick.x + touch!.stick.width).toBeLessThanOrEqual(96)
    expect(touch!.actions.x).toBeGreaterThanOrEqual(480 - 96)
    expect(intersects(touch!.help!, field)).toBe(false)
    expect(layoutViewport(480, 260, 1, 'touch').touch!.help).toBeNull()
  })

  it.each([[240, 144, none], [320, 216, landscape]] as const)(
    'keeps every target usable in a tiny %i × %i viewport', (w, h, safe) => {
      const { view, touch } = layoutViewport(w, h, 1, 'touch', safe)
      expect(view.zoom).toBe(1)
      expect(touch!.compact).toBe(true)
      checkControls(touch!, w, h, safe)
    })

  it.each([[1440, 900, 1], [1920, 1080, 1], [1440, 900, 2], [956, 440, 3], [1365, 767, 1.25]])(
    'leaves desktop scaling unchanged at %i × %i @ %s', (w, h, dpr) => {
      const { view, touch } = layoutViewport(w, h, dpr, 'desktop', landscape)
      expect(view).toEqual(viewportScale(w, h, dpr))
      expect(touch).toBeNull()
    })
})
