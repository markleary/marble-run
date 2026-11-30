import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import type { CourseTrack } from '../src/courseGeometry'
import { motorwayBoosts, motorwayCars, motorwayCarPose, motorwayCue } from '../src/courses/motorway'
import { attachMotorwayDrive } from '../src/motorwayDrive'
import { FIXED_DT, RaceSimulation } from '../src/simulation'

/** Start a marble clear of each parked position and let the moving car knock it sideways. */
export function checkMotorway(track: CourseTrack) {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  world.timestep = FIXED_DT
  try {
    const seed = 23
    const advance = attachMotorwayDrive(world, track, seed)
    const probes = motorwayCars.map(car => {
      const start = motorwayCarPose(track, car, motorwayCue(seed))
      const direction = start.lateral >= car.center ? -1 : 1
      const p = track.sample(car.s, car.center + direction * car.travel)
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y + track.radius, p.z).setCanSleep(false))
      world.createCollider(RAPIER.ColliderDesc.ball(track.radius), body)
      return { p, direction, body }
    })
    const ticks = Math.ceil(Math.max(...motorwayCars.map(car => car.period)) / FIXED_DT)
    for (let tick = 1; tick <= ticks; tick++) {
      advance(tick * FIXED_DT)
      world.step()
    }
    for (const { p, direction, body } of probes) {
      const end = body.translation()
      const across = (end.x - p.x) * p.rx + (end.z - p.z) * p.rz
      assert.ok(direction * across > track.radius, 'Each die-cast car must physically displace a marble across the lane.')
    }
  } finally {
    world.free()
  }

  // A stationary pair should pick up the wheel speed before it leaves either launcher.
  for (const boost of motorwayBoosts) {
    const race = new RaceSimulation({ ...track, startS: boost.start + track.radius }, 2, 23)
    try {
      race.release()
      const exitSpeeds = new Map<number, number>()
      while (exitSpeeds.size < race.marbles.length && race.elapsed < 10 && !race.failure) {
        race.step()
        for (const marble of race.marbles) {
          if (marble.distance < boost.end || exitSpeeds.has(marble.id)) continue
          const { tx, tz } = track.sample(marble.distance)
          const dx = marble.position.x - marble.previousPosition.x
          const dz = marble.position.z - marble.previousPosition.z
          exitSpeeds.set(marble.id, (dx * tx + dz * tz) / FIXED_DT)
        }
      }
      assert.equal(exitSpeeds.size, 2, 'Both marbles must clear the booster from rest.')
      for (const speed of exitSpeeds.values()) {
        assert.ok(speed >= .8 * boost.targetSpeed, 'Booster exit speed was only ' + speed.toFixed(2))
      }
    } finally {
      race.dispose()
    }
  }
}
