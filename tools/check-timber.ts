import assert from 'node:assert/strict'
import { bridgeSpans } from '../src/courses/timber'
import layout from '../src/courses/timber-layout.json'
import type { CourseTrack } from '../src/courseGeometry'
import { RaceSimulation } from '../src/simulation'

// Dropping a stationary pack on either side isolates the effect of the
// applied load. The entrance must still drain when all six hold it down.
function checkLoadedDeck(track: CourseTrack) {
  const deck = bridgeSpans[1]
  for (const [startS, direction] of [[deck.start + 1, 1], [deck.end - 1, -1]]) {
    let previous = 0
    for (const count of [2, track.laneCount]) {
      const race = new RaceSimulation({ ...track, startS }, count, 1)
      try {
        race.release()
        while (race.elapsed < .2 && !race.failure && !race.finished) race.step()
        const tilt = race.timberTilt(1)! * direction
        assert.ok(tilt > previous, 'Increasing the load must push that end of the bridge down farther.')
        previous = tilt
        while (!race.finished && !race.failure) race.step()
        assert.ok(race.finished, 'Marbles must clear the loaded bridge from rest.')
      } finally {
        race.dispose()
      }
    }
  }
}

export function watchTimber(track: CourseTrack) {
  checkLoadedDeck(track)
  const deck = bridgeSpans[1]
  let tippedBothWays = 0, leadChanges = 0, crossings = 0
  return {
    watch() {
      const supported = new Set<number>()
      let first = -1, high = 0, low = 0
      return {
        observe(race: RaceSimulation) {
          const tip = race.timberTilt(1)!
          assert.ok(Math.abs(tip) <= layout.bridge.maxTip, 'Timber bridge exceeded its stops.')
          if (first < 0) {
            const leader = race.marbles.reduce((a, b) => a.distance > b.distance ? a : b)
            if (leader.distance < bridgeSpans[0].start) {
              assert.equal(tip, 0, 'An unloaded bridge must stay still.')
              return
            }
            first = leader.id
          }
          high = Math.max(high, tip)
          low = Math.min(low, tip)
          for (const m of race.marbles) {
            if (supported.has(m.id) || m.distance < deck.start + track.radius || m.distance > deck.end - track.radius) continue
            if (race.rollingSurface(m, 'support') === 'wood') supported.add(m.id)
          }
        },
        finish(race: RaceSimulation) {
          if (high > .15 && low < -.15) tippedBothWays++
          if (race.marbles.some(m => m.finishTime! < race.marbles[first].finishTime!)) leadChanges++
          crossings += supported.size
        },
      }
    },
    report(heats: number) {
      assert.ok(crossings >= .95 * heats * track.laneCount, 'Marbles must ride the pivoting plank.')
      if (heats >= 100) {
        assert.ok(tippedBothWays >= .9 * heats, 'The bridge should tip in both directions in most heats.')
        assert.ok(leadChanges > 0, 'It should be possible to overtake after reaching the bridge.')
      }
      return { crossings, tippedBothWays, leadChanges }
    },
  }
}
