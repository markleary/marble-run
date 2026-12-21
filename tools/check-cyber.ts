import assert from 'node:assert/strict'
import type { CourseTrack } from '../src/courseGeometry'
import { activeLane, cyberCue, jetPressure, pulseLanes, sideJets, skyCabPose, skyCabs } from '../src/courses/cyber'
import { FIXED_DT, RaceSimulation, type Impact } from '../src/simulation'
import { watchLeaders } from './check-leaders'

// Seed 4 puts the last marble on the right of the last qualifier at CP3.
// Both must change sides, and the rejected marble used to overshoot its cup.
function checkCrossingCut(track: CourseTrack) {
  const race = new RaceSimulation(track, 5, 4, 'knockout')
  const gate = race.competition!.gates[2]
  try {
    race.release()
    while (gate.divertedAt === null && !race.failure && !race.finished) race.step()
    assert(gate.divertedAt !== null)
    const [qualifier, cut] = gate.arrivals.slice(-2).map(a => race.marbles[a.id])
    const rightOfQualifier = () => (cut.position.x - qualifier.position.x) * gate.line.rx
      + (cut.position.z - qualifier.position.z) * gate.line.rz
    assert(rightOfQualifier() > 0 && qualifier.distance - cut.distance < 2 * track.radius)
    while (rightOfQualifier() > 0 && race.elapsed < gate.divertedAt + 2 && !race.failure) race.step()
    assert(rightOfQualifier() <= 0 && qualifier.distance - cut.distance >= 2 * track.radius,
      'The cut marble should switch behind the qualifier with room to roll')
    while (gate.pocketAt === null && race.elapsed < gate.divertedAt + 4 && !race.failure) race.step()
    assert(gate.pocketAt !== null, 'The cut marble missed the CP3 pocket')
  } finally {
    race.dispose()
  }
}

/** Let a full row go from rest on each strip. The unpowered lane should
 * coast on gravity alone, and the jets should push as their shutters show. */
export function checkCyber(track: CourseTrack) {
  checkCrossingCut(track)
  for (const zone of [...pulseLanes, ...sideJets]) {
    const startS = zone.start + 1
    const p = track.sample(startS)
    const race = new RaceSimulation({ ...track, startS }, track.laneCount, 23)
    const cue = cyberCue(race.seed)
    try {
      race.release()
      race.step()
      for (const m of race.marbles) {
        const dx = m.position.x - m.previousPosition.x, dz = m.position.z - m.previousPosition.z
        if (pulseLanes.includes(zone)) {
          const lit = Math.sign(m.slot + .5 - track.laneCount / 2) === activeLane(zone, cue)
          assert.equal(m.pulseBoost, lit, 'Only the lit half of a pulse lane should fire')
          const speed = (dx * p.tx + dz * p.tz) / FIXED_DT
          assert.equal(speed > .04, lit, 'The powered lane must accelerate from rest')
        } else {
          const pressure = jetPressure(zone, cue)
          assert.ok((dx * p.rx + dz * p.rz) * pressure > 0, 'A side jet pushed against its airflow')
        }
      }
    } finally {
      race.dispose()
    }
  }
  for (const cab of skyCabs) {
    assert(track.halfWidth - cab.travel - cab.width / 2 > 2 * track.radius,
      'Leave a clear line along both guards throughout the figure eight')
  }
}

export function watchCyber(track: CourseTrack) {
  const cabHits = skyCabs.map(() => 0)
  let changes = 0, leaders = 0, spread = 0
  function watch() {
    const order = watchLeaders()
    function observe(race: RaceSimulation, impacts: readonly Impact[]) {
      for (const impact of impacts) {
        if (impact.obstacle !== 'skyCab') continue
        const m = race.marbles[impact.id]
        const index = skyCabs.findIndex(cab => {
          if (Math.abs(cab.s - m.distance) > 5) return false
          const pose = skyCabPose(track, cab, race.elapsed + cyberCue(race.seed))
          const dx = m.position.x - pose.x, dz = m.position.z - pose.z
          const p = track.sample(cab.s)
          return Math.abs(dx * p.tx + dz * p.tz) < cab.length / 2 + track.radius + .1
            && Math.abs(dx * p.rx + dz * p.rz) < cab.width / 2 + track.radius + .1
        })
        assert(index >= 0, 'Cab contact recorded away from visible traffic')
        cabHits[index]++
      }
      order.observe(race)
    }
    function finish(race: RaceSimulation) {
      const times = race.marbles.map(m => m.finishTime!)
      spread += Math.max(...times) - Math.min(...times)
      changes += order.changes
      leaders += order.leaders
    }
    return { observe, finish }
  }
  function report(heats: number) {
    if (heats >= 100) {
      assert(cabHits.every(h => h > 0), 'Every cab should make contact')
      assert(changes / heats >= 4, 'Target at least four sustained lead changes per full grid')
      assert(spread / heats < 12, 'Mean gap from winner to last must stay under twelve seconds')
    }
    return { cabHits, meanChanges: changes / heats, meanLeaders: leaders / heats, meanSpread: +(spread / heats).toFixed(2) }
  }
  return { watch, report }
}
