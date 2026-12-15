import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import type { CourseTrack } from '../src/courseGeometry'
import { frostlineCue, stonePose, stones } from '../src/courses/frostline'
import { attachFrostlineDrive } from '../src/frostlineDrive'
import { FIXED_DT, type RaceSimulation } from '../src/simulation'

/** With gravity and the track removed, only a stone's sweep can move its probe. */
export function checkFrostline(track: CourseTrack) {
  assert.ok(stones.length, 'Curling Run needs a moving stone.')
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  try {
    world.timestep = FIXED_DT
    const seed = 23
    const advance = attachFrostlineDrive(world, track, seed)
    const probes = stones.map(stone => {
      const gap = track.halfWidth - Math.abs(stone.center) - stone.travel - stone.radius
      assert.ok(gap > 2 * track.radius, 'A marble must fit beside the stone even at full travel.')
      const start = stonePose(track, stone, frostlineCue(seed))
      const direction = start.lateral >= stone.center ? -1 : 1
      const lateral = stone.center + direction * stone.travel
      assert.ok(Math.abs(start.lateral - lateral) > stone.radius + track.radius, 'Probe must start clear of the stone.')
      const p = track.sample(stone.s, lateral)
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y + track.radius, p.z).setCanSleep(false))
      world.createCollider(RAPIER.ColliderDesc.ball(track.radius).setMass(1), body)
      return { p, direction, body }
    })
    const ticks = Math.ceil(Math.max(...stones.map(stone => stone.period)) / FIXED_DT)
    for (let tick = 1; tick <= ticks; tick++) {
      advance(tick * FIXED_DT)
      world.step()
    }
    for (const [i, { p, direction, body }] of probes.entries()) {
      const end = body.translation()
      const across = (end.x - p.x) * p.rx + (end.z - p.z) * p.rz
      assert.ok(direction * across > track.radius, `Stone ${i + 1} failed to push a marble sideways in its direction of travel.`)
    }
  } finally {
    world.free()
  }
}

/** Count each racer once per stone, even when contact lasts several ticks. */
export function watchCurlingStones(track: CourseTrack) {
  const hits = stones.map(() => new Set<string>())
  const hitHeats = new Set<number>()
  return {
    observe(race: RaceSimulation) {
      for (const [i, stone] of stones.entries()) {
        // Include a tick of travel since the contact impulse was applied.
        for (const marble of race.marbles) {
          if (Math.abs(marble.distance - stone.s) > stone.radius + track.radius + marble.speed * FIXED_DT) continue
          if (!race.hitMovingObstacle(marble)) continue
          hits[i].add(`${race.seed}/${marble.id}`)
          hitHeats.add(race.seed)
        }
      }
    },
    report(heats: number) {
      if (heats >= 100) {
        assert.ok(hits.every(set => set.size > 0), 'Every curling stone must hit a racer during the soak.')
        assert.ok(hitHeats.size >= .75 * heats, 'A curling stone should hit a racer in at least 75% of full fields.')
      }
      return { stoneHits: hits.map(set => set.size), heatsWithStoneHits: hitHeats.size }
    },
  }
}
