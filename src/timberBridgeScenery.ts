import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import { bridgePose, bridgeSpans } from './courses/timber'
import layout from './courses/timber-layout.json'
import { material, SceneryBatch, type Material } from './sceneryKit'

interface Finishes {
  maple: Material[]
  brass: Material
  green: Material
  walnut: Material
  ivory: Material
  glazing: Material
}
const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

// Build all three moving assemblies along local X. Their top faces meet at
// the moving hinge lines and the two outer hinges stay on the fixed deck.
function plank(length: number, w: number, guard: number, rocker: boolean, { maple, brass, green, walnut, ivory, glazing }: Finishes) {
  const group = new THREE.Group()
  const b = new SceneryBatch()
  const half = length / 2
  b.box(walnut, p(0, -.2, 0), [length - .03, .36, 2 * w])
  for (let i = 0; i < 12; i++) {
    const a = -w + i * w / 6
    b.strip(maple[i % 4], -half, half, (x, edge) => p(x, 0, a + edge * w / 6), w / 6)
    if (i) b.strip(walnut, -half, half, (x, edge) => p(x, .007, a + (edge - .5) * .014), .014)
  }
  for (const side of [-1, 1]) {
    const z = w * side
    b.box(rocker ? green : walnut, p(0, -.21, z), [length - .08, rocker ? .60 : .52, .11])
    b.box(brass, p(0, -.34, z + .06 * side), [length - .12, .048, .024])
    b.box(brass, p(0, .06, z + .06 * side), [length - .12, .034, .024])
    b.strip(glazing, -half, half, (x, k) => p(x, k ? guard : .04, z), guard)
    b.rod(green, p(-half, guard, z), p(half, guard, z), .022)
    const posts = rocker ? 4 : 2
    for (let i = 0; i <= posts; i++) {
      const x = (.5 - i / posts) * (length - .48)
      b.rod(brass, p(x, .04, z), p(x, .255, z), .042)
      b.rod(green, p(x, .06, z), p(x, .19, z), .08)
      b.rod(brass, p(x, -.13, z), p(x, -.13, z + side * .084), .057, 12)
    }
    if (rocker) {
      // Twin box girders, brass hinge caps and opposing walnut arrow inlays.
      b.box(green, p(0, -.52, side * (w - .29)), [length - .24, .28, .36])
      for (const sign of [-1, 1]) {
        const x = sign * half
        b.rod(brass, p(x, -.13, z - .16 * side), p(x, -.13, z + .17 * side), .16, 20)
        b.rod(green, p(x, -.13, z + .16 * side), p(x, -.13, z + .2 * side), .086, 8)
        for (let i = 0; i < 3; i++) {
          const u = sign * (2.56 + .48 * i)
          for (const edge of [-1, 1]) {
            b.strip(i === 0 ? green : walnut, 0, 1, (t, k) =>
              p(u + sign * (.32 * t + .19 * k), .013, z - .64 * side + .37 * t * edge), .19)
          }
        }
      }
    }
    // Two leaf plates on either side of each piano hinge.
    const x = side * (half - .11)
    b.box(brass, p(x, -.026, 0), [.14, .075, 2 * w - .16])
    for (let i = 0; i < 12; i++) {
      const lateral = -w + (i + .5) * w / 6
      b.rod(green, p(x, .008, lateral), p(x, .017, lateral), .026, 8)
    }
  }
  if (rocker) {
    b.box(green, p(0, -.023, 0), [.32, .068, 2 * w - .16])
    b.box(ivory, p(0, .014, 0), [.054, .01, 2 * w - .19])
  }
  b.finish(group)
  return group
}

export function addSeesawBridge(track: CourseTrack, group: THREE.Group, finishes: Finishes) {
  const w = track.halfWidth
  const { walnut, brass, green, ivory } = finishes
  const moving = bridgeSpans.map((span, i) => {
    const length = span.end - span.start
    const mesh = plank(length, w, track.wallHeight(span.start), i === 1, finishes)
    mesh.matrixAutoUpdate = false
    group.add(mesh)
    return { span, mesh }
  })
  const center = bridgePose(track, bridgeSpans[1], 0)
  const mount = new THREE.Group()
  group.add(mount)
  mount.position.copy(center)
  mount.rotation.y = center.yaw
  const frame = new SceneryBatch(), needles = new SceneryBatch()
  const needle = new THREE.Group()
  const vermilion = material('#ce4828', .36, .11)
  const base = -center.y + .14
  for (const side of [-1, 1]) {
    const z = side * (w + .34)
    // A pair of splayed trestles with bolted feet and cross-braces.
    frame.box(walnut, p(0, base, z), [6, .29, .65])
    for (const end of [-1, 1]) {
      const x = end * 2.4
      frame.rod(green, p(x, base, z), p(0, 0, z), .235, 8)
      frame.box(brass, p(x, base + .2, z), [.92, .16, .72])
      frame.rod(walnut, p(x, base, z), p(x, base, 0), .13)
    }
    frame.rod(brass, p(-1.36, base * .55, z), p(1.36, base * .55, z), .11)
    const hub = (level: number) => p(0, 0, z + side * level)
    // Fan-shaped enamel scale below the axle. The geared pointer magnifies
    // the pitch change so the tipping direction reads in profile.
    const radial = (angle: number, r: number, level: number) =>
      p(r * Math.sin(angle), -r * Math.cos(angle), z + side * level)
    frame.surface(green, -8, 8, (u, t) => radial(u * .113, .24 + 1.37 * t, .25), 1.37)
    frame.surface(brass, -8, 8, (u, t) => radial(u * .113, 1.52 + .08 * t, .27), .08)
    for (let i = -8; i <= 8; i++) {
      const a = .1 * i
      frame.rod(i % 4 ? ivory : brass, radial(a, i % 4 ? 1.29 : 1.09, .28), radial(a, 1.45, .28), i % 4 ? .021 : .043)
    }
    frame.rod(brass, hub(-.39), hub(.38), .32, 32)
    frame.rod(green, hub(.37), hub(.42), .21, 24)
    frame.rod(brass, hub(.41), hub(.48), .135, 6)
    needles.rod(vermilion, hub(.32), radial(0, 1.32, .32), .066)
    needles.rod(brass, radial(0, 1.26, .31), radial(0, 1.26, .40), .093, 12)
  }
  frame.finish(mount)
  needles.finish(needle)
  mount.add(needle)
  let lastTip: number | undefined
  function update(tip: number) {
    if (tip === lastTip) return
    lastTip = tip
    for (const { span, mesh } of moving) {
      const pose = bridgePose(track, span, tip)
      // Keep the glass edges vertical so adjacent panes meet all the way
      // up to the rail, including at maximum pitch.
      mesh.matrix.makeRotationY(pose.yaw).multiply(new THREE.Matrix4()
        .makeShear(Math.tan(pose.pitch), 0, 0, 0, 0, 0)).setPosition(pose.x, pose.y, pose.z)
      mesh.matrixWorldNeedsUpdate = true
    }
    needle.rotation.z = .8 * tip / layout.bridge.maxTip
  }
  update(0)
  return update
}
