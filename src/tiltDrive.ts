import RAPIER from '@dimforge/rapier3d-compat'
import { clamp, type CourseTrack } from './courseGeometry'
import { bumper, flipper, flipperYaw, jackpot, sling, target, targetDropSeconds, tiltCue, tiltMachines, type TiltMachine } from './courses/tiltObstacles'
import type { MarbleState } from './simulation'

const turn = (angle: number) => ({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) })

function shape(m: TiltMachine) {
  // Bury each base to keep the edge of its collider underneath the inclined bed.
  switch (m.kind) {
    case 'bumper':
      return RAPIER.ColliderDesc.cylinder(bumper.height / 2 + .12, bumper.radius)
        .setTranslation(0, bumper.height / 2 - .12, 0).setRestitution(.4)
    case 'target':
      return RAPIER.ColliderDesc.roundCuboid(target.depth / 2 - .05, target.height / 2 + .05, target.width / 2 - .05, .05)
        .setTranslation(0, target.height / 2 - .1, 0).setRestitution(.03)
    case 'sling':
      return RAPIER.ColliderDesc.convexHull(new Float32Array(sling.points.flatMap(([x, z]) =>
        [x, -.3, z * m.side, x, sling.height, z * m.side])))!.setRestitution(.67)
    case 'flipper':
      return RAPIER.ColliderDesc.roundCuboid(flipper.length / 2, flipper.height / 2 - flipper.radius,
        .01, flipper.radius).setTranslation(flipper.length / 2, flipper.height / 2, 0).setRestitution(.24)
  }
}

export function attachTiltDrive(world: RAPIER.World, track: CourseTrack, seed: number) {
  const cue = tiltCue(seed)
  const machines = tiltMachines(track)
  const hits = machines.map(() => -Infinity)
  const byCollider = new Map<number, TiltMachine>()
  const moving: { body: RAPIER.RigidBody, m: TiltMachine }[] = []
  for (const m of machines) {
    const dynamic = m.kind === 'flipper' || m.kind === 'target'
    const desc = dynamic ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.fixed()
    const { x, y, z } = m.at
    const body = world.createRigidBody(desc.setTranslation(x, y, z)
      .setRotation(turn(m.kind === 'flipper' ? flipperYaw(m, cue) : m.yaw)))
    byCollider.set(world.createCollider(shape(m).setFriction(.04), body).handle, m)
    if (dynamic) moving.push({ body, m })
  }

  function advance(seconds: number) {
    for (const { body, m } of moving) {
      if (m.kind === 'flipper') body.setNextKinematicRotation(turn(flipperYaw(m, seconds + cue)))
      else {
        const age = seconds - hits[m.id]
        if (age > targetDropSeconds + .02) continue
        const { x, y, z } = m.at
        body.setNextKinematicTranslation({ x, y: y - (target.height + .12) * Math.min(1, age / targetDropSeconds), z })
      }
    }
  }

  function contact(handle: number, body: RAPIER.RigidBody, at: number) {
    const m = byCollider.get(handle)
    if (!m || at - hits[m.id] < .15 || (m.kind === 'target' && hits[m.id] !== -Infinity)) return
    hits[m.id] = at
    const { tx, tz, rx, rz, x, z } = m.at
    const pos = body.translation()
    const offset = (pos.x - x) * rx + (pos.z - z) * rz
    // A pop bumper fires sideways even on a dead-center strike. The rubber
    // slingshots kick the ball back into traffic and down the table.
    const kick = m.kind === 'bumper' ? (Math.abs(m.lateral) > 3 ? -m.side : Math.sign(offset) || m.side) * 2.6 : m.kind === 'sling' ? -m.side * 2.5 : 0
    const forward = m.kind === 'sling' ? 4.6 : 0
    if (kick) body.applyImpulse({ x: kick * rx + forward * tx, y: 0, z: kick * rz + forward * tz }, true)
    return m
  }

  function drive(marble: MarbleState, body: RAPIER.RigidBody, seconds: number, dt: number) {
    const s = marble.distance
    const { x, y, z, tx, tz, rx, rz } = track.sample(s)
    const p = marble.position, v = body.linvel()
    const lateral = (p.x - x) * rx + (p.z - z) * rz
    if (p.y > (Math.abs(lateral) < .25 ? y : track.sample(s, lateral).y) + track.radius + .1) return
    const speed = v.x * tx + v.z * tz
    const onRamp = s > jackpot.start && s < jackpot.end && Math.abs(lateral) < jackpot.halfWidth
    // The cabinet coils pulse in alternating lanes. Every marble crossing
    // the same point at the same time receives the same drive, regardless of rank.
    const phase = seconds + cue
    const pulse = 1.75 * Math.sin(.145 * s + 1.18 * lateral - .31 * phase)
    const pace = onRamp ? 8.4 : 6.17 + pulse + 1.18 * Math.sin((seconds * 5.15 - s) / 12)
    const along = clamp((pace - speed) * 1.5, -3, 5) * dt
    const across = speed < 1.2 ? -Math.sign(lateral) * 6.2 * dt : 0
    body.applyImpulse({ x: tx * along + rx * across, y: 0, z: tz * along + rz * across }, true)
  }
  return { hits, contact, advance, drive, isObstacle: (handle: number) => byCollider.has(handle) }
}
