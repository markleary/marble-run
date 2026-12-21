import assert from 'node:assert/strict'
import type { CourseTrack } from '../src/courseGeometry'
import { express, mailPose, points, train, turntable, suitcases } from '../src/courses/mail'
import { crossingTime } from '../src/raceTiming'
import { FIXED_DT, type Impact, type RaceSimulation } from '../src/simulation'

function checkCrossing(track: CourseTrack) {
  const origin = track.sample(train.s)
  let open = false, warned = false, occupied = false
  for (let t = 0; t <= train.period; t += FIXED_DT) {
    const pose = mailPose(track, train, t)
    const nose = (pose.x - origin.x) * origin.rx + (pose.z - origin.z) * origin.rz - train.width / 2
    assert.ok(nose + track.halfWidth > 2 * track.radius, 'The crossing must leave the bypass open.')
    if (nose < track.halfWidth) {
      assert.ok(pose.warning, 'Signals must flash whenever the crossing is occupied.')
      if (nose < 0) occupied = true
    } else if (pose.warning) warned = true
    else open = true
  }
  assert.ok(open && warned && occupied, 'Check green, advance warning and a train across the centerline.')
}

/** Read actual contact events and center crossings. The last timing beam sits
 * upstream of the funnel so that the rack cannot influence the pass count. */
export function watchMail(track: CourseTrack) {
  checkCrossing(track)
  const machinery = { points: [points], train: [train], turntable: [turntable], suitcase: suitcases }
  const hits = { points: 0, train: 0, turntable: 0, suitcase: 0 }
  const routes = { express: 0, siding: 0 }
  const mergeLeads = { express: 0, siding: 0 }
  const straightS = express.merge + 17
  const straight = track.sample(straightS)
  let mixed = 0, narrowMerges = 0, expressPasses = 0
  return {
    watch() {
      let straightLeader: number | undefined, first = Infinity
      return {
        observe(race: RaceSimulation, impacts: readonly Impact[]) {
          for (const { obstacle, id } of impacts) {
            if (!obstacle) continue
            assert.ok(obstacle === 'points' || obstacle === 'train' || obstacle === 'turntable' || obstacle === 'suitcase')
            const s = race.marbles[id].distance
            assert.ok(machinery[obstacle].some(item => Math.abs(item.s - s) < item.length / 2 + track.radius + .3),
              'Mail impact away from ' + obstacle)
            hits[obstacle]++
          }
          for (const m of race.marbles) {
            if (m.distance < express.entry || m.previousDistance > straightS) continue
            const route = race.mailRoutes![m.id]
            assert.ok(route)
            // Both timing beams occupy straight sections. A fractional center
            // crossing in course distance must match the world-space sensor.
            for (const beam of [express.entry, express.merge]) {
              if (m.previousDistance >= beam || m.distance < beam) continue
              const expected = race.elapsed - FIXED_DT * (m.distance - beam) / (m.distance - m.previousDistance)
              const time = beam === express.entry ? route.enteredAt : route.mergedAt
              assert.ok(time !== undefined && Math.abs(time - expected) < 1e-8)
            }
            if (m.distance < straightS) continue
            const time = crossingTime(m, straight, 0, race.elapsed, FIXED_DT)
            if (time !== null && time < first) {
              straightLeader = m.id
              first = time
            }
          }
        },
        finish(race: RaceSimulation) {
          // The finalists and the last reject all took one of the routes.
          // Earlier rejects are still in the pockets upstream of the split.
          const order = race.competition!.gates.at(-1)!.arrivals.map(({ id }) => {
            const route = race.mailRoutes![id]
            assert.ok(route && route.mergedAt !== undefined && route.enteredAt < route.mergedAt)
            routes[route.route]++
            return route
          }).sort((a, b) => a.mergedAt! - b.mergedAt!)
          assert.ok(straightLeader !== undefined)
          const [leader, second] = order
          if (!order.some(r => r.route !== leader.route)) return
          mixed++
          mergeLeads[leader.route]++
          const gap = second.mergedAt! - leader.mergedAt!
          if (second.route !== leader.route && gap > 0 && gap <= .18) narrowMerges++
          if (leader.route === 'siding' && race.mailRoutes![straightLeader]!.route === 'express') expressPasses++
        },
      }
    },
    report(heats: number) {
      if (heats >= 100) {
        assert.ok(Object.values(hits).every(n => n > 0), 'Each yard mechanism must make contact.')
        assert.ok(mixed >= .65 * heats, 'Both routes should see traffic in most full fields.')
        assert.ok(expressPasses > 0, 'The express bank should carry enough speed to pass after the merge.')
      }
      return { hits, routes, mixed, mergeLeads, narrowMerges, expressPasses }
    },
  }
}
