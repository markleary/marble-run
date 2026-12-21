import RAPIER from '@dimforge/rapier3d-compat'
import { clamp, type CourseTrack } from './courseGeometry'
import { bridgePose, bridgeSpans } from './courses/timber'
import layout from './courses/timber-layout.json'

const { maxTip } = layout.bridge
const arm = (bridgeSpans[1].end - bridgeSpans[1].start) / 2

// Yaw into the straight, then pitch around the local cross-track axle.
function rotation({ yaw, pitch }: ReturnType<typeof bridgePose>) {
  const sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2)
  const sp = Math.sin(pitch / 2), cp = Math.cos(pitch / 2)
  return { x: sy * sp, y: sy * cp, z: cy * sp, w: cy * cp }
}

export function attachTimberDrive(world: RAPIER.World, track: CourseTrack, register: (floor: RAPIER.Collider) => void) {
  const plates = bridgeSpans.map(span => {
    const pose = bridgePose(track, span, 0)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(pose.x, pose.y, pose.z).setRotation(rotation(pose)))
    const floor = world.createCollider(RAPIER.ColliderDesc.cuboid(pose.length / 2, .14, track.halfWidth)
      .setTranslation(0, -.14, 0).setFriction(.48).setRestitution(.08), body)
    register(floor)
    // Long side plates overlap at the hinges, closing the moving V-shaped gap.
    const halfHeight = track.wallHeight(span.start) / 2
    for (const side of [-1, 1]) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(pose.length / 2 + .8, halfHeight + .1, .05)
        .setTranslation(0, halfHeight - .1, side * (track.halfWidth + .05)).setFriction(.12), body)
    }
    return { span, body, floor }
  })
  const deck = plates[1].floor
  const pivot = track.sample(bridgeSpans[1].start + arm)
  let previous = 0, tip = 0, speed = 0
  function advance(dt: number) {
    // Integrate the actual normal impulses about the pivot. Airborne racers
    // exert no torque. Opposite loads cancel, independent of lane or rank.
    let impulse = 0
    world.contactPairsWith(deck, other => {
      if (!other.parent()?.isDynamic()) return
      const p = other.translation()
      const lever = (pivot.x - p.x) * pivot.tx + (pivot.z - p.z) * pivot.tz
      world.contactPair(deck, other, manifold => {
        for (let i = 0; i < manifold.numContacts(); i++) impulse += lever * manifold.contactImpulse(i)
      })
    })
    // A torsion spring restores the unloaded deck. Damping and mechanical
    // stops cap the speed of the tips under a full field.
    previous = tip
    speed += impulse * arm / 14 - (13 * tip + 5.4 * speed) * dt
    speed = clamp(speed, -1.35, 1.35)
    tip = clamp(tip + speed * dt, -maxTip, maxTip)
    if (Math.abs(tip) === maxTip) speed = 0
    if (Math.abs(tip) + Math.abs(speed) < .00001) tip = speed = 0
    if (tip === previous) return
    for (const { span, body, floor } of plates) {
      const pose = bridgePose(track, span, tip)
      floor.setHalfExtents({ x: pose.length / 2, y: .14, z: track.halfWidth })
      body.setNextKinematicTranslation(pose)
      body.setNextKinematicRotation(rotation(pose))
    }
  }
  return { advance, interpolate: (alpha: number) => previous + alpha * (tip - previous) }
}
