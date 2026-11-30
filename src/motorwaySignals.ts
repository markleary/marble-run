import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CourseTrack } from './courseGeometry'
import { motorwayCars, motorwayCarLateral } from './courses/motorway'
import type { motorwayColors } from './motorwayTown'
import { SceneryBatch, canvasTexture, lifted, material } from './sceneryKit'

const lampSpacing = .37
const active = ['#ff4233', '#ffcf36', '#46f392'].map(color => new THREE.Color(color))
const unlit = ['#713c39', '#665235', '#31594e'].map(color => new THREE.Color(color))

/** One instanced lens mesh serves both signal heads at every crossing. */
export function addMotorwaySignals(group: THREE.Group, batch: SceneryBatch, track: CourseTrack, c: ReturnType<typeof motorwayColors>) {
  const enamel = material('#dea52a', .38, .16), graphite = material('#293634', .48)
  const glass = canvasTexture(128, 128, ctx => {
    const shine = ctx.createRadialGradient(46, 38, 2, 64, 64, 69)
    shine.addColorStop(0, '#ffffff'); shine.addColorStop(.68, '#ececec'); shine.addColorStop(1, '#949494')
    ctx.fillStyle = shine; ctx.fillRect(0, 0, 128, 128)
    ctx.lineWidth = 2
    for (let r = 14; r < 64; r += 10) {
      ctx.strokeStyle = 'rgba(46,46,46,.22)'
      ctx.beginPath(); ctx.arc(64, 64, r, 0, 2 * Math.PI); ctx.stroke()
    }
    ctx.fillStyle = 'rgba(255,255,255,.68)'
    ctx.beginPath(); ctx.ellipse(44, 34, 17, 6, -.45, 0, 2 * Math.PI); ctx.fill()
  })
  const lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(.136, 24),
    new THREE.MeshBasicMaterial({ map: glass, toneMapped: false }), motorwayCars.length * 6)
  lenses.name = 'Cross-traffic signal lenses'
  for (const [i, car] of motorwayCars.entries()) {
    const p = track.sample(car.s)
    for (const [head, side] of [-1, 1].entries()) {
      const base = lifted(track.sample(car.s, side * (track.halfWidth + .4)), -.22)
      const yaw = Math.atan2(-p.tx - .31 * side * p.rx, -p.tz - .31 * side * p.rz)
      const mount = new THREE.Matrix4().makeRotationY(yaw).setPosition(base)
      const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(mount)
      batch.box(c.blue, at(0, .16, 0), [.50, .32, .54], yaw)
      batch.rod(enamel, at(0, .26, 0), at(0, .57, 0), .148, 12)
      batch.rod(c.aluminum, at(0, .46, 0), at(0, 2.08, 0), .089, 12)
      batch.add(enamel, new RoundedBoxGeometry(.64, 1.43, .28, 2, .095), mount.clone().setPosition(at(0, 2.06, 0)))
      batch.add(graphite, new RoundedBoxGeometry(.53, 1.30, .13, 2, .065), mount.clone().setPosition(at(0, 2.06, .14)))
      for (let lamp = 0; lamp < 3; lamp++) {
        const y = 2.06 + (1 - lamp) * lampSpacing
        // The open lower arc of the visor keeps the light readable from the low race cameras.
        const visor = new THREE.CylinderGeometry(.163, .174, .155, 20, 1, true, -1.92, 3.84)
        visor.rotateX(-Math.PI / 2)
        batch.add(graphite, visor, mount.clone().setPosition(at(0, y, .28)))
        const slot = i * 6 + head * 3 + lamp
        lenses.setMatrixAt(slot, mount.clone().setPosition(at(0, y, .212)))
        lenses.setColorAt(slot, unlit[lamp])
      }
    }
  }
  group.add(lenses)
  const shown = motorwayCars.map(() => -1)
  return (i: number, lateral: number, seconds: number) => {
    const car = motorwayCars[i]
    const clearance = car.length / 2 + track.radius
    // Red while the car blocks the center line. Amber warns of its next approach.
    const aspect = Math.abs(lateral) <= clearance ? 0
      : Math.abs(motorwayCarLateral(car, seconds + .65)) <= clearance ? 1 : 2
    if (aspect === shown[i]) return
    shown[i] = aspect
    for (let head = 0; head < 2; head++) for (let lamp = 0; lamp < 3; lamp++) {
      lenses.setColorAt(i * 6 + head * 3 + lamp, (lamp === aspect ? active : unlit)[lamp])
    }
    lenses.instanceColor!.needsUpdate = true
  }
}
