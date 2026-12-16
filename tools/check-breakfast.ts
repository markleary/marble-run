import assert from 'node:assert/strict'
import type { CourseTrack } from '../src/courseGeometry'
import { beaters, bowlExit, rollingPin, toasterLip, tray, traySample } from '../src/courses/breakfastObstacles'
import type { Impact, RaceSimulation } from '../src/simulation'
import { watchLeaders } from './check-leaders'

export function watchBreakfast(track: CourseTrack) {
  const contacts = { eggbeater: 0, rollingPin: 0, toaster: 0, spatula: 0 }
  let changes = 0, leaders = 0, close = 0, shortcut = 0, high = 0, drain = 0, mixed = 0, clearances = 0
  function watch() {
    const order = watchLeaders()
    const toasted = new Set<number>(), crossed = new Set<number>()
    const upper = new Set<number>(), lower = new Set<number>()
    function observe(race: RaceSimulation, impacts: readonly Impact[]) {
      order.observe(race)
      for (const { obstacle, id } of impacts) {
        if (!obstacle) continue
        const s = race.marbles[id].distance
        if (obstacle === 'eggbeater') assert(beaters.some(b => Math.abs(s - b.s) < b.reach + b.radius + .6))
        else if (obstacle === 'rollingPin') assert(Math.abs(s - rollingPin.s) < 1.2)
        else if (obstacle === 'toaster') toasted.add(id)
        else if (obstacle === 'spatula') assert(s > tray.start - 8 && s < tray.start)
        else assert.fail('Unexpected obstacle ' + obstacle)
        contacts[obstacle]++
      }
      for (const m of race.marbles) {
        const s = m.distance, { x, y, z } = m.position
        if (m.previousDistance < toasterLip && s >= toasterLip && toasted.has(m.id) && y > track.sample(s).y + .55) {
          clearances++
        }
        if (s >= bowlExit.end - 9 && !crossed.has(m.id)) {
          crossed.add(m.id)
          if (track.locate(x, z, s).lateral < 0) high++
          else drain++
        }
        // Sample well beyond launch and before the free drop. Count a
        // supported landing, not a racer in flight over the leading edge.
        if (s > tray.start + 12 && s < tray.end - 4 && !upper.has(m.id) && !lower.has(m.id)
            && race.rollingSurface(m, 'support')) {
          if (y >= traySample(track, s).y) upper.add(m.id)
          else lower.add(m.id)
        }
      }
    }
    function finish(race: RaceSimulation) {
      changes += order.changes
      leaders += order.leaders
      assert.equal(crossed.size, race.marbles.length)
      assert.equal(upper.size + lower.size, race.marbles.length)
      if (upper.size && lower.size) mixed++
      shortcut += upper.size
      const times = race.marbles.map(m => m.finishTime!).sort((a, b) => a - b)
      if (times[1] - times[0] <= .18) close++
    }
    return { observe, finish }
  }
  function report(heats: number) {
    const meanChanges = changes / heats
    if (heats >= 100) {
      assert(meanChanges >= 6 && meanChanges <= 10, 'Target 6–10 sustained lead changes in full fields')
      assert(high && drain && mixed && clearances, 'Both bowl exits, both spatula routes and toaster jumps must see traffic')
      assert(Object.values(contacts).every(n => n > 0), 'Every kitchen obstacle must register a physical impact')
    }
    return { meanChanges, meanLeaders: leaders / heats, contacts, clearances, high, drain, shortcut, mixed, close }
  }
  return { watch, report }
}
