import * as THREE from 'three'
import { liftBarrier } from './courses/wireworks'
import { material, SceneryBatch } from './sceneryKit'

/** A steel stop on two hydraulic plungers, recessed into the loading sill. */
export function addLiftBarrier(tower: THREE.Group) {
  const { x, radius, halfSpan, up, down } = liftBarrier
  const steel = material('#d2e2e6', .22, .72), chrome = material('#eefbff', .16, .61)
  const sleeve = material('#18323a', .34, .42), amber = material('#ffb624', .36, .28)
  const moving = new THREE.Group(), gate = new SceneryBatch(), sockets = new SceneryBatch()
  const point = (y: number, z: number) => new THREE.Vector3(x, y, z)
  gate.rod(steel, point(0, -halfSpan), point(0, halfSpan), radius, 20)
  for (const side of [-1, 1]) {
    const end = side * halfSpan
    gate.rod(chrome, point(-.86, end), point(-.04, end), .079, 12)
    sockets.rod(sleeve, point(-.39, end), point(.009, end), .107, 16)
    gate.rod(sleeve, point(0, end - side * .33), point(0, end + side * .08), .136, 16)
    for (const inset of [.03, .22]) {
      gate.rod(amber, point(0, end - side * inset), point(0, end - side * (inset + .085)), .142, 16)
    }
    for (const inset of [.8, 2.4]) {
      const z = end - side * inset
      gate.rod(amber, point(0, z - .085), point(0, z + .085), radius + .006, 16)
    }
  }
  sockets.finish(tower)
  gate.finish(moving)
  tower.add(moving)
  return (raised: number) => { moving.position.y = down + raised * (up - down) }
}
