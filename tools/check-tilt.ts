import assert from 'node:assert/strict'
import type { CourseTrack } from '../src/courseGeometry'
import { onJackpot, target, targetDropSeconds, tiltMachines } from '../src/courses/tiltObstacles'
import type { Impact, RaceSimulation } from '../src/simulation'

// Use the same rule as the baseline comparison with Santa, Motorway and
// Afterglow. A momentary lead from two marbles touching doesn't count.
export function watchTilt(track: CourseTrack) {
  const machines = tiltMachines(track)
  const contacts = { bumper: 0, target: 0, sling: 0, flipper: 0 }
  let changes = 0, leaders = 0, rampHeats = 0, clearPasses = 0
  function watch() {
    const seen = new Set<number>(), knocked = new Map<number, number>()
    let candidate = -1, since = 0, confirmed = -1
    let tookRamp = false
    function observe(race: RaceSimulation, impacts: readonly Impact[]) {
      const { elapsed, marbles } = race
      for (const hit of impacts) {
        const kind = hit.obstacle
        if (!kind) continue
        assert(kind === 'bumper' || kind === 'target' || kind === 'sling' || kind === 'flipper')
        const index = hit.switchId
        assert(index !== undefined && machines[index].kind === kind)
        assert.equal(race.tiltHits![index], elapsed)
        contacts[kind]++
        if (kind === 'target') {
          assert(!knocked.has(index), 'Each target should release exactly once')
          knocked.set(index, hit.id)
        }
      }
      for (const marble of marbles) {
        tookRamp ||= onJackpot(track, marble.distance, marble.position)
        for (const [i, hitter] of knocked) {
          const m = machines[i]
          if (hitter === marble.id || marble.previousDistance >= m.s || marble.distance < m.s) continue
          const { x, z, rx, rz } = m.at
          const offset = (marble.position.x - x) * rx + (marble.position.z - z) * rz
          if (Math.abs(offset) < target.width / 2 && elapsed > race.tiltHits![i] + targetDropSeconds) clearPasses++
        }
      }
      if (elapsed < 4 || marbles.some(m => m.finishTime !== null)) return
      const first = marbles.reduce((a, b) => a.distance >= b.distance ? a : b)
      if (candidate !== first.id) {
        candidate = first.id
        since = elapsed
      }
      if (elapsed - since < 2 || confirmed === candidate) return
      if (confirmed !== -1) changes++
      confirmed = candidate
      seen.add(confirmed)
    }
    function finish(race: RaceSimulation) {
      leaders += seen.size
      if (tookRamp) rampHeats++
      assert.equal(knocked.size, machines.filter(m => m.kind === 'target' && Number.isFinite(race.tiltHits![m.id])).length)
    }
    return { observe, finish }
  }
  function report(heats: number) {
    const meanChanges = changes / heats
    if (heats >= 100) {
      assert(meanChanges >= 6 && meanChanges <= 10, 'Target 6–10 sustained lead changes in full fields')
      assert(rampHeats > 0 && rampHeats < heats, 'The narrow jackpot route should be optional')
      assert(clearPasses > 0, 'Racers should use gaps left by earlier hits')
      assert(Object.values(contacts).every(n => n > 0), 'Every type of pinball switch should fire')
    }
    return { meanChanges, meanLeaders: leaders / heats, contacts, rampHeats, clearPasses }
  }
  return { watch, report }
}
