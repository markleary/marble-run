import RAPIER from '@dimforge/rapier3d-compat'
import { clamp, ease, type CourseTrack } from './courseGeometry'
import { bobbinLateral, bobbins, liftInlet, upperLanes, wireworksCue } from './courses/wireworks'
import design from './courses/wireworks-layout.json'
import type { MarbleState, RegisterObstacle } from './simulation'

const { liftStart, liftEnd, liftRise } = design
const seat = (liftStart + liftEnd) / 2
const capacity = upperLanes.length
const boardingTime = 2.2, ascent = 1.45, discharge = .8, descent = .94

type Ticket = { id: number; lane: number; trip: number; time: number; seated: boolean }

/** The timing beam reserves a place in arrival order. Powered rollers guide
 * freely colliding balls into the nearest available pocket. Only a latched
 * passenger is kinematic, until the carriage feeds its pair of running wires. */
export function attachWireworksDrive(world: RAPIER.World, track: CourseTrack, seed: number, register: RegisterObstacle) {
  const cue = wireworksCue(seed)
  const position = (i: number, time: number) => track.sample(bobbins[i].s, bobbinLateral(bobbins[i], time + cue))
  const spools = bobbins.map(({ radius, height }, i) => {
    const p = position(i, 0)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y, p.z))
    const buried = .16, bevel = .09
    world.createCollider(RAPIER.ColliderDesc.roundCylinder((height + buried) / 2 - bevel, radius - bevel, bevel)
      .setTranslation(0, (height - buried) / 2, 0).setFriction(.16).setRestitution(.24), body)
    register(body, 'bobbin')
    return body
  })
  const floor = track.sample(liftStart)
  const { tx, tz, rx, rz } = floor
  const mid = track.sample(seat)
  const yaw = -.5 * Math.atan2(tz, tx)
  const car = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
    .setTranslation(mid.x, floor.y, mid.z).setRotation({ x: 0, y: Math.sin(yaw), z: 0, w: Math.cos(yaw) }))
  world.createCollider(RAPIER.ColliderDesc.cuboid((liftEnd - liftStart) / 2, .2, 3.06)
    .setTranslation(0, -.2, 0).setFriction(.48), car)

  const tickets: Ticket[] = []
  let trip = 0, departure = Infinity, fraction = 0, previous = 0
  function advance(marbles: MarbleState[], bodies: RAPIER.RigidBody[], now: number, dt: number) {
    spools.forEach((body, i) => body.setNextKinematicTranslation(position(i, now + dt)))
    if (now >= departure + ascent + discharge + descent) {
      trip++
      departure = Infinity
    }
    // Compare the interpolated crossings, including two in the same tick.
    const arrivals = marbles.filter(m => m.liftOrder === undefined && m.previousDistance < liftInlet && m.distance >= liftInlet)
      .map(m => ({ m, time: now - dt * (m.distance - liftInlet) / (m.distance - m.previousDistance) }))
      .sort((a, b) => a.time - b.time)
    if (!arrivals.length && !tickets.length) return
    for (const { m, time } of arrivals) {
      // Fill waiting rows in order while the car is away. Once it returns,
      // waiting time already counts toward the first rider's boarding window.
      let ride = Math.max(trip, tickets.at(-1)?.trip ?? trip)
      let riders = tickets.filter(t => t.trip === ride)
      const closed = ride === trip && (departure !== Infinity || (riders.length > 0 && time > riders[0].time + boardingTime))
      if (closed || riders.length === capacity) {
        ride++
        riders = []
      }
      const l = (m.position.x - floor.x) * rx + (m.position.z - floor.z) * rz
      const lanes = upperLanes.map((_, i) => i).filter(i => riders.every(t => t.lane !== i))
      const lane = lanes.sort((a, b) => Math.abs(upperLanes[a] - l) - Math.abs(upperLanes[b] - l))[0]
      m.liftOrder = tickets.length
      tickets.push({ id: m.id, lane, trip: ride, time, seated: false })
    }
    const riders = tickets.filter(t => t.trip === trip)
    if (departure === Infinity && riders.length && riders.every(t => t.seated)
        && (riders.length === capacity || tickets.length === marbles.length || now >= riders[0].time + boardingTime)) {
      departure = now
    }
    const t = now + dt - departure
    previous = fraction
    fraction = ease(0, ascent, t) - ease(ascent + discharge, ascent + discharge + descent, t)
    const y = floor.y + liftRise * fraction
    car.setNextKinematicTranslation({ x: mid.x, y, z: mid.z })
    for (const ticket of tickets) {
      const { id, lane } = ticket
      if (ticket.trip < trip) continue
      const m = marbles[id], body = bodies[id], lateral = upperLanes[lane]
      if (ticket.seated) {
        if (now < departure + ascent) {
          body.setNextKinematicTranslation({ x: mid.x + rx * lateral, y: y + track.radius, z: mid.z + rz * lateral })
        } else if (body.isKinematic()) {
          m.liftOrder = undefined
          body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
          const speed = 3.3
          body.setLinvel({ x: tx * speed, y: 0, z: tz * speed }, true)
          body.setAngvel({ x: tz * speed / track.radius, y: 0, z: -tx * speed / track.radius }, true)
        }
        continue
      }
      const row = ticket.trip - trip
      const target = row ? liftStart - .85 - (row - 1) * 1.1 : seat
      const ds = target - m.distance
      const dl = lateral - (m.position.x - floor.x) * rx - (m.position.z - floor.z) * rz
      if (!row && Math.hypot(ds, dl) < .035 && Math.abs(m.position.y - floor.y - track.radius) < .04) {
        ticket.seated = true
        body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true)
        body.setNextKinematicTranslation({ x: mid.x + rx * lateral, y: floor.y + track.radius, z: mid.z + rz * lateral })
        continue
      }
      const forward = clamp(ds * 5, -2, 4.9), sideways = clamp(dl * 4, -4, 4)
      const vx = forward * tx + sideways * rx, vz = forward * tz + sideways * rz
      const grip = 1 - Math.exp(-14 * dt)
      const v = body.linvel(), spin = body.angvel(), inertia = .4 * track.radius ** 2
      body.applyImpulse({ x: grip * (vx - v.x), y: 0, z: grip * (vz - v.z) }, true)
      body.applyTorqueImpulse({ x: grip * inertia * (vz / track.radius - spin.x),
        y: 0, z: grip * inertia * (-vx / track.radius - spin.z) }, true)
    }
  }
  return {
    advance, tickets,
    floorAt: (s: number) => s > liftStart && s < liftEnd ? floor.y + fraction * liftRise : undefined,
    height: (alpha: number) => previous + (fraction - previous) * alpha,
  }
}
