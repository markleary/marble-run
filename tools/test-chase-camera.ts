import assert from 'node:assert/strict'
import * as THREE from 'three'
import { ChaseCamera, PACK_LENGTH } from '../src/cameraFraming'
import { FIXED_DT, initPhysics, RaceSimulation } from '../src/simulation'
import { buildTrack } from '../src/track'

// Keep the same two chasers in Crossfader Alley. Only the leader's progress changes.
await initPhysics()
const track = buildTrack('afterglow')
const heat = new RaceSimulation(track, 3, 23)
const balls = heat.marbles.map(() => new THREE.Mesh())
const main = new THREE.PerspectiveCamera(35, 16 / 9)
const chase = new ChaseCamera()
const camera = chase.camera

function frame(gap: number, ticks = 1) {
  const distances = [25, 27, 27 + gap]
  distances.forEach((s, i) => {
    const p = track.sample(s, i - 1)
    balls[i].position.set(p.x, p.y + track.radius, p.z)
  })
  main.position.copy(balls[2].position).add(new THREE.Vector3(0, 10, 1))
  main.lookAt(balls[2].position)
  main.updateMatrixWorld()
  for (let tick = 0; tick < ticks; tick++) {
    const subjects = chase.update(track, main, heat.marbles, balls, distances, FIXED_DT)
    if (tick === ticks - 1) assert.deepEqual(subjects, [0, 1])
  }
  camera.updateMatrixWorld()
  const view = balls[0].position.clone().applyMatrix4(camera.matrixWorldInverse)
  return track.radius * camera.projectionMatrix.elements[5] / -view.z // diameter as a fraction of inset height
}

try {
  const close = frame(PACK_LENGTH, 60)
  const opening = frame(27)
  const wide = frame(27, 120)
  assert(close > opening && opening > wide && wide < close * .8, 'Zoom out progressively for a large gap')
  for (const ball of balls) {
    const { x, y, z } = ball.position.clone().project(camera)
    assert(Math.abs(x) < .95 && Math.abs(y) < .95 && Math.abs(z) < 1, 'Show the leader and both chasers on the straight')
  }
  assert(wide > .08, 'Keep the trailing marble readable on a phone')
  assert(Math.abs(frame(100, 120) - wide) < .001, 'Cap the pullback at extreme separations')
  const closing = frame(PACK_LENGTH)
  assert(closing > wide && closing < close, 'Ease back in as the gap closes')
  assert(Math.abs(frame(PACK_LENGTH, 120) - close) < .001)
  console.log('Chase camera zoom, framing and recovery passed.')
} finally {
  heat.dispose()
}
