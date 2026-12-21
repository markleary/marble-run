import RAPIER from '@dimforge/rapier3d-compat'
import { clamp, type CourseTrack } from './courseGeometry'
import { activeLane, cyberCue, jetPressure, pulseLanes, sideJets, skyCabPose, skyCabs } from './courses/cyber'
import type { MarbleState, RegisterObstacle } from './simulation'

export function attachCyberDrive(world: RAPIER.World, track: CourseTrack, seed: number, register: RegisterObstacle) {
  const cue = cyberCue(seed)
  const banks = track.sections.filter(s =>
    ['Neon Narrows', 'Reactor Loop', 'Circuit Switchbacks', 'Satellite Bend'].includes(s.name))
  const traffic = skyCabs.map(cab => {
    const { x, y, z, yaw } = skyCabPose(track, cab, cue)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }))
    const bevel = .19
    world.createCollider(RAPIER.ColliderDesc.roundCuboid(cab.width / 2 - bevel, cab.height / 2 - bevel,
      cab.length / 2 - bevel, bevel).setTranslation(0, cab.height / 2, 0).setFriction(.06).setRestitution(.15), body)
    register(body, 'skyCab')
    return { body, cab }
  })
  function advance(seconds: number) {
    for (const { body, cab } of traffic) body.setNextKinematicTranslation(skyCabPose(track, cab, seconds + cue))
  }
  function drive(m: MarbleState, body: RAPIER.RigidBody, seconds: number, dt: number) {
    m.pulseBoost = false
    const s = m.distance
    const lane = pulseLanes.find(pair => s >= pair.start && s < pair.end)
    const jet = sideJets.find(pair => s >= pair.start && s < pair.end)
    const recovery = skyCabs.some(cab => s >= cab.s - 9 && s < cab.s + 10)
    const bank = banks.some(b => s >= b.start && s < b.end)
    if (!lane && !jet && !recovery && !bank) return
    const p = track.sample(s), v = body.linvel()
    const lateral = (m.position.x - p.x) * p.rx + (m.position.z - p.z) * p.rz
    const speed = v.x * p.tx + v.z * p.tz
    let forward = 0
    if (m.position.y <= track.sample(s, lateral).y + track.radius + .08) {
      if (lane && lateral * activeLane(lane, seconds + cue) > 0) {
        forward = clamp(2 * (10.5 - speed), 0, 4.6)
        m.pulseBoost = forward > 0
      } else if (recovery || bank) {
        // Keep the induction rail turning through long banks and taxi traffic.
        // Marbles that carry more speed through a turn coast unassisted.
        forward = clamp(2 * (7.4 - speed), 0, 6)
      }
    }
    const across = jet ? 5.5 * jetPressure(jet, seconds + cue) : 0
    if (forward || across) body.applyImpulse({
      x: (p.tx * forward + p.rx * across) * dt, y: 0, z: (p.tz * forward + p.rz * across) * dt,
    }, true)
  }
  return { advance, drive }
}
