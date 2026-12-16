import RAPIER from '@dimforge/rapier3d-compat'
import { clamp, type CourseTrack } from './courseGeometry'
import { beaters, beaterYaw, breakfastCue, butter, deckSlope, paddleLift, paddles, pinOffset, rollingPin, tray, traySample } from './courses/breakfastObstacles'
import type { MarbleState, RegisterObstacle } from './simulation'

const yaw = (angle: number) => ({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) })

export function attachBreakfastDrive(world: RAPIER.World, track: CourseTrack, seed: number, register: RegisterObstacle) {
  const cue = breakfastCue(seed)
  const moving = (x: number, y: number, z: number) =>
    world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))
  const whisks = beaters.map(beater => {
    const p = track.sample(beater.s, beater.lateral)
    const body = moving(p.x, p.y, p.z)
    body.setRotation(yaw(beaterYaw(beater, cue)), true)
    for (const side of [-1, 1]) {
      world.createCollider(RAPIER.ColliderDesc.cylinder(beater.height / 2 + .1, beater.radius)
        .setTranslation(side * beater.reach, beater.height / 2 - .1, 0).setFriction(.04).setRestitution(.25), body)
    }
    register(body, 'eggbeater')
    return { body, beater }
  })
  const { s, radius, width, handle } = rollingPin
  const pinPoint = (t: number) => {
    const { x, y, z } = track.sample(s, pinOffset(t))
    return { x, y: y + radius, z }
  }
  const center = pinPoint(cue)
  const pin = moving(center.x, center.y, center.z)
  // Round ends let a marble glance around the barrel as the handles slide.
  const axle = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }
  world.createCollider(RAPIER.ColliderDesc.roundCylinder(width / 2 - .16, radius - .16, .16)
    .setRotation(axle).setFriction(.08).setRestitution(.18), pin)
  world.createCollider(RAPIER.ColliderDesc.capsule(width / 2 + handle - .16, .16).setRotation(axle), pin)
  register(pin, 'rollingPin')

  const lifts = paddles.map(plate => {
    const p = track.sample(plate.s, plate.lateral)
    const body = moving(p.x, p.y + paddleLift(plate, cue), p.z)
    const tilt = -Math.atan(deckSlope) * p.tx
    world.createCollider(RAPIER.ColliderDesc.roundCuboid(plate.length / 2 - .06, .04, plate.width / 2 - .06, .06)
      .setTranslation(0, -.1, 0).setRotation({ x: 0, y: 0, z: Math.sin(tilt / 2), w: Math.cos(tilt / 2) })
      .setRestitution(.05).setFriction(.08), body)
    register(body, plate.kind)
    return { body, plate, p }
  })
  function advance(seconds: number) {
    const t = cue + seconds
    for (const { body, beater } of whisks) body.setNextKinematicRotation(yaw(beaterYaw(beater, t)))
    pin.setNextKinematicTranslation(pinPoint(t))
    for (const { body, plate, p } of lifts) body.setNextKinematicTranslation({ x: p.x, y: p.y + paddleLift(plate, t), z: p.z })
  }

  // The kitchen belts alternate their pull across the width of the deck.
  // Grip is local to a strip and the race clock, independent of the running order.
  function drive(m: MarbleState, body: RAPIER.RigidBody, seconds: number, dt: number) {
    const s = m.distance
    const upper = s >= tray.start && s <= tray.end && m.position.y > traySample(track, s).y
    const p = upper ? traySample(track, s) : track.sample(s)
    const across = (m.position.x - p.x) * p.rx + (m.position.z - p.z) * p.rz
    const floor = upper ? p.y : track.sample(s, across).y
    if (m.position.y > floor + track.radius + .1) return
    const v = body.linvel(), speed = v.x * p.tx + v.z * p.tz
    const slick = butter.some(patch => s >= patch.start && s < patch.end)
    const wave = 1.85 * Math.sin(.19 * s + 1.1 * across - .35 * (seconds + cue))
    const pace = upper ? 7.1 : slick ? 6.7 : 5.82 + wave + 1.28 * Math.sin((5.04 * seconds - s) / 8.2)
    // Keep the last belt moving briskly as the two routes rejoin.
    const target = s >= tray.end ? Math.max(6.65, pace) : pace
    const along = clamp((target - speed) * 1.5, -3, 5) * dt
    const pinZone = Math.abs(s - rollingPin.s) < 3
    const sideways = speed >= 1.5 ? 0 : pinZone
      ? Math.sign(across - pinOffset(seconds + cue)) * 7.5 * clamp(4 - Math.abs(across), 0, 1) * dt
      : -Math.sign(across) * 5.8 * dt
    body.applyImpulse({ x: p.tx * along + p.rx * sideways, y: 0, z: p.tz * along + p.rz * sideways }, true)
  }
  return { advance, drive }
}
