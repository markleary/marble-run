import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CourseTrack } from './courseGeometry'
import { courseBelts } from './courses/belts'
import { checkpointStations } from './courses/checkpoints'
import { express, mailPose, points, suitcases, train, turntable } from './courses/mail'
import { addMailYard, mailPaint, mailSign, siding, station } from './mailYard'
import { canvasTexture, lifted, material, SceneryBatch, woodTexture, type Material } from './sceneryKit'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const tau = Math.PI * 2
type Paint = ReturnType<typeof mailPaint>

/** Brushed steel panels with recessed rail chairs, rivets and nickel rails.
 * Printing the rail profiles keeps every joint flush over the banks. */
function railway(kind: 'main' | 'launch' | 'express' | 'siding' | 'switch' | 'triple', width: number, active = false) {
  const count = kind === 'launch' ? 6 : kind === 'triple' ? 3 : kind === 'switch' ? 2 : 1
  const finish = material('#f6faff', 0.43, 0.38)
  const map = canvasTexture(512, 768, (c) => {
    for (let i = 0; i < count; i++) {
      c.save()
      const w = 768 / count
      c.translate(0, w * i)
      const steel = c.createLinearGradient(0, 0, 0, w)
      steel.addColorStop(0, '#435269')
      steel.addColorStop(0.16, '#8fa2a9')
      steel.addColorStop(0.51, '#b5c1bf')
      steel.addColorStop(0.84, '#8799a1')
      steel.addColorStop(1, '#4e657a')
      c.fillStyle = steel
      c.fillRect(0, 0, 512, w)
      for (let j = 0; j < 5; j++) {
        c.fillStyle = '#1c2e4324'
        c.fillRect(j * 102.4 + 5, 0, 22, w)
        c.fillStyle = '#17253b48'
        c.fillRect(j * 102.4 + 5, 0, 2, w)
        c.fillStyle = '#eae1b65a'
        c.fillRect(j * 102.4 + 27, 0, 2, w)
      }
      for (const dir of [-1, 1]) {
        c.save()
        c.translate(0, dir < 0 ? w : 0)
        c.scale(1, dir)
        c.fillStyle = kind === 'express' ? '#047065' : kind === 'siding' ? '#b2333f' : '#253848'
        c.fillRect(0, 0, 512, 0.067 * w)
        c.fillStyle = '#f5be6d'
        c.fillRect(0, 0.055 * w, 512, 3)
        c.fillRect(0, 0, 512, 4)
        const y = w * (count === 1 && kind === 'main' ? 0.204 : 0.139)
        for (let j = 0; j < 5; j++) {
          const x = j * 102.4 + 16
          c.fillStyle = '#263443'
          c.fillRect(x - 12, y - 23, 24, 46)
          for (const side of [-1, 1]) {
            c.fillStyle = '#d59c66'
            c.beginPath()
            c.arc(x, y + side * 16, 4, 0, tau)
            c.fill()
          }
        }
        const r = Math.min(12, w * 0.04)
        c.fillStyle = '#18273a'
        c.fillRect(0, y - r, 512, 2 * r)
        c.fillStyle = '#dfe4df'
        c.fillRect(0, y - 0.64 * r, 512, 1.14 * r)
        c.fillStyle = '#99acb7'
        c.fillRect(0, y - 0.35 * r, 512, 0.64 * r)
        c.restore()
      }
      if (active) {
        c.fillStyle = kind === 'express' ? '#187369' : '#934838'
        c.fillRect(0, 0.215 * w, 512, 0.57 * w)
        c.fillStyle = '#fcecb9'
        if (kind === 'express') {
          for (const x of [39, 286]) {
            c.beginPath()
            c.moveTo(x, 0.29 * w)
            c.lineTo(x + 82, 0.29 * w)
            c.lineTo(x + 209, 0.5 * w)
            c.lineTo(x + 82, 0.71 * w)
            c.lineTo(x, 0.71 * w)
            c.lineTo(x + 127, 0.5 * w)
            c.closePath()
            c.fill()
          }
        } else {
          for (let x = 20; x < 512; x += 103) {
            c.fillRect(x, 0.24 * w, 22, 0.52 * w)
          }
        }
      }
      c.restore()
    }
    let state = 1237
    for (let i = 0; i < 2400; i++) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0
      c.fillStyle = i % 2 ? '#fffef520' : '#23395517'
      c.fillRect(state % 512, (state >>> 11) % 768, 12 + (state % 44), 0.9)
    }
  })
  map.wrapS = THREE.RepeatWrapping
  map.repeat.set(4 / 5.6, 1.6 / width)
  finish.map = map
  return finish
}

function addLamps(group: THREE.Group, b: SceneryBatch, track: CourseTrack, p: Paint) {
  const glass = material('#ffe8a0')
  glass.emissive.set('#ffbe52')
  glass.emissiveIntensity = 3.6
  const glow = canvasTexture(128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 1, 64, 64, 64)
    grad.addColorStop(0, '#ffe395ea')
    grad.addColorStop(0.35, '#ffb34b5f')
    grad.addColorStop(1, '#ff842200')
    c.fillStyle = grad
    c.fillRect(0, 0, 128, 128)
  })
  const pool = material('#100700')
  pool.transparent = true
  pool.depthWrite = false
  pool.blending = THREE.AdditiveBlending
  pool.map = pool.emissiveMap = glow
  pool.emissive.set('#ffcb80')
  pool.emissiveIntensity = 0.69
  // Each pool follows the track laterally and longitudinally under its lamp.
  const posts: { pos: THREE.Vector3; yaw: number }[] = []
  const gates = checkpointStations(track.id, track.sections)
  for (let s = 12, i = 0; s < track.length - 6; s += 13.1, i++) {
    if (
      gates.some((gate) => s > gate.entryS - 3 && s < gate.s + 10) ||
      Math.abs(s - train.s) < 6 ||
      Math.abs(s - track.finishS) < 5 ||
      suitcases.some((item) => Math.abs(s - item.s) < 2)
    )
      continue
    const side = i % 2 ? 1 : -1
    const q = track.sample(s, side * track.halfWidth)
    const at = (x: number, h: number) => v(q.x + side * x * q.rx, q.y + h, q.z + side * x * q.rz)
    b.rod(p.iron, at(0.64, -0.76), at(0.64, 3.82), 0.083)
    b.rod(p.bronze, at(0.64, -0.46), at(0.64, 0.33), 0.152)
    b.rod(p.pine, at(0.64, -0.22), at(0, -0.22), 0.14)
    b.rod(p.iron, at(0.64, 3.68), at(-0.68, 3.68), 0.068)
    b.rod(p.bronze, at(0.64, 2.91), at(-0.24, 3.68), 0.055)
    b.rod(p.gold, at(0.64, 3.77), at(0.64, 3.94), 0.117)
    posts.push({ pos: at(-0.54, 3.68), yaw: -Math.atan2(q.tz, q.tx) })
    b.surface(pool, 0, 4, (d, t) => lifted(track.sample(s - 4 + 2 * d, side * (track.halfWidth - 6 * t)), 0.058), 1.6, 14)
  }
  const fixture = new SceneryBatch(),
    hanging = new THREE.Group()
  fixture.rod(p.bronze, v(0, 0, 0), v(0, -0.76, 0), 0.032)
  fixture.add(p.pine, new THREE.CylinderGeometry(0.093, 0.41, 0.29, 12).translate(0, -0.87, 0))
  fixture.rod(p.gold, v(0, -0.99, 0), v(0, -1.045, 0), 0.405, 12)
  fixture.add(glass, new THREE.SphereGeometry(0.215, 12, 8).translate(0, -1.09, 0))
  fixture.finish(hanging)
  const pieces = hanging.children.map((part) => {
    const mesh = part as THREE.Mesh
    const instances = new THREE.InstancedMesh(mesh.geometry, mesh.material, posts.length)
    instances.frustumCulled = false
    group.add(instances)
    return instances
  })
  const bloom = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    posts.length
  )
  bloom.frustumCulled = false
  group.add(bloom)
  const transform = new THREE.Matrix4(),
    tilt = new THREE.Matrix4(),
    center = v(0, 0, 0)
  return {
    setRaceTime(seconds: number) {
      for (const [i, post] of posts.entries()) {
        transform
          .makeRotationY(post.yaw)
          .multiply(tilt.makeRotationZ(0.23 * Math.sin(2.5 * seconds + i)))
          .setPosition(post.pos)
        for (const mesh of pieces) mesh.setMatrixAt(i, transform)
      }
      for (const mesh of pieces) mesh.instanceMatrix.needsUpdate = true
    },
    frameCamera(camera: THREE.Camera) {
      for (let i = 0; i < posts.length; i++) {
        pieces[0].getMatrixAt(i, transform)
        center.set(0, -1.09, 0).applyMatrix4(transform)
        bloom.setMatrixAt(i, transform.makeRotationFromQuaternion(camera.quaternion).setPosition(center))
      }
      bloom.instanceMatrix.needsUpdate = true
    },
  }
}

function suitcase(p: Paint, paint: Material, item: (typeof suitcases)[number]) {
  const b = new SceneryBatch(),
    body = new THREE.Group()
  const { length: x, width: z, height: h } = item
  b.add(paint, new RoundedBoxGeometry(x, h, z, 2, 0.103).translate(0, h / 2, 0))
  for (const side of [-1, 1]) {
    b.add(p.gold, new RoundedBoxGeometry(x + 0.02, h + 0.02, 0.096, 2, 0.034).translate(0, h / 2, side * z * 0.28))
    b.rod(p.midnight, v(0, h - 0.01, 0.15 * side), v(0, h + 0.1, 0.15 * side), 0.038)
  }
  b.rod(p.midnight, v(0, h + 0.1, -0.15), v(0, h + 0.1, 0.15), 0.046)
  b.box(p.ivory, v(0.1, h + 0.023, 0.16), [0.22, 0.03, 0.13], 0.35)
  b.finish(body)
  return body
}

export function createMailScenery(track: CourseTrack) {
  const group = new THREE.Group(),
    b = new SceneryBatch(0.43, { indexed: true }),
    p = mailPaint()
  group.name = 'Midnight Mail'
  const floor = addMailYard(group, b, track, p)
  const platforms = station(group, b, track, p, floor),
    lamps = addLamps(group, b, track, p)
  const w = track.halfWidth
  const at = (s: number, l = 0, y = 0) => lifted(track.sample(s, l), y)
  const strip = (m: Material, a: number, end: number, l: number, r: number, h = 0, bands = 18) =>
    b.surface(m, a, end, (s, u) => at(s, l + (r - l) * u, h), r - l, bands)
  const deck = railway('main', 2 * w)
  const gridEnd = track.sections[0].end
  strip(railway('launch', 2 * w), 0, gridEnd, -w, w, 0, 60)
  strip(deck, gridEnd, points.s, -w, w)
  strip(railway('switch', 2 * w), points.s, points.s + 19, -w, w, 0, 36)
  strip(deck, points.s + 19, turntable.s + 4, -w, w)
  strip(railway('triple', 2 * w), turntable.s + 4, turntable.s + 18, -w, w, 0, 36)
  strip(deck, turntable.s + 18, express.entry - 5, -w, w, 0, 36)
  // Cut both deck halves at every belt boundary. This keeps corresponding
  // samples along the raised dividing ridge identical, even through the bank.
  const belts = courseBelts(track).filter((belt) => belt.side)
  const seams = [express.entry - 5, ...belts.flatMap((belt) => [belt.start, belt.end]), express.merge].sort((a, b) => a - b)
  for (const belt of belts) {
    const route = belt.side === -1 ? 'express' : 'siding'
    const paint = railway(route, w)
    const tread = railway(route, w, true)
    const repeat = Math.round((belt.end - belt.start) / 5.6) / (belt.end - belt.start)
    tread.map!.repeat.x = 4 * repeat
    tread.map!.offset.x = -belt.start * repeat
    const left = belt.side === -1 ? -w : 0
    for (let i = 1; i < seams.length; i++) {
      const a = seams[i - 1],
        end = seams[i]
      strip(a >= belt.start && end <= belt.end ? tread : paint, a, end, left, left + w)
    }
  }
  strip(deck, express.merge, express.merge + 5, -w, w, 0, 36)
  strip(deck, express.merge + 5, track.length, -w, w)
  // Eighteen bands keep the underside below the steep foot of the spine.
  strip(p.iron, 0, track.length, -w, w, -0.38, 18)
  const glass = material('#96c5ed', 0.26)
  glass.transparent = true
  glass.depthWrite = false
  glass.opacity = 0.092
  glass.forceSinglePass = true
  for (const side of [-1, 1]) {
    const edge = (s: number, x: number, y: number) => {
      const q = track.sample(s, side * w)
      return v(q.x + q.rx * x * side, q.y + y, q.z + q.rz * x * side)
    }
    b.strip(p.bronze, 0, track.length, (s, k) => edge(s, 0.036, k ? -0.22 : -0.31), 0.09)
    const guardRuns =
      side < 0
        ? [[0, track.length]]
        : [
            [0, train.s - 0.8],
            [train.s + 0.8, track.length],
          ]
    // Lower the sill flush with the deck where the train passes through.
    if (side > 0) b.strip(p.claret, train.s - 0.8, train.s + 0.8, (s, k) => edge(s, 0.014, k ? 0 : -0.4), 0.4)
    for (const [a, end] of guardRuns) {
      b.strip(p.claret, a, end, (s, k) => edge(s, 0.014, k ? 0.15 : -0.4), 0.55)
      b.strip(p.gold, a, end, (s, k) => edge(s, k ? -0.045 : 0.13, 0.16), 0.175)
      b.strip(glass, a, end, (s, k) => edge(s, 0.008, k ? track.wallHeight(s) : 0.14), 1.2)
      b.strip(glass, a, end, (s, k) => edge(s, k ? -0.057 : 0.063, track.wallHeight(s)), 0.12)
    }
    for (let s = 0.52; s < track.length; s += 3.1) {
      if (side > 0 && Math.abs(s - train.s) < 1) continue
      b.rod(p.iron, edge(s, 0.105, -0.33), edge(s, 0.105, 0.36), 0.071, 6)
      b.rod(p.gold, edge(s, 0.105, 0.345), edge(s, 0.105, 0.415), 0.084, 6)
    }
  }
  // Two-sided enamel gantries with brass edging.
  for (const [s, label] of [
    [0.09, 'MIDNIGHT MAIL'],
    [track.finishS + 0.24, 'FINISH'],
  ] as const) {
    const q = track.sample(s),
      yaw = Math.atan2(q.tx, q.tz)
    const sign = mailSign(label)
    const y = Math.max(q.y, at(s, -w).y, at(s, w).y) + 2.46
    b.box(p.gold, v(q.x, y, q.z), [w * 2 + 0.77, 1.83, 0.24], yaw)
    for (const side of [-1, 1]) {
      const foot = at(s, side * (w + 0.24), -0.33)
      b.rod(p.pine, foot, v(foot.x, y + 1.02, foot.z), 0.148, 12)
      b.rod(p.gold, v(foot.x, y + 0.96, foot.z), v(foot.x, y + 1.19, foot.z), 0.221, 12)
      b.add(
        sign,
        new THREE.PlaneGeometry(w * 2 + 0.66, 1.72)
          .rotateY(yaw + (side < 0 ? Math.PI : 0))
          .translate(q.x + q.tx * side * 0.129, y, q.z + q.tz * side * 0.129)
      )
    }
  }
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 2; i++) {
      const s = track.finishS + i * 0.27
      strip((i + j) % 2 ? p.midnight : p.ivory, s, s + 0.27, -w + (j * w) / 8, -w + ((j + 1) * w) / 8, 0.025, 2)
    }
  const end = track.sample(track.length)
  const bumperYaw = Math.atan2(end.tx, end.tz)
  b.box(p.claret, lifted(end, 0.47), [2 * w + 0.15, 1.03, 0.28], bumperYaw)
  for (let i = -3; i <= 3; i++) {
    const buffer = at(track.length - 0.19, i * 1.2, 0.49)
    b.box(p.midnight, buffer, [0.72, 0.69, 0.14], bumperYaw)
    b.rod(p.steel, buffer, at(track.length - 0.36, i * 1.2, 0.49), 0.21, 12)
    b.rod(p.iron, at(track.length - 0.36, i * 1.2, 0.49), at(track.length - 0.42, i * 1.2, 0.49), 0.3, 12)
  }
  // Pale narrow stripes mark the route entry and merge timing beams.
  for (const s of [express.entry, express.merge]) strip(p.ivory, s, s + 0.087, -w, w, 0.047, 36)
  const blade = new THREE.Group(),
    switchBatch = new SceneryBatch()
  switchBatch.add(
    p.vermilion,
    new RoundedBoxGeometry(points.length, points.height + 0.14, points.width, 2, 0.09).translate(0, points.height / 2 - 0.07, 0)
  )
  switchBatch.box(p.gold, v(0, points.height, 0), [points.length - 0.14, 0.042, 0.12])
  switchBatch.rod(p.bronze, v(points.length / 2 - 0.115, 0.04, 0), v(points.length / 2 - 0.115, points.height + 0.091, 0), 0.13)
  switchBatch.finish(blade)
  const turn = new THREE.Group(),
    rotor = new SceneryBatch()
  const disk = (m: Material, r: number, y: number, h: number) => rotor.rod(m, v(0, y, 0), v(0, y + h, 0), r, 64)
  disk(p.iron, turntable.width / 2, -0.21, turntable.height + 0.2)
  disk(p.gold, turntable.width / 2 - 0.045, turntable.height - 0.01, 0.02)
  const oak = material('#bb9675', 0.54)
  oak.map = woodTexture()
  disk(oak, turntable.width / 2 - 0.23, turntable.height + 0.01, 0.015)
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32,
      r = turntable.width / 2 - 0.134
    rotor.box(
      i % 4 === 0 ? p.claret : p.midnight,
      v(r * Math.sin(a), turntable.height + 0.023, r * Math.cos(a)),
      [0.11, 0.03, 0.155],
      a
    )
  }
  for (let i = -5; i <= 5; i++) {
    rotor.box(p.bronze, v(i * 0.42, turntable.height + 0.04, 0), [0.18, 0.043, 1.96])
  }
  for (const side of [-1, 1]) {
    const r = turntable.railWidth / 2,
      x = turntable.railLength / 2 - r,
      z = (side * turntable.gauge) / 2
    rotor.rod(p.steel, v(-x, turntable.height + r, z), v(x, turntable.height + r, z), r, 12)
  }
  rotor.finish(turn)
  // The switching engine shares geometry and materials with the two
  // platform engines. Its scale follows the low crossing collider.
  const { engine: loco, coach: wagon } = platforms
  const crossing = new THREE.Group()
  loco.rotation.y = wagon.rotation.y = Math.PI / 2
  loco.scale.set(train.width / 6.87, train.height / 3.17, train.length / 2.5)
  wagon.scale.copy(loco.scale)
  wagon.position.z = train.wagonOffset
  crossing.add(loco, wagon)
  const grade = track.sample(train.s)
  const sidingStart = v(grade.x + grade.rx * (w + 4), grade.y + 0.047, grade.z + grade.rz * (w + 4))
  siding(b, p, sidingStart, Math.atan2(-grade.rz, grade.rx), 8, floor, 0.45)
  strip(p.iron, train.s - 1, train.s + 1, -w, w, 0.023, 18)
  for (const side of [-1, 1]) {
    const s = train.s + side * 0.45
    strip(p.steel, s - 0.051, s + 0.051, -w, w, 0.036)
  }
  const signals = [material('#27272b'), material('#27272b')]
  for (const side of [-1, 1]) {
    const foot = at(train.s - 1.35, side * (w + 0.18))
    const loc = (h: number, dx = 0) => v(foot.x + grade.rx * dx, foot.y + h, foot.z + grade.rz * dx)
    b.rod(p.iron, loc(-0.48), loc(2.1), 0.091)
    b.box(p.midnight, loc(1.45), [0.3, 0.54, 1.16])
    for (const [i, m] of signals.entries()) {
      const center = loc(1.45, i === 0 ? -0.28 : 0.28)
      b.rod(m, v(center.x - 0.19, center.y, center.z), v(center.x + 0.19, center.y, center.z), 0.19, 16)
      b.box(p.ivory, loc(0.33 + 0.42 * i), [0.17, 0.22, 0.17])
      b.add(
        p.ivory,
        new THREE.BoxGeometry(0.14, 0.23, 1.39).rotateX(i === 0 ? 0.58 : -0.58),
        new THREE.Matrix4().setPosition(loc(2.24))
      )
    }
  }
  group.add(crossing, blade, turn)
  const cases = suitcases.map((item, i) => {
    const body = suitcase(p, [p.vermilion, p.jade, p.bronze][i], item)
    // A slight pitch follows the belt under each trunk.
    body.rotation.order = 'YXZ'
    body.rotation.z = Math.atan2(track.sample(item.s + 0.4).y - track.sample(item.s - 0.4).y, 0.8)
    group.add(body)
    const belt = material('#fff8e8', 0.65)
    const map = canvasTexture(128, 128, (c) => {
      c.fillStyle = '#18222f'
      c.fillRect(0, 0, 128, 128)
      c.fillStyle = '#485160'
      c.fillRect(0, 0, 128, 114)
      c.fillStyle = '#8e9398'
      c.fillRect(0, 110, 128, 7)
      c.fillStyle = '#e1ac60'
      for (const x of [12, 102]) c.fillRect(x, 12, 13, 57)
    })
    map.wrapT = THREE.RepeatWrapping
    map.repeat.set(4 / 1.24, 1.6 / 0.33)
    map.offset.x = -(item.s - 0.62) / 1.24
    belt.map = map
    strip(belt, item.s - 0.62, item.s + 0.62, -w, w, 0.02)
    return { body, item, map }
  })
  b.finish(group)
  const setRaceTime = (seconds: number) => {
    const place = (body: THREE.Group, item: Parameters<typeof mailPose>[1]) => {
      const pose = mailPose(track, item, seconds)
      body.position.set(pose.x, pose.y, pose.z)
      body.rotation.y = pose.yaw
      return pose
    }
    place(blade, points)
    place(turn, turntable)
    const { warning } = place(crossing, train)
    crossing.position.y += 0.047
    for (const [i, lamp] of signals.entries()) {
      const lit = !warning || (Math.floor(seconds * 4) + i) % 2 === 0
      lamp.emissive.set(lit ? (warning ? '#ff2711' : '#28ff8e') : '#410e15')
      lamp.emissiveIntensity = lit ? 3 : 0.4
    }
    for (const { body, item, map } of cases) {
      const q = place(body, item)
      const anchor = track.sample(item.s)
      map.offset.y = -((q.x - anchor.x) * anchor.rx + (q.z - anchor.z) * anchor.rz) / 0.33
    }
    lamps.setRaceTime(seconds)
    platforms.setRaceTime(seconds)
  }
  setRaceTime(0)
  return Object.assign(group, {
    setRaceTime,
    frameCamera(camera: THREE.Camera) {
      lamps.frameCamera(camera)
      platforms.frameCamera(camera)
    },
  })
}
