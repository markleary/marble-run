import assert from 'node:assert/strict'
import { RaceAwards, type RaceAward } from '../src/awards'
import { cruxJumps } from '../src/courses/crux'
import { orreryJumps } from '../src/courses/orreryJumps'
import { liveries } from '../src/liveries'
import { compareRacePosition } from '../src/raceTiming'
import { FIXED_DT, initPhysics, RaceSimulation } from '../src/simulation'
import { buildTrack, type CourseId } from '../src/track'
import { courseCallsAvailable } from '../src/viraj'
import { watchCourseJumps } from './check-jumps'

await initPhysics()
const seen = new Set<string>()
function play(course: CourseId, seed: number, knockout = false) {
  const track = buildTrack(course)
  const race = new RaceSimulation(track, 6, seed, knockout ? 'knockout' : 'endurance')
  const ramps = course === 'orrery' ? orreryJumps : course === 'crux' ? cruxJumps : undefined
  const jumps = ramps && watchCourseJumps(track, race, ramps)
  try {
    race.release()
    while (!race.finished && !race.failure) {
      race.step()
      jumps?.observe()
    }
    assert(!race.failure, race.failure ?? '')
    const order = [...race.marbles].sort(compareRacePosition)
    const gates = race.competition?.gates
    const awards = race.awards.highlights(gates)
    assert(awards.length >= 1 && awards.length <= 2)
    assert.equal(new Set(awards.map(a => a.id)).size, awards.length)
    for (const award of awards) {
      seen.add(award.kind)
      for (const color of liveries.keys()) assert(courseCallsAvailable('award/' + award.kind + '/' + color))
      assert(award.title && award.detail && race.marbles[award.id])
      if (!knockout) assert.notEqual(award.kind, 'whisker')
      if (!track.takeoffs.length && course !== 'breakfast') assert.notEqual(award.kind, 'flyer')
      if (award.kind === 'late') {
        const last = order.filter(m => m.finishTime !== null).at(-1)!
        assert.equal(award.id, last.id)
        assert(award.detail.startsWith((last.finishTime! - order[0].finishTime!).toFixed(2) + ' s'))
      }
      if (award.kind === 'flyer' && jumps) {
        // Compare with the soak's independent contact measurements across every ramp.
        const times = jumps.seconds()
        const total = race.marbles.map(m => times.reduce((sum, ramp) => sum + ramp[m.id], 0))
        assert.equal(total[award.id], Math.max(...total))
        assert.equal(award.detail, total[award.id].toFixed(2) + ' s airborne')
      }
    }
    assert.deepEqual(race.marbles.map(m => m.id), [0, 1, 2, 3, 4, 5])
    for (let tick = 0; tick < 30; tick++) race.coast()
    assert.deepEqual(race.awards.highlights(gates), awards, 'The catch tray cannot change an award')
    return awards
  } finally {
    race.dispose()
  }
}

const find = (awards: RaceAward[], kind: string) => {
  const award = awards.find(a => a.kind === kind)
  assert(award, 'Missing ' + kind)
  return [award.id, award.detail]
}

const photo = play('afterglow', 17, true)
assert.deepEqual(find(photo, 'whisker'), [5, '0.185 s clear at CP 3'])
assert.deepEqual(find(photo, 'heartbreaker'), [4, 'Lost the lead at 96%'])
play('afterglow', 17)
const rally = play('frostline', 30)
assert.deepEqual(find(rally, 'comeback'), [1, 'Gained 5 places'])
assert.deepEqual(find(rally, 'untouchable'), [5, '0 obstacle hits'])
const hit = play('frostline', 1)
assert.deepEqual(find(hit, 'cannonball'), [0, 'Hardest hit · 17.02 N·s'])
assert.deepEqual(find(hit, 'front'), [2, 'Led for 23.1 s'])
assert.equal(find(play('orrery', 30), 'flyer')[0], 3)
// Two airborne racers collide over a gap. Neither has landed on the deck yet.
assert.deepEqual(find(play('crux', 30), 'flyer'), [2, '12.60 s airborne'])
assert.equal(find(play('breakfast', 1), 'flyer')[0], 1)
assert.equal(find(play('prism', 30), 'late')[0], 2)
assert.equal(seen.size, 8)

// Simulate overlapping contact events, including two that exceed the sound
// ceiling and an even bigger hit after the stripe. Ignore the seat transfer.
const race = new RaceSimulation(buildTrack('prism'), 2, 0)
try {
  const [a, b] = race.marbles
  const awards = new RaceAwards([a, b], FIXED_DT, 0, [])
  a.stagingAt = 1
  awards.impact(a, 30, 1, 27)
  a.stagingAt = undefined
  awards.impact(a, 5, 2, 27)
  awards.impact(a, 6, 2.01, 27)
  awards.impact(b, 7, 2.02, 42)
  awards.impact(b, 9, 2.03, 43)
  a.finishTime = 3
  b.finishTime = 3.01
  awards.impact(a, 20, 3.1, 38)
  awards.observe(3.2, () => true)
  const result = awards.highlights()
  assert.deepEqual(find(result, 'untouchable'), [0, 'Fewest obstacle hits · 1'])
  assert.deepEqual(find(result, 'cannonball'), [1, 'Hardest hit · 9.00 N·s'])
} finally {
  race.dispose()
}

console.log('All eight awards, color calls, jump totals, cuts and finish locks passed.')
