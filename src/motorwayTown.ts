import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import { SceneryBatch, canvasTexture, material, type Material } from './sceneryKit'
import type { createMotorPool } from './motorwayCars'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
type MotorPool = ReturnType<typeof createMotorPool>
export function motorwayColors() {
  return {
    orange: material('#ff741f', .39), amber: material('#fda62c', .42),
    blue: material('#165797', .44), navy: material('#13365a', .55),
    red: material('#d13b31', .44), ivory: material('#fff1ce', .55),
    tire: material('#272f37', .78), aluminum: material('#c6d2cf', .32, .55),
    windows: material('#477b8b', .25, .25), asphalt: material('#495763', .83),
  }
}
type Colors = ReturnType<typeof motorwayColors>

function padLabel(label: string, dark = false) {
  const m = material('#ffffff', .64)
  m.map = canvasTexture(768, 128, c => {
    c.fillStyle = dark ? '#163954' : '#ffeabf'; c.fillRect(0, 0, 768, 128)
    c.fillStyle = dark ? '#f0ac47' : '#c63630'; c.fillRect(0, 7, 768, 8); c.fillRect(0, 114, 768, 8)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 900 76px Arial, sans-serif'
    c.fillStyle = dark ? '#fff1cd' : '#193b59'; c.fillText(label, 384, 69, 695)
  })
  return m
}

/** A printed road mat with outlined parks, gridded blocks and a shopping street. */
function roadMat() {
  const map = canvasTexture(768, 768, c => {
    c.fillStyle = '#91b5a0'; c.fillRect(0, 0, 768, 768)
    const roads = new Path2D()
    for (const x of [105, 478]) { roads.moveTo(x, -50); roads.lineTo(x, 818) }
    for (const y of [160, 560]) { roads.moveTo(-50, y); roads.lineTo(818, y) }
    roads.moveTo(105, 278); roads.lineTo(258, 278); roads.quadraticCurveTo(317, 278, 317, 337)
    roads.lineTo(317, 397); roads.quadraticCurveTo(317, 446, 366, 446); roads.lineTo(478, 446)
    roads.moveTo(478, 295); roads.bezierCurveTo(670, 295, 555, 454, 768, 454); roads.lineTo(818, 454)
    roads.moveTo(-50, 454); roads.lineTo(105, 454)
    c.lineCap = 'round'; c.lineJoin = 'round'
    for (const [w, ink] of [[48, '#b9c0ad'], [39, '#75908e'], [2, '#c5c8a9']] as const) {
      c.lineWidth = w; c.strokeStyle = ink; c.setLineDash(w === 2 ? [15, 12] : []); c.stroke(roads)
    }
    c.setLineDash([])
    for (const [x, y, w, h] of [[145, 185, 152, 68], [143, 330, 120, 62], [343, 202, 95, 188], [160, 620, 254, 104], [530, 582, 155, 119]]) {
      c.fillStyle = '#a5bba4'; c.fillRect(x, y, w, h)
      for (let n = 0; n < Math.floor(w / 34); n++) {
        const xx = x + 9 + 34 * n, yy = y + 15
        c.fillStyle = '#88a7a0'; c.fillRect(xx + 1, yy + 4, 22, 36)
        c.fillStyle = n % 2 ? '#bdafa0' : '#b8c2b0'; c.fillRect(xx, yy, 22, 36)
        c.fillStyle = '#9aa9a0'; c.fillRect(xx + 5, yy + 6, 11, 21)
      }
    }
    for (const [x, y] of [[49, 84], [265, 66], [684, 224], [365, 505], [688, 505], [49, 683], [662, 55]]) {
      for (let j = 0; j < 4; j++) {
        c.beginPath(); c.arc(x + j % 2 * 13, y + Math.floor(j / 2) * 14, 12, 0, Math.PI * 2)
        c.fillStyle = j % 2 ? '#79a78e' : '#7eab92'; c.fill()
      }
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

function workshopWall() {
  const map = canvasTexture(2048, 512, c => {
    const light = c.createLinearGradient(0, 0, 0, 512)
    light.addColorStop(0, '#d9e8e7'); light.addColorStop(.56, '#ebead7'); light.addColorStop(1, '#c6bc9f')
    c.fillStyle = light; c.fillRect(0, 0, 2048, 512)
    // A collector's wall of boxed cars on oak shelves, beyond the play table.
    for (let bay = 0; bay < 8; bay++) {
      const x = bay * 256
      if (bay % 3 === 1) {
        c.fillStyle = '#a2b9bb'; c.fillRect(x + 18, 142, 220, 249)
        c.fillStyle = '#c7dce0'; c.fillRect(x + 23, 146, 210, 236)
        c.fillStyle = '#e9ead4'; c.fillRect(x + 126, 145, 5, 238); c.fillRect(x + 23, 272, 210, 5)
        continue
      }
      c.fillStyle = '#adab9a'; c.fillRect(x + 23, 201, 211, 191)
      c.fillStyle = '#dad4ba'; c.fillRect(x + 29, 204, 199, 184)
      for (let row = 0; row < 3; row++) {
        const y = 210 + row * 61
        c.fillStyle = '#aa9a7e'; c.fillRect(x + 23, y + 47, 211, 6)
        for (let j = 0; j < 3; j++) {
          const xx = x + 34 + j * 65
          c.fillStyle = ['#b1856a', '#99a9a5', '#c5b685', '#a4aab5'][(j + row + bay) % 4]
          c.fillRect(xx, y + 9, 59, 37)
          c.fillStyle = '#e0d9c1'; c.fillRect(xx + 4, y + 13, 51, 22)
          c.fillStyle = '#a69c8d'; c.fillRect(xx + 10, y + 23, 39, 7); c.fillRect(xx + 22, y + 18, 17, 6)
          for (const dx of [16, 42]) { c.beginPath(); c.arc(xx + dx, y + 30, 3, 0, Math.PI * 2); c.fill() }
        }
      }
    }
  })
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(300, 300, 260, 96, 1, true),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false, fog: true }))
  return sky
}

export function addMotorwayTown(group: THREE.Group, b: SceneryBatch, track: CourseTrack, pool: MotorPool, c: Colors) {
  const bounds = new THREE.Box3()
  for (let s = 0; s < track.length + 1; s += 1) for (const l of [-track.halfWidth, track.halfWidth]) {
    const p = track.sample(s, l); bounds.expandByPoint(v(p.x, p.y, p.z))
  }
  const floor = bounds.min.y - 3.2, mid = bounds.getCenter(v(0, 0, 0)), span = bounds.getSize(v(0, 0, 0))
  const width = span.x + 48, depth = span.z + 47
  // The printed mat is the tabletop. Build the striped edges from vertical
  // faces so there is no second lid competing with the mat in distant shots.
  for (const [x, z, yaw, length] of [
    [0, depth / 2, 0, width], [0, -depth / 2, Math.PI, width],
    [width / 2, 0, Math.PI / 2, depth], [-width / 2, 0, -Math.PI / 2, depth],
  ]) {
    for (const [finish, upper, lower] of [[c.navy, 0, -.705], [c.ivory, -.705, -.895], [c.navy, -.895, -1.26]] as const) {
      const face = new THREE.PlaneGeometry(length, upper - lower)
      face.rotateY(yaw); face.translate(mid.x + x, floor + (upper + lower) / 2, mid.z + z)
      b.add(finish, face)
    }
  }
  const table = material('#ffffff', .97), map = roadMat()
  map.repeat.set(width / 52, depth / 52); table.map = map; table.side = THREE.FrontSide
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), table)
  mat.rotation.x = -Math.PI / 2; mat.position.set(mid.x, floor, mid.z)
  mat.receiveShadow = true; group.add(mat)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), material('#c5bca5', .94))
  ground.rotation.x = -Math.PI / 2; ground.position.y = floor - 1.34; group.add(ground)
  const wall = workshopWall()
  wall.position.set(mid.x, floor + 19, mid.z); group.add(wall)

  // Offset scenery in a rigid local frame so garages stay level even next
  // to a bank. Each lot is on a shelf of the toy set, with feet to the mat.
  function lot(s: number, side: number, sizeX: number, sizeZ: number) {
    const p = track.sample(s, side * track.halfWidth), yaw = Math.atan2(p.tx, p.tz)
    const origin = v(p.x + p.rx * side * (sizeX / 2 + 1.8), p.y - .68, p.z + p.rz * side * (sizeX / 2 + 1.8))
    const at = (x: number, y: number, z: number) => v(x * Math.cos(yaw) + z * Math.sin(yaw), y,
      -x * Math.sin(yaw) + z * Math.cos(yaw)).add(origin)
    const box = (m: Material, x: number, y: number, z: number, w: number, h: number, d: number) =>
      b.box(m, at(x, y, z), [w, h, d], yaw)
    box(c.blue, 0, -.22, 0, sizeX, .40, sizeZ)
    box(c.asphalt, 0, -.015, 0, sizeX - .13, .12, sizeZ - .12)
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const foot = at(x * (sizeX * .5 - .48), -.42, z * (sizeZ * .5 - .55)), low = foot.clone(); low.y = floor
      b.rod(c.blue, low, foot, .27); b.box(c.red, low, [.97, .25, .95], yaw)
    }
    const sign = (m: Material, x: number, y: number, z: number, w: number, h: number, rot: number) => {
      const matrix = new THREE.Matrix4().makeRotationY(yaw + rot).setPosition(at(x, y, z))
      b.add(m, new THREE.PlaneGeometry(w, h), matrix)
    }
    return { at, box, sign, yaw }
  }
  const plaza = padLabel('SUPER SERVICE'), garage = padLabel('MOTOR POOL', true)
  function pitStop(s: number, side: number, garageLot: boolean) {
    const { at, box, sign, yaw } = lot(s, side, 8.2, 13.5)
    // Local +X points to the negative track-lateral direction.
    const near = side
    if (garageLot) {
      box(c.ivory, -near * 1.45, 1.35, 0, 4.55, 2.68, 11.0)
      box(c.red, -near * 1.45, 2.84, 0, 4.87, .34, 11.3)
      for (let i = 0; i < 3; i++) {
        const z = (i - 1) * 3.48
        box(c.navy, near * .84, 1.06, z, .1, 2.03, 3.12)
        for (let j = 0; j < 7; j++) box(c.windows, near * .91, 1.89 - j * .13, z, .06, .08, 2.94)
        pool.park(b, at(near * 1.78, .048, z), yaw + near * Math.PI / 2, i + 1, 2.80)
      }
      sign(garage, near * 1.02, 2.65, 0, 8.4, 1.10, near * Math.PI / 2)
    } else {
      box(c.ivory, -near * 2.36, 1.10, -1.1, 2.85, 2.18, 7.6)
      box(c.windows, -near * .91, 1.27, -1.1, .08, 1.24, 6.95)
      for (const z of [-3.20, -1.10, 1.0]) box(c.ivory, -near * .85, 1.25, z, .08, 1.30, .10)
      for (const z of [-3.8, 1.6]) box(c.ivory, near * 2.13, 1.36, z, .19, 2.72, .19)
      box(c.red, 0, 2.73, -1.10, 6.62, .42, 8.62)
      box(c.ivory, 0, 2.94, -1.10, 6.70, .11, 8.70)
      sign(plaza, near * 3.36, 2.74, -1.10, 7.3, .95, near * Math.PI / 2)
      for (const z of [-2.72, .42]) {
        box(c.red, near * 1.26, .46, z, .55, .86, .62); box(c.ivory, near * 1.26, 1.06, z, .58, .54, .68)
        box(c.windows, near * 1.56, 1.08, z, .037, .28, .43)
      }
      pool.park(b, at(near * 1.60, .049, 4.05), yaw + near * .22, 1)
    }
  }
  pitStop(track.sections[1].start + 5, -1, false)
  pitStop(track.sections[7].end - 8, 1, true)
  pitStop(track.sections[9].end - 7, -1, false)

  const bays = [track.sections[1].end - 7, track.sections[4].start + 18, track.sections[6].end - 16, track.sections[10].start + 9]
  for (const [i, s] of bays.entries()) {
    const { at, box, yaw } = lot(s, i % 2 ? -1 : 1, 4.9, 10.7)
    for (let j = 0; j < 4; j++) {
      const z = -3.55 + j * 2.35
      box(c.ivory, 0, .05, z - 1.10, 3.65, .018, .095)
      pool.park(b, at(0, .061, z), yaw + (i % 2 ? -1.42 : 1.67), i + j, 2.6 + .1 * (j % 2))
    }
  }
  return floor
}
