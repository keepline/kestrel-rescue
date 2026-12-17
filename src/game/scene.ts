import { Frame } from '../core/frame'
import { WindGrid } from '../wind/field'
import { surface } from '../biomes/surface'
import { aircraftShadow, drawAircraft } from '../render/aircraft'
import { particles } from '../render/effects'
import { Flight } from './state'
import { Scenery } from '../biomes/scenery'

export class Scene {
  readonly game: Flight
  readonly frame = new Frame()
  readonly wind = new WindGrid()
  readonly scenery = new Scenery()
  grassCount = 0
  paused = false
  constructor(search = '') {
    this.game = new Flight(search)
  }
  draw(dt: number) {
    if (this.paused) return false
    const { frame, game, wind } = this
    game.step(dt)
    frame.begin(game.x, game.y, game.altitude, game.spacing)
    wind.update(frame, game, dt)
    this.grassCount = surface(frame, wind, game)
    aircraftShadow(frame, game)
    this.scenery.draw(frame, game, wind, dt)
    drawAircraft(frame, game)
    particles(frame, game, wind)
    return true
  }
}
