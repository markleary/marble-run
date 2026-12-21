import * as THREE from 'three'
import { material, SceneryBatch, type Material } from './sceneryKit'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** A slider crank winds the lift's spring on the return stroke. The spring,
 * wheel, charge lamps and release arrows all use the interpolated race state. */
export function addSpringDrive(platform: THREE.Group, center: number,
  { oil, enamel, brass, steel, red }: Record<'oil' | 'enamel' | 'brass' | 'steel' | 'red', Material>) {
  // The open front of the housing faces the queue, beneath the load plate.
  const drive = new THREE.Group(), wheel = new THREE.Group(), link = new THREE.Group()
  drive.rotation.y = -Math.PI / 2
  drive.position.set(.66, -1.405, 0)
  drive.add(wheel, link)
  platform.add(drive)
  const fixed = new SceneryBatch(), rotor = new SceneryBatch(), crank = new SceneryBatch()
  const hub = 1.92, throwRadius = .535, arm = 2.16
  const anchor = -2.51
  fixed.box(enamel, v(0, .025, -.48), [5.75, 1.6, .44])
  fixed.box(oil, v(0, 0, -.25), [5.56, 1.49, .09])
  for (const side of [-1, 1]) {
    fixed.box(red, v(side * 2.82, .03, -.03), [.16, 1.57, 1.02])
    for (const y of [-.58, .59]) {
      fixed.rod(steel, v(side * 2.82, y, .46), v(side * 2.82, y, .52), .059, 6)
    }
  }

  // The brass rim turns half a revolution from one dead center to the other.
  wheel.position.set(hub, 0, .045)
  rotor.add(brass, new THREE.TorusGeometry(.662, .092, 10, 40))
  for (let j = 0; j < 6; j++) {
    const angle = j * Math.PI / 3
    rotor.rod(brass, v(0, 0, 0), v(.65 * Math.cos(angle), .65 * Math.sin(angle), 0), .076)
  }
  rotor.rod(red, v(0, 0, -.22), v(0, 0, .135), .235, 24)
  rotor.rod(steel, v(0, 0, .12), v(0, 0, .164), .135, 6)
  rotor.rod(red, v(throwRadius, 0, -.06), v(throwRadius, 0, .39), .139, 20)
  rotor.rod(brass, v(throwRadius, 0, .38), v(throwRadius, 0, .44), .084, 6)
  crank.box(steel, v(arm / 2, 0, 0), [arm, .148, .118])
  crank.box(oil, v(arm / 2, 0, .057), [arm - .44, .046, .02])
  crank.rod(brass, v(0, 0, -.13), v(0, 0, .137), .132, 16)
  crank.rod(red, v(0, 0, .13), v(0, 0, .17), .078, 6)

  // Change coil pitch without flattening the section of the copper wire.
  const coil = (end: number) => {
    const points = Array.from({ length: 97 }, (_, i) => {
      const t = i / 96, a = 12 * Math.PI * t
      return v(anchor + (end - anchor) * t, .317 * Math.cos(a), .19 + .317 * Math.sin(a))
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 144, .074, 8)
  }
  const relaxed = coil(hub + throwRadius - arm), wound = coil(hub - throwRadius - arm)
  for (const name of ['position', 'normal'] as const) relaxed.morphAttributes[name] = [wound.getAttribute(name)]
  const copper = material('#ff843b', .28, .42)
  copper.emissive.set('#933411')
  const spring = new THREE.Mesh(relaxed, copper)
  const shoe = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .154, 24).rotateZ(Math.PI / 2), brass)
  fixed.rod(brass, v(anchor - .14, 0, .19), v(anchor, 0, .19), .424, 24)
  const guide = new THREE.Mesh(new THREE.CylinderGeometry(.093, .093, 1, 16).rotateZ(Math.PI / 2).translate(.5, 0, 0), steel)
  guide.position.set(anchor, 0, .19)
  for (const part of [spring, shoe, guide]) part.castShadow = part.receiveShadow = true
  drive.add(spring, shoe, guide)

  // The front gauge is visible during travel. Matching strips on top of the
  // two runners remain readable when the queue deck hides the spring.
  const light = material('#04ff9c', .46)
  light.emissive.copy(light.color)
  const arrows = material('#fff1ca', .52, .16)
  const idle = arrows.color.clone()
  arrows.emissive.copy(light.color)
  const meter = new THREE.Group()
  drive.add(meter)
  const lamps = new SceneryBatch()
  meter.position.set(-2.57, -.565, .36)
  lamps.box(light, v(1.72, 0, 0), [3.44, .208, .066])
  fixed.box(oil, v(-.85, -.565, .06), [3.63, .32, .56])
  fixed.box(enamel, v(-.85, -.565, .348), [3.43, .20, .034])
  for (let i = 0; i <= 10; i++) fixed.box(oil, v(-2.57 + .344 * i, -.565, .395), [.048, .26, .045])
  const strips = new THREE.Group(), tops = new SceneryBatch(), covers = new SceneryBatch()
  strips.position.x = center - 1.2
  platform.add(strips)
  for (const side of [-1, 1]) {
    const z = side * 2.94
    covers.box(oil, v(center, .141, z), [2.5, .034, .29])
    tops.box(light, v(1.2, .164, z), [2.4, .016, .20])
    for (let i = 0; i <= 8; i++) covers.box(oil, v(center - 1.2 + .3 * i, .17, z), [.036, .021, .25])
  }
  lamps.finish(meter)
  tops.finish(strips)
  covers.finish(platform)
  fixed.finish(drive)
  rotor.finish(wheel)
  crank.finish(link)

  function wind(charge: number) {
    const angle = Math.PI * charge
    wheel.rotation.z = angle
    const dy = throwRadius * Math.sin(angle)
    const dx = Math.sqrt(arm * arm - dy * dy)
    const x = hub + throwRadius * Math.cos(angle) - dx
    link.position.set(x, 0, .29)
    link.rotation.z = Math.atan2(dy, dx)
    shoe.position.set(x, 0, .19)
    guide.scale.x = x - anchor
    spring.morphTargetInfluences![0] = (hub + throwRadius - arm - x) / (2 * throwRadius)
    copper.emissiveIntensity = .32 + charge * .9
    arrows.color.lerpColors(idle, light.color, charge)
    arrows.emissiveIntensity = charge
    meter.visible = strips.visible = charge > 0
    meter.scale.x = strips.scale.x = charge
  }
  return { wind, arrows }
}
