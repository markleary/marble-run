import RAPIER from '@dimforge/rapier3d-compat'
import type { CourseTrack } from './courseGeometry'
import { express, mailCue, mailPose, points, suitcases, train, turntable } from './courses/mail'
import { crossingTime } from './raceTiming'
import type { MarbleState, RegisterObstacle } from './simulation'

export interface MailRoute {
  id: number
  route: 'express' | 'siding'
  enteredAt: number
  mergedAt?: number
}

/** The two beams are on straight track. Interpolate crossings within a physics tick
 * so that passes through the merge in the same tick retain their true order. */
export function mailSensors(track: CourseTrack) {
  const routes: (MailRoute | undefined)[] = []
  const entry = track.sample(express.entry), merge = track.sample(express.merge)
  return {
    routes,
    observe(marble: MarbleState, elapsed: number, dt: number) {
      const route = routes[marble.id]
      if (!route && marble.previousDistance <= express.entry && marble.distance >= express.entry) {
        const time = crossingTime(marble, entry, 0, elapsed, dt)
        if (time === null) return
        const p = marble.position, last = marble.previousPosition
        const back = (elapsed - time) / dt
        const x = p.x + (last.x - p.x) * back, z = p.z + (last.z - p.z) * back
        const lateral = (x - entry.x) * entry.rx + (z - entry.z) * entry.rz
        routes[marble.id] = { id: marble.id, enteredAt: time, route: lateral < 0 ? 'express' : 'siding' }
      } else if (route && route.mergedAt === undefined && marble.previousDistance <= express.merge && marble.distance >= express.merge) {
        const time = crossingTime(marble, merge, 0, elapsed, dt)
        if (time !== null) route.mergedAt = time
      }
    },
  }
}

const rotation = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })

export function attachMailDrive(world: RAPIER.World, track: CourseTrack, seed: number, register: RegisterObstacle) {
  const cue = mailCue(seed)
  const machinery = [points, train, turntable, ...suitcases].map(item => {
    const p = mailPose(track, item, cue)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(p.x, p.y, p.z).setRotation(rotation(p.yaw)))
    if (item === turntable) {
      const h = turntable.height / 2
      world.createCollider(RAPIER.ColliderDesc.roundCylinder(h - .06, item.width / 2 - .06, .06)
        .setTranslation(0, h, 0).setFriction(.8), body)
      const r = turntable.railWidth / 2
      for (const side of [-1, 1]) {
        world.createCollider(RAPIER.ColliderDesc.capsule(turntable.railLength / 2 - r, r)
          .setTranslation(0, item.height + r, side * turntable.gauge / 2)
          .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setFriction(.48), body)
      }
      register(body, 'turntable')
    } else {
      const bevel = item === points ? .1 : .19
      const buried = .24
      const wagon = item === train ? train.wagonOffset : 0
      world.createCollider(RAPIER.ColliderDesc.roundCuboid(item.length / 2 - bevel,
        (item.height + buried) / 2 - bevel, (item.width + wagon) / 2 - bevel, bevel)
        .setTranslation(0, (item.height - buried) / 2, wagon / 2).setFriction(.11).setRestitution(.15), body)
      register(body, item === points ? 'points' : item === train ? 'train' : 'suitcase')
    }
    return { item, body }
  })
  return (seconds: number) => {
    for (const { item, body } of machinery) {
      const pose = mailPose(track, item, seconds + cue)
      body.setNextKinematicTranslation(pose)
      body.setNextKinematicRotation(rotation(pose.yaw))
    }
  }
}
