import { buttonCodes, stickVector, uiVisibility } from './game/input'
import { commands, type Flight } from './game/state'

export function bindControls(game: Flight, canvas: HTMLCanvasElement, aim: (e: PointerEvent) => void) {
  const controls = document.getElementById('controls')!
  const toggle = document.getElementById('toggle')!
  const hints = document.querySelector('aside')!
  const stick = document.getElementById('stick')!
  const knob = document.getElementById('knob')!
  const buttons = Array.from(controls.querySelectorAll('button'), button => {
    const action = button.dataset.action as keyof typeof buttonCodes
    return { button, action, code: buttonCodes[action] }
  })
  let collapsed = false
  let stickId: number | undefined, aimId: number | undefined
  // A physical key, the canvas and several fingers can hold the same command.
  const sources = new Map<string | number, string>()

  function sync() {
    const visible = uiVisibility(game.clean, game.hints, collapsed)
    hints.hidden = !visible.hints
    controls.hidden = !visible.controls
    toggle.hidden = !visible.toggle
    toggle.setAttribute('aria-expanded', String(visible.controls))
    toggle.title = collapsed ? '显示操作控件' : '收起操作控件'
    toggle.setAttribute('aria-label', toggle.title)
    for (const { button, action, code } of buttons) {
      button.classList.toggle('held', game.held.has(code))
      if (action === 'up' || action === 'down' || action === 'boom') continue
      const active = action === 'slice' ? game.slice : action === 'auto' ? game.mode === 'demo'
        : action === 'hint' ? visible.hints : game.biome === action
      button.setAttribute('aria-pressed', String(active))
    }
  }

  function press(source: string | number, code: string) {
    sources.set(source, code)
    game.press(code)
    sync()
  }

  function release(source: string | number) {
    if (source === aimId) {
      game.target = undefined
      aimId = undefined
    }
    if (source === stickId) {
      game.steer()
      stickId = undefined
      stick.classList.remove('held')
      knob.style.transform = ''
    }
    const code = sources.get(source)
    if (!code) return
    sources.delete(source)
    if (![...sources.values()].includes(code)) game.held.delete(code)
    sync()
  }

  window.addEventListener('keydown', e => {
    if (!commands.has(e.code) || e.altKey || e.metaKey || e.ctrlKey) return
    e.preventDefault()
    if (!e.repeat) press(e.code, e.code)
  })
  window.addEventListener('keyup', e => release(e.code))

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || aimId !== undefined) return
    aimId = e.pointerId
    canvas.setPointerCapture(aimId)
    aim(e)
    press(aimId, 'Space')
  })
  canvas.addEventListener('pointermove', e => { if (e.pointerId === aimId) aim(e) })

  function steer(e: PointerEvent) {
    if (e.pointerId !== stickId) return
    const { left, top, width } = stick.getBoundingClientRect()
    const radius = (width - knob.offsetWidth) / 2 - 3
    const vector = stickVector(e.clientX - left - width / 2, e.clientY - top - width / 2, radius)
    knob.style.transform = `translate(${vector.x * radius}px, ${vector.y * radius}px)`
    const wasAuto = game.mode === 'demo'
    game.steer(vector)
    if (wasAuto) sync()
  }
  stick.addEventListener('pointerdown', e => {
    if (e.button !== 0 || stickId !== undefined) return
    stickId = e.pointerId
    stick.setPointerCapture(stickId)
    stick.classList.add('held')
    steer(e)
  })
  stick.addEventListener('pointermove', steer)

  function bindButton(button: HTMLElement, activate: (source: string | number) => void) {
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      activate(e.pointerId)
    })
    button.addEventListener('click', e => {
      if (e.detail !== 0) return // Keyboard or assistive activation only.
      activate('activation')
      release('activation')
    })
  }
  for (const { button, code } of buttons) bindButton(button, source => press(source, code))
  bindButton(toggle, () => {
    collapsed = !collapsed
    if (collapsed) {
      if (stickId !== undefined) release(stickId)
      for (const id of sources.keys()) if (typeof id === 'number' && id !== aimId) release(id)
    }
    sync()
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    window.addEventListener(event, e => release(e.pointerId))
  }
  function reset() {
    if (stickId !== undefined) release(stickId)
    for (const id of sources.keys()) release(id)
  }
  window.addEventListener('blur', reset)
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset() })
  for (const event of ['contextmenu', 'dblclick', 'gesturestart', 'touchmove']) {
    document.addEventListener(event, e => e.preventDefault(), { passive: false })
  }
  sync()
}
