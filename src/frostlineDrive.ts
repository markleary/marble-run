import RAPIER from '@dimforge/rapier3d-compat'
import type { CourseTrack } from './courseGeometry'
import type { RegisterObstacle } from './simulation'
import { frostlineCue, stonePose, stones } from './courses/frostline'

export function attachFrostlineDrive(world: RAPIER.World, track: CourseTrack, seed: number, register?: RegisterObstacle) {
  const cue = frostlineCue(seed)
  const bodies = stones.map(stone => {
    const p = stonePose(track, stone, cue)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y, p.z))
    // Bury the base in the sloping ice so the lip cannot scoop a marble off the deck.
    const buried = .14, bevel = .16
    const collider = RAPIER.ColliderDesc.roundCylinder((stone.height + buried) / 2 - bevel, stone.radius - bevel, bevel)
      .setTranslation(0, (stone.height - buried) / 2, 0).setFriction(.12).setRestitution(.24)
    world.createCollider(collider, body)
    register?.(body, 'stone')
    return body
  })
  return (seconds: number) => bodies.forEach((body, i) => body.setNextKinematicTranslation(stonePose(track, stones[i], seconds + cue)))
}
