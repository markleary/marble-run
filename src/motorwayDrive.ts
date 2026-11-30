import RAPIER from '@dimforge/rapier3d-compat'
import type { CourseTrack } from './courseGeometry'
import { motorwayCars, motorwayCarPose, motorwayCue } from './courses/motorway'

export function attachMotorwayDrive(world: RAPIER.World, track: CourseTrack, seed: number,
    onCarCollider?: (collider: RAPIER.Collider) => void) {
  const cue = motorwayCue(seed)
  const bodies = motorwayCars.map(car => {
    const p = motorwayCarPose(track, car, cue)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(p.x, p.y, p.z).setRotation({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }))
    // A rounded sill catches the marble at axle height; the narrower cabin
    // represents the glazed upper body without squaring off the bonnet.
    const bevel = .13, sill = .49
    const base = RAPIER.ColliderDesc.roundCuboid(car.width / 2 - bevel, sill / 2 - bevel, car.length / 2 - bevel, bevel)
      .setTranslation(0, sill / 2 + .045, 0).setFriction(.12).setRestitution(.08)
    const roof = RAPIER.ColliderDesc.roundCuboid(car.width * .42 - bevel, (car.height - sill) / 2 - bevel,
      car.length * .26 - bevel, bevel).setTranslation(0, (sill + car.height) / 2, -.08).setFriction(.16).setRestitution(.10)
    for (const shape of [base, roof]) {
      const collider = world.createCollider(shape, body)
      onCarCollider?.(collider)
    }
    return body
  })
  return (seconds: number) => bodies.forEach((body, i) => {
    body.setNextKinematicTranslation(motorwayCarPose(track, motorwayCars[i], seconds + cue))
  })
}
