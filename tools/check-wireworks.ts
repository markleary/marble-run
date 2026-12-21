import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import type { CourseTrack } from '../src/courseGeometry'
import type { WireworksTrack } from '../src/courses/wireworks'
import { FIXED_DT, type Impact, type RaceSimulation } from '../src/simulation'
import { bobbins, liftBarrier, liftInlet, upperLanes, receivingDeck } from '../src/courses/wireworks'
import { attachWireworksDrive } from '../src/wireworksDrive'
import design from '../src/courses/wireworks-layout.json'

/** Probe actual contact geometry independently of the course sampler and race rankings. */
export function checkWireworksContacts(course: CourseTrack) {
  const track = course as WireworksTrack
  const world = new RAPIER.World({ x: 0, y: -5.4, z: 0 })
  try {
    for (const mesh of track.collisions) {
      world.createCollider(RAPIER.ColliderDesc.trimesh(mesh.vertices, mesh.indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES))
    }
    world.step()
    // There must be air between the wires and a distinct contact surface under
    // each contact patch, including the tightest part of the drop.
    for (const s of [track.startS, 18, receivingDeck - .6, design.liftEnd + 4, design.upperEnd - 21, design.upperEnd - 3]) {
      const upper = s > design.liftEnd
      for (let lane = 0; lane < (upper ? upperLanes.length : track.laneCount); lane++) {
        const centerline = track.sample(s, upper ? upperLanes[lane] : (lane + .5) * track.laneWidth - track.halfWidth)
        assert.equal(world.castRay(new RAPIER.Ray({ ...centerline, y: centerline.y + .8 }, { x: 0, y: -1, z: 0 }), 2, true), null)
        const colliderHandles = new Set<number>()
        for (const side of [-1, 1] as const) {
          const cap = track.railPoint(s, lane, side, 0)
          const hit = world.castRay(new RAPIER.Ray({ ...cap, y: cap.y + .8 }, { x: 0, y: -1, z: 0 }), 2, true)
          assert.ok(hit && Math.abs(hit.timeOfImpact - .8) < .015, 'Each visible wire must support the marble.')
          colliderHandles.add(hit.collider.handle)
        }
        assert.equal(colliderHandles.size, 2, 'A channel needs two separate running wires.')
      }
    }
    for (const fraction of [.05, .25, .5, .75, .95]) {
      const s = design.forkStart + (design.forkEnd - design.forkStart) * fraction
      for (const lateral of [-track.halfWidth / 2, track.halfWidth / 2]) {
        const p = track.sample(s, lateral)
        const at = track.locate(p.x, p.z, s - .2, p.y + track.radius)
        assert.ok(Math.abs(at.s - s) < .01 && Math.abs(at.lateral - lateral) < .01, 'Branch checkpoints must map to common race progress.')
      }
    }
    // Release an isolated sphere into each branch from the catch deck. It must
    // pass the correct side of the tower and coast through the physical reunion.
    const mid = (design.forkStart + design.forkEnd) * .5, center = track.sample(mid)
    for (const side of [-1, 1]) {
      const p = track.sample(design.forkStart - 2, side * track.halfWidth * .55)
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y + track.radius + .01, p.z).setCanSleep(false).setCcdEnabled(true))
      world.createCollider(RAPIER.ColliderDesc.ball(track.radius).setMass(1).setFriction(.45), body)
      let s = design.forkStart - 2, passedTower = false
      for (let tick = 0; tick < 3600 && s < design.forkEnd + 2; tick++) {
        world.step()
        const pos = body.translation()
        s = track.locate(pos.x, pos.z, s, pos.y).s
        if (!passedTower && s >= mid) {
          const lateral = (pos.x - center.x) * center.rx + (pos.z - center.z) * center.rz
          assert.ok(side * lateral > track.radius, 'Isolated racer must round its own side of the tower.')
          passedTower = true
        }
      }
      assert.ok(passedTower && s >= design.forkEnd + 2, 'Each tower branch must rejoin the main deck from rest.')
      world.removeRigidBody(body)
    }
    // Seat one probe and ray-test the actual steel bar at every pocket,
    // independently of the position sent to the renderer.
    const lift = attachWireworksDrive(world, track, 1, () => {})
    const distance = (design.liftStart + design.liftEnd) / 2
    const position = { ...track.sample(distance), y: track.sample(design.liftStart).y + track.radius }
    const rotation = { x: 0, y: 0, z: 0, w: 1 }
    const probe = { id: 0, slot: 0, distance, previousDistance: liftInlet - .1, position, previousPosition: position,
      rotation, previousRotation: rotation, speed: 0, progress: 0, finishTime: null }
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(position.x, position.y, position.z))
    world.timestep = FIXED_DT
    for (let tick = 0; tick < 4 / FIXED_DT; tick++) {
      lift.advance([probe], [body], tick * FIXED_DT, FIXED_DT)
      probe.previousDistance = distance
      world.step()
      const height = lift.height(1)
      if (height < .5 && lift.barrier(1) > 0) continue
      for (const lateral of upperLanes) {
        const p = track.sample(design.liftStart + liftBarrier.x, lateral)
        const ray = new RAPIER.Ray({ ...p, y: position.y + 1 }, { x: 0, y: -1, z: 0 })
        assert.equal(!!world.castRay(ray, 1.2, true), height >= .5, 'The entrance collider must follow the bar.')
      }
    }
  } finally {
    world.free()
  }
}

/** Track physical passengers and wire contact, independent of the drive's reservations. */
export function watchWireworks(track: CourseTrack) {
  const hits = bobbins.map(() => 0), laneWins = upperLanes.map(() => 0)
  let trips = 0, waiters = 0, laterPasses = 0, laterWins = 0, railRiders = 0
  const floor = track.sample(design.liftStart)
  const seat = (design.liftStart + design.liftEnd) / 2
  return {
    watch() {
      const loaded = new Set<number>(), supported = new Set<number>(), released = new Set<number>()
      let previous = 0, rides = 0
      return {
        observe(race: RaceSimulation, impacts: readonly Impact[]) {
          const lift = race.wireworks!
          const height = lift.height(1)
          const bar = lift.barrier(1)
          if (height >= .5) assert.equal(bar, 1, 'The bar must be fully raised on both strokes.')
          if (bar < lift.barrier(0)) assert.equal(height, 0, 'The bar must stay closed until the car returns.')
          if (bar > lift.barrier(0)) {
            const clearance = design.liftStart + liftBarrier.x + liftBarrier.radius + track.radius
            for (const t of lift.tickets) if (t.trip === rides) {
              assert.ok(race.marbles[t.id].previousDistance > clearance, 'Do not close on a boarding passenger.')
            }
          }
          if (height < previous) assert.ok(Math.abs(lift.charge(1) - (1 - height)) < .01, 'Descent must wind the spring.')
          if (previous < .5 && height >= .5) {
            assert.equal(lift.charge(1), rides ? 1 : 0, 'Only returning cars have spring assistance.')
            const onboard = race.marbles.filter(m => Math.abs(m.distance - seat) < .1)
            assert.ok(onboard.length && onboard.length <= upperLanes.length, 'Invalid elevator load')
            const expected = lift.tickets.filter(t => t.trip === rides)
            assert.equal(onboard.length, expected.length)
            assert.equal(new Set(expected.map(t => t.lane)).size, onboard.length)
            for (const m of onboard) {
              assert.ok(!loaded.has(m.id) && expected.some(t => t.id === m.id))
              assert.ok(Math.abs(m.position.y - floor.y - design.liftRise * height - track.radius) < .02)
              loaded.add(m.id)
            }
            rides++
          }
          previous = height
          for (const m of race.marbles) {
            if (loaded.has(m.id) && !released.has(m.id) && m.liftOrder === undefined) {
              const forward = (m.distance - m.previousDistance) / FIXED_DT
              assert.ok(Math.abs(forward - (rides === 1 ? 3.3 : 4)) < .05, 'Incorrect speed off the elevator.')
              released.add(m.id)
            }
            if (supported.has(m.id) || m.distance < design.liftEnd + 8 || m.distance > design.upperEnd - 3) continue
            if (race.rollingSurface(m, 'support') === 'wire') supported.add(m.id)
          }
          for (const { id, obstacle } of impacts) if (obstacle === 'bobbin') {
            const i = bobbins.findIndex(b => Math.abs(race.marbles[id].distance - b.s) < b.radius + track.radius + .2)
            assert.ok(i >= 0)
            hits[i]++
          }
        },
        finish(race: RaceSimulation) {
          const tickets = race.wireworks!.tickets
          assert.equal(tickets.length, race.marbles.length)
          assert.equal(loaded.size, tickets.length)
          assert.equal(released.size, tickets.length)
          assert.equal(race.wireworks!.barrier(1), 0, 'The empty car must reopen for boarding.')
          assert.equal(supported.size, tickets.length)
          for (let i = 1; i < tickets.length; i++) {
            assert.ok(tickets[i].time >= tickets[i - 1].time && tickets[i].trip >= tickets[i - 1].trip)
          }
          const finish = (t: typeof tickets[number]) => race.marbles[t.id].finishTime!
          const winner = [...tickets].sort((a, b) => finish(a) - finish(b))[0]
          const firstTrip = tickets.filter(t => t.trip === 0)
          if (tickets.some(t => t.trip > 0 && firstTrip.some(earlier => finish(t) < finish(earlier)))) laterPasses++
          if (winner.trip > 0) laterWins++
          laneWins[winner.lane]++
          trips += rides
          waiters += tickets.length - firstTrip.length
          railRiders += supported.size
        },
      }
    },
    report(heats: number) {
      if (heats >= 100) {
        assert.ok(hits.every(n => n > 0), 'Each moving bobbin must make contact.')
        assert.ok(laneWins.every(n => n >= .15 * heats), 'Each upper pair should be competitive on a full grid.')
        assert.ok(laterPasses > 0, 'A later passenger must have a chance to catch a first-trip racer.')
        const laterShare = laterWins / heats
        assert.ok(laterShare >= .07 && laterShare <= .4,
          'Later riders must be competitive while the first trip retains an advantage.')
      }
      return { trips, waiters, railRiders, laneWins, laterPasses, laterWins, hits }
    },
  }
}
