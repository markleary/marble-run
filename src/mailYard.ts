import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import { canvasTexture, lifted, material, SceneryBatch, type Material } from './sceneryKit'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const tau = 2 * Math.PI

function light(color: string, intensity: number) {
  const m = material(color)
  m.emissive.set(color)
  m.emissiveIntensity = intensity
  return m
}

export function mailPaint() {
  return {
    midnight: material('#152335', 0.36, 0.35),
    iron: material('#364354', 0.47, 0.36),
    steel: material('#c7d3e0', 0.27, 0.67),
    bronze: material('#b77437', 0.41, 0.5),
    gold: material('#fbc66d', 0.25, 0.53),
    ivory: material('#fff1ce', 0.38),
    claret: material('#a7283b', 0.3, 0.26),
    vermilion: material('#ef4234', 0.36, 0.21),
    jade: material('#1b7669', 0.32, 0.17),
    pine: material('#0f504c', 0.4, 0.2),
    glass: light('#ffae51', 1.55),
    lamp: light('#ffdc8e', 3.2),
    timber: material('#855643', 0.81),
    stone: material('#605666', 0.86),
  }
}
type Paint = ReturnType<typeof mailPaint>

/** +X is the smokebox end. Wheel flanges touch y=0, centered on rails at ±.84. */
function mailEngine(p: Paint) {
  const b = new SceneryBatch(0.4, { indexed: true })
  const box = (m: Material, x: number, y: number, z: number, dx: number, dy: number, dz: number) =>
    b.box(m, v(x, y, z), [dx, dy, dz])
  const boiler = (m: Material, x0: number, x1: number, r: number) => b.rod(m, v(x0, 1.68, 0), v(x1, 1.68, 0), r, 24)
  box(p.midnight, 0, 0.79, 0, 6.46, 0.43, 1.66)
  box(p.vermilion, 0, 1, 0, 6.48, 0.17, 2.07)
  box(p.gold, 0, 1.105, 0, 6.53, 0.05, 2.12)
  boiler(p.jade, -1.55, 1.96, 0.81)
  boiler(p.midnight, 1.96, 2.95, 0.83)
  for (const x of [-1.12, -0.19, 0.79, 1.9, 2.87]) boiler(p.gold, x, x + 0.086, 0.86)
  boiler(p.steel, 2.94, 3.03, 0.73)
  boiler(p.iron, 3.03, 3.09, 0.66)
  boiler(p.bronze, 3.09, 3.17, 0.17)
  for (let i = 0; i < 10; i++) {
    const y = 1.68 + 0.53 * Math.sin((i * tau) / 10),
      z = 0.53 * Math.cos((i * tau) / 10)
    b.rod(p.gold, v(3.07, y, z), v(3.13, y, z), 0.044, 6)
  }
  b.rod(p.midnight, v(2.86, 2.4, 0), v(3.13, 2.4, 0), 0.22, 16)
  b.rod(p.lamp, v(3.13, 2.4, 0), v(3.18, 2.4, 0), 0.16, 16)
  // Flared chimney and two brass steam domes.
  b.rod(p.midnight, v(2.2, 2.19, 0), v(2.2, 2.89, 0), 0.24, 16)
  b.add(p.midnight, new THREE.CylinderGeometry(0.4, 0.24, 0.32, 16).translate(2.2, 3.03, 0))
  b.rod(p.gold, v(2.2, 3.14, 0), v(2.2, 3.22, 0), 0.43, 16)
  b.rod(p.iron, v(2.2, 3.22, 0), v(2.2, 3.24, 0), 0.33, 16)
  for (const x of [-0.68, 1.36]) {
    b.rod(p.bronze, v(x, 2.26, 0), v(x, 2.65, 0), 0.31, 16)
    b.add(p.gold, new THREE.SphereGeometry(0.31, 16, 8).translate(x, 2.65, 0))
  }
  // Glazed cab with a curved rain canopy.
  box(p.pine, -2.34, 1.9, 0, 1.72, 1.76, 2.14)
  box(p.glass, -2.34, 2.27, 0, 1.77, 0.69, 2.17)
  for (const x of [-3.18, -2.34, -1.5]) box(p.jade, x, 2.28, 0, 0.14, 0.91, 2.22)
  box(p.gold, -2.34, 1.87, 0, 1.81, 0.065, 2.24)
  const canopy = new THREE.CylinderGeometry(2.53, 2.53, 2.13, 16, 1, true, Math.PI / 2 - 0.53, 1.06)
  b.add(p.midnight, canopy.rotateZ(Math.PI / 2).translate(-2.34, 0.51, 0))
  for (const side of [-1, 1]) {
    b.rod(p.gold, v(-3.4, 2.69, 1.25 * side), v(-1.27, 2.69, 1.25 * side), 0.05)
    b.rod(p.gold, v(-1.48, 1.78, 0.91 * side), v(2.75, 1.78, 0.91 * side), 0.05)
    for (const x of [-1.1, 0.78, 2.72]) b.rod(p.bronze, v(x, 1.78, 0.74 * side), v(x, 1.78, 0.94 * side), 0.048)
    for (const x of [-2.33, -0.95, 0.43, 1.81, 2.95]) {
      const r = x > 2 ? 0.38 : 0.64
      const hub = (m: Material, z0: number, z1: number, radius: number) =>
        b.rod(m, v(x, r, z0 * side), v(x, r, z1 * side), radius, 20)
      hub(p.steel, 0.74, 0.95, r)
      hub(p.vermilion, 0.94, 0.97, r * 0.89)
      hub(p.midnight, 0.97, 0.985, r * 0.76)
      for (let i = 0; i < 5; i++) {
        const dx = 0.79 * r * Math.cos((i * Math.PI) / 5),
          dy = 0.79 * r * Math.sin((i * Math.PI) / 5)
        b.rod(p.vermilion, v(x - dx, r - dy, side), v(x + dx, r + dy, side), 0.048, 5)
      }
      hub(p.gold, 0.98, 1.095, 0.14)
    }
    box(p.steel, -0.28, 0.41, 1.105 * side, 4.43, 0.126, 0.084)
    for (const x of [-2.33, -0.95, 0.43, 1.81]) b.rod(p.bronze, v(x, 0.41, side), v(x, 0.41, 1.185 * side), 0.106, 10)
    b.rod(p.midnight, v(3.09, 0.78, 0.64 * side), v(3.44, 0.78, 0.64 * side), 0.18, 10)
  }
  const engine = new THREE.Group()
  engine.name = 'Night express'
  b.finish(engine)
  return engine
}

/** A winged envelope on enamel, repeated on the mail coaches and station gantries. */
export function mailSign(title: string, color = '#87223a') {
  const sign = material('#ffffff', 0.48, 0.12)
  sign.map = sign.emissiveMap = canvasTexture(1024, 192, (c) => {
    c.fillStyle = color
    c.fillRect(0, 0, 1024, 192)
    c.strokeStyle = '#f2bf73'
    for (const d of [6, 15]) {
      c.lineWidth = d === 6 ? 4 : 1.8
      c.beginPath()
      c.roundRect(d, d, 1024 - 2 * d, 192 - 2 * d, 12)
      c.stroke()
    }
    for (const side of [-1, 1]) {
      c.save()
      c.translate(512 + side * 394, 96)
      c.scale(side, 1)
      c.fillStyle = '#ffda85'
      for (let i = 0; i < 3; i++) c.fillRect(21, -26 + 16 * i, 54 - 13 * i, 9)
      c.fillStyle = '#fff0c6'
      c.fillRect(-63, -27, 77, 54)
      c.strokeStyle = color
      c.lineWidth = 5
      c.beginPath()
      c.moveTo(-64, -22)
      c.lineTo(-24, 6)
      c.lineTo(15, -22)
      c.stroke()
      c.restore()
    }
    c.fillStyle = '#fff0cb'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 97px Georgia, serif'
    c.fillText(title, 512, 99, 586)
  })
  sign.emissive.set('#ffffff')
  sign.emissiveIntensity = 0.38
  return sign
}

function mailCoach(p: Paint) {
  const b = new SceneryBatch(),
    board = mailSign('NIGHT POST', '#123e43')
  b.box(p.midnight, v(0, 0.82, 0), [6.65, 0.42, 2.21])
  b.box(p.claret, v(0, 1.95, 0), [6.46, 1.89, 2.12])
  b.box(p.iron, v(0, 2.96, 0), [6.63, 0.23, 2.36])
  for (const side of [-1, 1]) {
    for (const x of [-2.67, -1.54, 1.54, 2.67]) {
      b.rod(p.iron, v(x, 0.51, side * 0.71), v(x, 0.51, side * 1.01), 0.51, 14)
      b.rod(p.bronze, v(x, 0.51, side), v(x, 0.51, side * 1.07), 0.23, 10)
      b.box(p.glass, v(x, 2.27, side * 1.07), [0.78, 0.67, 0.062])
      b.box(p.gold, v(x, 2.27, side * 1.11), [0.04, 0.68, 0.05])
    }
    b.box(p.pine, v(0, 1.91, side * 1.084), [1.96, 1.75, 0.06])
    b.add(board, new THREE.PlaneGeometry(4.43, 0.83).rotateY(side < 0 ? Math.PI : 0).translate(0, 1.61, side * 1.127))
    for (const y of [1.08, 2.8]) b.box(p.gold, v(0, y, side * 1.106), [6.49, 0.082, 0.085])
  }
  const coach = new THREE.Group()
  b.finish(coach)
  return coach
}

/** Mipmapped, slightly uneven brickwork. Every repeat contains a six-light sash. */
function warehouse() {
  const brick = material('#ffffff', 0.83)
  const map = canvasTexture(512, 256, (c) => {
    c.fillStyle = '#453238'
    c.fillRect(0, 0, 512, 256)
    for (let row = 0; row < 16; row++)
      for (let i = -1; i < 16; i++) {
        c.fillStyle = ['#874939', '#8d4c40', '#7b4235', '#814039'][(row * 13 + i * 3 + 3) % 4]
        c.fillRect(i * 32 + (row % 2) * 16, row * 16, 30, 14)
      }
    for (let i = 0; i < 2; i++) {
      const x = i * 256
      c.fillStyle = '#351f2a'
      c.fillRect(x + 36, 37, 184, 181)
      const glow = c.createLinearGradient(0, 55, 0, 202)
      glow.addColorStop(0, '#ffb040')
      glow.addColorStop(0.24, '#ffdb87')
      glow.addColorStop(1, '#bd5721')
      c.fillStyle = glow
      for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) c.fillRect(x + 48 + j * 55, 50 + k * 81, 48, 75)
      c.fillStyle = '#cd8f69'
      c.fillRect(x + 27, 216, 202, 12)
      c.fillStyle = '#9d695a'
      c.fillRect(x + 33, 24, 190, 11)
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  brick.map = brick.emissiveMap = map
  brick.emissive.set('#ffc194')
  brick.emissiveIntensity = 1
  return brick
}

function railwayGround() {
  const floor = material('#ffffff', 0.76, 0.11)
  const map = canvasTexture(768, 768, (c) => {
    c.fillStyle = '#434354'
    c.fillRect(0, 0, 768, 768)
    let state = 12345
    for (let i = 0; i < 17000; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      c.fillStyle = state % 2 ? '#535467' : '#292c3e'
      c.fillRect((state >>> 14) % 768, (state >>> 3) % 768, 1 + (state % 7), 1 + (state % 4))
    }
    for (const z of [76, 308, 502, 692]) {
      c.fillStyle = '#352d36'
      for (let x = 0; x < 768; x += 24) c.fillRect(x, z - 48, 12, 96)
      for (const side of [-1, 1]) {
        c.fillStyle = '#141e2e'
        c.fillRect(0, z + side * 31, 768, 10)
        c.fillStyle = '#889099'
        c.fillRect(0, z + side * 31, 768, 3)
      }
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(18, 18)
  floor.map = map
  return floor
}

export function addMailYard(group: THREE.Group, b: SceneryBatch, track: CourseTrack, p: Paint) {
  const floor = track.sample(track.length).y - 3.4
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(432, 432), railwayGround())
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, floor, -24)
  ground.receiveShadow = true
  group.add(ground)
  // Build each warehouse as a shell with a tiled frieze. Dim masonry continues
  // to the lower yard level, keeping the eye on the windows along the race.
  const brick = warehouse()
  function depot(base: THREE.Vector3, bays: number, rows: number, yaw = 0) {
    const width = bays * 2.65,
      depth = 6.3,
      h = rows * 2.65,
      top = base.y + h
    const pos = (x: number, y: number, z: number) =>
      v(base.x + x * Math.cos(yaw) + z * Math.sin(yaw), y, base.z - x * Math.sin(yaw) + z * Math.cos(yaw))
    b.box(p.stone, pos(0, (floor + top) / 2, 0), [width, top - floor, depth], yaw)
    for (const side of [-1, 1])
      for (const front of [true, false]) {
        const plane = new THREE.PlaneGeometry(front ? width : depth, h)
        const uv = plane.getAttribute('uv')
        for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * (front ? bays / 2 : 1), uv.getY(i) * rows)
        const at = pos(front ? 0 : side * (width / 2 + 0.018), top - h / 2, front ? side * (depth / 2 + 0.018) : 0)
        b.add(brick, plane.rotateY(yaw + (front ? 0 : Math.PI / 2) + (side < 0 ? Math.PI : 0)).translate(at.x, at.y, at.z))
      }
    b.box(p.iron, pos(0, top + 0.06, 0), [width + 0.73, 0.24, depth + 0.86], yaw)
    b.box(p.bronze, pos(0, top - 0.13, 0), [width + 0.36, 0.14, depth + 0.43], yaw)
    for (const side of [-1, 1]) {
      const roof = new THREE.BoxGeometry(width + 0.76, 0.19, 3.74)
      b.add(p.pine, roof.rotateX(side * 0.29).rotateY(yaw), new THREE.Matrix4().setPosition(pos(0, top + 0.71, side * 1.75)))
    }
    b.box(p.bronze, pos(0, top + 1.26, 0), [width + 0.81, 0.21, 0.32], yaw)
    b.box(p.timber, pos(width * 0.28, top + 0.91, 0.88), [0.97, 2.67, 0.89], yaw)
    b.box(p.iron, pos(width * 0.28, top + 2.31, 0.88), [1.15, 0.26, 1.1], yaw)
  }
  // The service roads between the descending branches have warehouses
  // set slightly below deck height so the camera can look across the yard.
  const dispatch = track.sample(0)
  for (const z of [-18, 1, 20]) {
    depot(v(dispatch.x - 18, dispatch.y - 9, dispatch.z + z), 6, z === 1 ? 4 : 5, Math.PI / 2)
  }
  const end = track.sample(track.length)
  depot(v(end.x, floor + 0.13, end.z - 7.5), 10, 3)
  // Glazed signal boxes stand above the sidings. Their slim red and
  // white semaphore arms point out over the yard, clear of the marbles.
  const signalFace = mailSign('SIGNAL BOX', '#13443e')
  for (const index of [1, 5, 9]) {
    const section = track.sections[index]
    const q = track.sample(section.start + (index === 9 ? 19 : 12))
    const yaw = -Math.atan2(q.tz, q.tx)
    const pos = (dx: number, h: number, z: number) =>
      v(q.x + dx * q.tx + (z - 8.7) * q.rx, q.y + h, q.z + dx * q.tz + (z - 8.7) * q.rz)
    const block = (m: Material, x: number, h: number, z: number, dx: number, dy: number, dz: number) =>
      b.box(m, pos(x, h, z), [dx, dy, dz], yaw)
    block(p.pine, 0, (floor - q.y - 0.61) / 2, 0, 4.9, q.y - 0.61 - floor, 2.99)
    block(p.gold, 0, -0.71, 0, 5.28, 0.13, 3.17)
    block(p.glass, 0, 0.04, 0, 4.71, 1.36, 2.85)
    for (let col = -3; col <= 3; col++) for (const side of [-1, 1]) block(p.pine, col * 0.79, 0.04, 1.43 * side, 0.11, 1.48, 0.16)
    block(p.iron, 0, 0.87, 0, 5.36, 0.3, 3.54)
    block(p.claret, 0, 1.09, 0, 5.22, 0.15, 3.42)
    b.add(signalFace, new THREE.PlaneGeometry(4.49, 0.84).rotateY(yaw), new THREE.Matrix4().setPosition(pos(0, -1.32, 1.53)))
    b.rod(p.ivory, pos(1.7, 1, 1.36), pos(1.7, 2.81, 1.36), 0.067)
    b.rod(p.iron, pos(1.7, 2.56, 1.28), pos(1.7, 2.56, 1.63), 0.28, 12)
    b.rod(p.lamp, pos(1.7, 2.56, 1.63), pos(1.7, 2.56, 1.68), 0.19, 12)
    block(p.vermilion, 0.83, 2.56, 1.43, 1.72, 0.34, 0.079)
    block(p.ivory, 0.36, 2.56, 1.43, 0.27, 0.35, 0.093)
  }
  for (const [index, side] of [
    [1, -1],
    [3, 1],
    [5, -1],
    [1, 1],
    [8, 1],
    [8, -1],
  ]) {
    const section = track.sections[index]
    const start = index === 1 ? 0 : section.start
    const count = index === 8 ? 5 : 4
    for (let i = 0; i < count; i++) {
      // Leave room for the passing train at the grade crossing.
      if (index === 3 && i === 1) continue
      const q = track.sample(start + 9 + 20 * i)
      const along = index === 8 ? Math.PI / 2 : 0
      const gap = index === 8 || (index === 1 && side > 0) ? 17 : 15
      // At the second cut line the portrait camera looks over this pair of
      // roofs, so anchor them to the lower of the two parallel straights.
      const level = index === 1 && side < 0 && i < 2 ? track.sample(track.sections[3].end - 9 - i * 20).y : q.y
      const base = v(q.x + side * gap * q.rx, Math.max(floor + 0.05, level - (i % 2 ? 6 : 7.2)), q.z + side * gap * q.rz)
      depot(base, i % 2 ? 5 : 7, i % 2 ? 2 : 3, along)
    }
  }
  for (const [i, index] of [2, 4, 6].entries()) {
    const { start, end } = track.sections[index]
    const q = track.sample((start + end) / 2)
    const side = i === 1 ? 1 : -1
    const pos = (x: number, h: number, z: number) => v(q.x + 15 * side * q.rx + x, q.y + h, q.z + 15 * side * q.rz + z)
    // Timber water tower at the centre of each return.
    for (const x of [-2, 2])
      for (const z of [-2, 2]) {
        const foot = pos(x, 0, z)
        foot.y = floor
        b.rod(p.timber, foot, pos(0.91 * x, -0.1, 0.91 * z), 0.29, 6)
        b.rod(p.bronze, pos(x, -4.1, z), pos(-x, -0.3, z), 0.102, 6)
      }
    b.rod(p.iron, pos(0, -0.42, 0), pos(0, -0.16, 0), 3.63, 24)
    b.rod(p.claret, pos(0, -0.16, 0), pos(0, 2.62, 0), 3.25, 30)
    for (const y of [0.15, 1.97, 2.29]) b.rod(p.gold, pos(0, y, 0), pos(0, y + 0.088, 0), 3.32, 30)
    b.add(p.pine, new THREE.ConeGeometry(3.64, 1.34, 30), new THREE.Matrix4().setPosition(pos(0, 3.28, 0)))
    b.rod(p.lamp, pos(0, 3.88, 0), pos(0, 4.16, 0), 0.17)
    // Signal boxes at the far verge have a clear view down the next straight.
    depot(pos(-side * 31, -6, 0), 4, 3, Math.PI / 2)
  }
  // Riveted iron viaduct, with a crosshead under the lowest point of each bank.
  for (let s = 0.5; s < track.length; s += 8) {
    const ends = [-1, 1].map((side) => lifted(track.sample(s, side * (track.halfWidth - 0.21)), -0.32))
    const low = Math.min(...Array.from({ length: 17 }, (_, i) => track.sample(s, track.halfWidth * (i / 8 - 1)).y)) - 0.51
    const crowns = ends.map((pt) => v(pt.x, low, pt.z))
    b.rod(p.iron, crowns[0], crowns[1], 0.27, 6)
    for (const [i, end] of ends.entries()) {
      const foot = v(end.x, floor, end.z)
      b.rod(p.pine, foot, end, 0.25, 8)
      b.rod(p.bronze, v(end.x, low - 0.47, end.z), v(end.x, low + 0.21, end.z), 0.33, 8)
      const brace = v(end.x, Math.max(low - 4, floor), end.z)
      b.rod(p.iron, brace, crowns[1 - i], 0.115, 6)
      b.box(p.stone, foot, [1.36, 0.88, 1.31])
    }
  }
  return floor
}

/** Parallel siding that carries the parked engines and rolling stock. */
export function siding(
  b: SceneryBatch,
  p: Paint,
  center: THREE.Vector3,
  yaw: number,
  span: number,
  floor: number,
  railOffset = 0.84
) {
  const pos = (x: number, y: number, z: number) =>
    v(x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)).add(center)
  b.box(p.stone, pos(0, -0.64, 0), [span, 0.64, 3.59], yaw)
  for (let x = 1 - span / 2; x < span / 2; x += 6) {
    const top = pos(x, -0.77, 0)
    b.box(p.iron, v(top.x, (top.y + floor) / 2, top.z), [1.25, top.y - floor, 2.18], yaw)
  }
  for (let x = 0.38 - span / 2; x < span / 2; x += 0.81) b.box(p.timber, pos(x, -0.26, 0), [0.34, 0.195, 3], yaw)
  for (const side of [-1, 1]) {
    b.box(p.steel, pos(0, -0.08, side * railOffset), [span, 0.16, 0.15], yaw)
    b.box(p.bronze, pos(0, -0.55, side * 1.8), [span - 0.17, 0.11, 0.052], yaw)
  }
}

export function station(group: THREE.Group, b: SceneryBatch, track: CourseTrack, p: Paint, floor: number) {
  const engine = mailEngine(p),
    coach = mailCoach(p)
  // Behind the launch gantry, the locomotive sits at eye level with the grid.
  // The lower service siding at the terminus points back up the course.
  const smoke = canvasTexture(128, 128, (c) => {
    const ramp = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    ramp.addColorStop(0, 'rgba(249,247,231,.66)')
    ramp.addColorStop(0.5, 'rgba(221,234,254,.41)')
    ramp.addColorStop(1, 'rgba(202,228,248,0)')
    c.fillStyle = ramp
    c.fillRect(0, 0, 128, 128)
  })
  const vapor = new THREE.PlaneGeometry(1, 1)
  const plumes: { mist: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; chimney: THREE.Vector3; i: number }[] = []
  for (const start of [true, false]) {
    const s = start ? 4 : track.finishS - 4
    const q = track.sample(s)
    const yaw = -Math.atan2(q.tz, q.tx) + (start ? 0 : Math.PI)
    const pos = (x: number, y: number, z: number) =>
      v(q.x + x * Math.cos(yaw) + z * Math.sin(yaw), q.y + y, q.z - x * Math.sin(yaw) + z * Math.cos(yaw))
    const y = start ? 0.08 : -1.03
    const at = pos(0, y, -6.75)
    siding(b, p, pos(-2, y, -6.75), yaw, 27, floor)
    const loco = engine.clone(),
      car = coach.clone()
    loco.rotation.y = car.rotation.y = yaw
    loco.position.copy(at)
    car.position.copy(pos(-7.1, y, -6.75))
    group.add(loco, car)
    const chimney = pos(2.2, y + 3.18, -6.75)
    for (let i = 0; i < 9; i++) {
      const mist = new THREE.Mesh(vapor, new THREE.MeshBasicMaterial({ map: smoke, transparent: true, depthWrite: false }))
      group.add(mist)
      plumes.push({ mist, chimney, i })
    }
    // Concrete station platform with an enamel warning band, benches,
    // steamer trunks and a brass railway clock about to strike midnight.
    const baseY = Math.max(floor + 0.8, at.y - 0.45)
    const plate = (x: number, h: number, z: number) => {
      const pt = pos(x, 0, z)
      pt.y = baseY + h
      return pt
    }
    b.box(p.stone, plate(-2, (floor - baseY) / 2, -10.96), [28, baseY - floor, 4.98], yaw)
    b.box(p.gold, plate(-2, 0.026, -8.83), [28, 0.048, 0.16], yaw)
    for (let x = -12; x < 10; x += 6) {
      b.box(p.timber, plate(x, 0.56, -10.7), [3, 0.16, 0.72], yaw)
      b.box(p.timber, plate(x, 0.98, -11), [3, 0.5, 0.14], yaw)
      for (const sign of [-1, 1]) b.box(p.iron, plate(x + sign, 0.6, -10.88), [0.16, 1.2, 0.45], yaw)
      for (let i = 0; i < 2; i++) {
        b.box(i ? p.jade : p.claret, plate(x + 2.5, 0.32 + i * 0.63, -10), [1.27, 0.62, 0.94], yaw)
        for (const sign of [-1, 1]) b.box(p.gold, plate(x + 2.5 + sign * 0.39, 0.32 + i * 0.63, -10), [0.091, 0.63, 0.95], yaw)
      }
    }
    b.rod(p.iron, plate(0.3, -0.07, -12.15), plate(0.3, 4.72, -12.15), 0.15)
    const clock = light('#ffc477', 0.65)
    clock.map = clock.emissiveMap = canvasTexture(256, 256, (c) => {
      c.fillStyle = '#fff2cf'
      c.fillRect(0, 0, 256, 256)
      c.translate(128, 128)
      c.fillStyle = '#18283b'
      for (let i = 0; i < 60; i++) {
        c.fillRect(-2, -113, i % 5 ? 3 : 7, i % 5 ? 8 : 21)
        c.rotate(tau / 60)
      }
      c.fillRect(-5, -61, 10, 66)
      c.rotate(-0.31)
      c.fillRect(-6, -88, 12, 96)
    })
    b.rod(p.bronze, plate(0.3, 4.5, -12.26), plate(0.3, 4.5, -12.06), 1.16, 32)
    b.add(clock, new THREE.CircleGeometry(1.08, 32).rotateY(yaw), new THREE.Matrix4().setPosition(plate(0.3, 4.5, -12.04)))
  }
  return {
    engine, coach,
    frameCamera(camera: THREE.Camera) {
      for (const { mist } of plumes) mist.quaternion.copy(camera.quaternion)
    },
    setRaceTime(seconds: number) {
      for (const { mist, chimney, i } of plumes) {
        const t = (i / 9 + seconds * 0.39) % 1
        mist.position.copy(chimney)
        mist.position.x += Math.sin(t * 7 + i) * 0.39 * t - t * t * 3.5
        mist.position.y += t * 4.7
        mist.position.z += 0.77 * t * Math.cos(i * 2)
        mist.scale.setScalar(0.63 + t * 3.25)
        mist.material.opacity = 0.82 * (1 - t)
      }
    },
  }
}
