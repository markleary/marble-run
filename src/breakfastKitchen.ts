import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CourseTrack } from './courseGeometry'
import { paddles } from './courses/breakfastObstacles'
import { SceneryBatch, canvasTexture, lifted, material, woodTexture, type Material } from './sceneryKit'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const tau = Math.PI * 2
export const tableHeight = (track: CourseTrack) => track.sample(track.length).y - 3

function finishes() {
  return {
    milk: material('#fff9e5', .24), shell: material('#ffe5b2', .62), butter: material('#ffce32', .32),
    tomato: material('#ca3529', .23), aqua: material('#1d9094', .26), mint: material('#66b143', .48),
    ink: material('#222536', .35), berry: material('#443583', .44), coffee: material('#52210c', .19),
    syrup: material('#be5400', .15, .09), steel: material('#d6e1e9', .21, .73), oak: material('#ac4b14', .48),
  }
}
type Palette = ReturnType<typeof finishes>

function turned(batch: SceneryBatch, mat: Material, at: THREE.Vector3, profile: number[][], sides = 48) {
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides)
  batch.add(mat, geometry.translate(at.x, at.y, at.z))
}

function berrySprig(batch: SceneryBatch, p: Palette, at: THREE.Vector3) {
  for (const [x, y, z] of [[0, 0, 0], [1.36, .07, -.4], [1.1, 0, 1], [.7, 1.09, .25]]) {
    const center = v(x, y + .57, z).add(at)
    batch.add(p.berry, new THREE.SphereGeometry(.75, 12, 7).scale(1, .88, 1).translate(center.x, center.y, center.z))
    turned(batch, p.ink, center, [[.18, .58], [.25, .68], [.12, .64]], 7)
  }
  for (const angle of [-1.6, -.5, .51]) {
    const leaf = new THREE.SphereGeometry(1, 12, 5).scale(1.38, .13, .7)
    leaf.rotateX(.61).translate(-1.25, .2, 0).rotateZ(-.49).rotateY(angle)
    batch.add(p.mint, leaf.translate(at.x, at.y, at.z))
  }
}

// Soft, browned edges and the pale ring of batter between the two cooked faces.
function griddle() {
  const cake = material('#ffffff', .83, 0)
  cake.map = canvasTexture(512, 128, c => {
    const g = c.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#d47b2c')
    g.addColorStop(.18, '#bf5919')
    g.addColorStop(.34, '#eb9c42')
    g.addColorStop(.48, '#ffcf7d')
    g.addColorStop(.7, '#e58b2c')
    g.addColorStop(.86, '#a7440d')
    g.addColorStop(1, '#64280d')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 128)
    let seed = 17
    for (let i = 0; i < 2600; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      c.fillStyle = i % 3 ? '#7e300a28' : '#fff3a52e'
      c.beginPath()
      c.ellipse(seed % 512, (seed >>> 11) % 128, .5 + (seed >>> 29) * .23, .74, 0, 0, tau)
      c.fill()
    }
  })
  cake.map.wrapS = THREE.RepeatWrapping
  cake.map.repeat.x = 5
  return cake
}

// A continuous pool over the top pancake, with a scalloped wet edge that
// lengthens into rounded rivulets at a handful of angles around the stack.
function mapleGlaze(batch: SceneryBatch, p: Palette, top: THREE.Vector3, radius: number) {
  const positions = [], uv = [], indices = []
  const sides = 396
  for (let i = 0; i <= sides; i++) {
    const a = tau * i / sides
    const d = (.5 + .5 * Math.sin(11 * a + .7 * Math.sin(5 * a))) ** 5
    const pool = .87 + .1 * Math.sin(6 * a) + .04 * Math.sin(13 * a)
    const edge = Math.min(1, pool + 1.7 * d)
    const drip = d ** 1.3 * (4.8 + 3.9 * Math.cos(3 * a))
    const rings = [[0, .16], [.5, .16], [edge - .07, .16], [edge - .01, .12],
      [edge + .024, .06 - .24 * drip], [edge + .034, -.09 - drip], [edge, -.34 - drip], [edge - .09, -.44 - drip]]
    for (const [j, [r, h]] of rings.entries()) {
      positions.push(top.x + radius * r * Math.sin(a), top.y + h, top.z + radius * r * Math.cos(a))
      uv.push(i / sides, j / rings.length)
      if (i === 0 || j === 0) continue
      const k = i * rings.length + j, prev = k - rings.length
      indices.push(prev - 1, prev, k, prev - 1, k, k - 1)
    }
  }
  const glaze = new THREE.BufferGeometry()
  glaze.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  glaze.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  glaze.setIndex(indices)
  batch.add(p.syrup, glaze)
}

function pancakes(batch: SceneryBatch, p: Palette, center: THREE.Vector3, topY: number) {
  const plate = v(center.x, topY - 20, center.z)
  const riser = plate.y - center.y
  // A fluted cake stand keeps the upper pancakes level with the high bank.
  turned(batch, p.aqua, center, [[8, 0], [8, .6], [7.8, .85], [4.4, 1.45], [3.1, 2.35],
    [2.75, 3.1], [3.2, riser - 2.35], [8.8, riser - .36], [10, riser - .25]])
  turned(batch, p.milk, plate, [[0, -.55], [9.9, -.36], [10.24, -.12], [10.24, .09], [10, .29], [9, 0], [0, 0]])
  const cake = griddle()
  const n = 12, h = 20 / n
  for (let i = 0; i < n; i++) {
    const r = i === n - 1 ? 9.35 : 9.22 + .19 * Math.sin(3.71 * i)
    const at = v(.13 * Math.sin(i), i * h, .09 * Math.cos(i)).add(plate)
    turned(batch, cake, at, [[0, 0], [r - .6, -.03], [r - .23, .14], [r, .49], [r + .04, .78],
      [r, 1.12], [r - .2, 1.43], [r - .66, h], [0, h]], 56)
  }
  const top = v(plate.x, topY, plate.z)
  mapleGlaze(batch, p, top, 9.35)
  batch.add(p.butter, new RoundedBoxGeometry(4.35, 1.07, 4.21, 3, .35).rotateY(.31).translate(top.x, top.y + .68, top.z))
  berrySprig(batch, p, top.clone().add(v(-4, .16, 2)))
  berrySprig(batch, p, top.clone().add(v(3, .16, -4)))
}

function cerealBowl(batch: SceneryBatch, p: Palette, center: THREE.Vector3, rimY: number) {
  const h = rimY - center.y
  turned(batch, p.tomato, center, [[4, 0], [5.6, 0], [5.7, .61], [6.95, 1.13], [8.4, 2.47], [9.85, h * .5],
    [10.55, h * .73], [10.76, h - .24], [10.63, h]])
  turned(batch, p.milk, center, [[10.63, h], [10.4, h + .09], [10.11, h], [9.95, h - 1.1], [0, h - 1.1]])
  turned(batch, p.butter, center, [[10.56, h * .74], [10.58, h * .74], [10.7, h * .86], [10.62, h * .86]])
  const fruit = [p.berry, p.butter, p.mint, p.tomato, p.aqua, p.shell]
  // Golden-angle packing keeps the milk visible between the floating loops.
  for (let i = 0; i < 58; i++) {
    const a = 2.39996 * i, r = Math.sqrt(i) * 1.13
    const ring = new THREE.TorusGeometry(.69, .31, 6, 13).rotateX(Math.PI / 2 + .39 * Math.sin(5 * a)).rotateY(a)
    batch.add(fruit[(5 * i + Math.floor(i / 7)) % fruit.length],
      ring.translate(center.x + r * Math.sin(a), rimY - .97, center.z + r * Math.cos(a)))
  }
  // Keep the spoon on the far side, clear of the portrait approach shot.
  const handle = v(center.x + 3.2, rimY - 1.75, center.z + 4.8)
  batch.add(p.steel, new THREE.CapsuleGeometry(.58, 7.6, 5, 16).scale(1, 1, .34).rotateX(.56)
    .translate(handle.x, handle.y + 3.7, handle.z + 2.38))
}

function kitchenRoom(group: THREE.Group, y: number) {
  const backdrop = new SceneryBatch()
  const wood = material('#ffeaca', .76)
  wood.map = woodTexture()
  wood.map.repeat.set(6, 8)
  backdrop.add(wood, new THREE.PlaneGeometry(245, 180).rotateX(-Math.PI / 2).translate(0, y, 0))
  const teal = material('#478c8b', .42), mint = material('#7cbbad', .6), cream = material('#fff0cf', .65)
  const brass = material('#ba8a42', .35, .48)
  const sky = material('#e4faff')
  sky.map = sky.emissiveMap = canvasTexture(768, 256, c => {
    const g = c.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#65c4ed'); g.addColorStop(.65, '#fffbc9'); g.addColorStop(1, '#deeb90')
    c.fillStyle = g
    c.fillRect(0, 0, 768, 256)
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = ['#b6cf82', '#84b763', '#589966'][layer]
      for (let i = 0; i < 60; i++) {
        const x = i * 14, height = 211 + layer * 29 + 27 * Math.sin(x * .015 + layer) + 12 * Math.cos(i)
        c.beginPath(); c.arc(x, height, 39, 0, tau); c.fill()
      }
    }
  })
  sky.emissive.set('#fffdf3')
  sky.emissiveIntensity = .82
  const tile = material('#faf6dc')
  tile.map = canvasTexture(256, 128, c => {
    c.fillStyle = '#acbca8'
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#f7ffef'
    for (const x of [1, 129]) c.fillRect(x, 1, 126, 62)
    for (const x of [-63, 65, 193]) c.fillRect(x, 65, 126, 62)
  })
  tile.map.wrapS = tile.map.wrapT = THREE.RepeatWrapping
  tile.map.repeat.set(18, 8)

  // The light streams in from behind the set. Keep the window glass and
  // painted garden out of the sun's shadow map.
  for (const yaw of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const at = (x: number, up: number, depth: number) =>
      v(x, up + y, depth - (yaw % Math.PI === 0 ? 86 : 117)).applyAxisAngle(v(0, 1, 0), yaw)
    const box = (mat: Material, x: number, up: number, depth: number, w: number, h: number, d: number) =>
      backdrop.box(mat, at(x, up, depth), [w, h, d], yaw)
    backdrop.add(tile, new THREE.PlaneGeometry(240, 90), new THREE.Matrix4().makeRotationY(yaw).setPosition(at(0, 43, 0)))
    for (const x of [-76, 0, 76]) {
      backdrop.add(sky, new THREE.PlaneGeometry(54, 38), new THREE.Matrix4().makeRotationY(yaw).setPosition(at(x, 32, .1)))
      for (const dx of [-27, -9, 9, 27]) box(cream, x + dx, 32, .67, 1.09, 39, .94)
      for (const up of [13, 34, 51]) box(cream, x, up, .74, 55, 1.08, .95)
      box(cream, x, 12, 1.12, 58, 1.61, 3.4)
    }
    for (const x of [-114, -38, 38, 114]) {
      box(teal, x, 34, 4.1, 19.5, 41, 8.1)
      for (const up of [23.9, 44]) {
        box(mint, x, up, 8.72, 18.9, 19.6, 1.1)
        box(teal, x, up, 9.29, 15.7, 16, .38)
        box(mint, x, up, 9.6, 14.7, 15, .36)
        box(brass, x, up - 6.3, 10.1, 5, .72, 1)
      }
    }
  }
  const room = new THREE.Group()
  backdrop.finish(room)
  for (const mesh of room.children) mesh.castShadow = false
  group.add(room)
}

// Rise, drift and dissolve. Use crossed, soft-edged wisps so the toaster still
// steams when the camera turns to look almost along the racing line.
function steam(group: THREE.Group, origin: THREE.Vector3) {
  const vapor = material('#ffffff')
  vapor.map = canvasTexture(128, 256, c => {
    for (let i = 0; i < 120; i++) {
      const t = i / 120, radius = 7 + 24 * t
      const x = 64 + 24 * Math.sin(t * 7), y = 256 - t * 256
      const g = c.createRadialGradient(x, y, 0, x, y, radius)
      g.addColorStop(0, '#ffffff3b'); g.addColorStop(1, '#ffffff00')
      c.fillStyle = g
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
  })
  vapor.depthWrite = false
  vapor.transparent = vapor.forceSinglePass = true
  vapor.emissive.set('#ffffff')
  const wisps = Array.from({ length: 5 }, (_, i) => {
    const puff = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 6.8), vapor.clone())
    puff.rotation.y = i * .27
    group.add(puff)
    return puff
  })
  return (seconds: number) => {
    for (const [i, puff] of wisps.entries()) {
      const t = (seconds * .43 + i / 5) % 1
      puff.material.opacity = .58 * Math.sin(Math.PI * t)
      puff.position.set(origin.x + (i - 2) * 1.93 + t * .6, origin.y + 1 + 5 * t, origin.z)
      puff.scale.x = .47 + t
    }
  }
}

function toaster(group: THREE.Group, batch: SceneryBatch, p: Palette, center: THREE.Vector3, y: number) {
  const at = (x: number, h: number, z: number) => center.clone().add(v(x, h, z))
  const round = (mat: Material, w: number, h: number, d: number, r: number, point: THREE.Vector3) =>
    batch.add(mat, new RoundedBoxGeometry(w, h, d, 2, r).translate(point.x, point.y, point.z))
  const riser = center.y - y - 10
  round(p.aqua, 16.4, riser, 17.1, .84, at(0, -10 - riser / 2, -1.7))
  round(p.steel, 16.6, .58, 17.3, .24, at(0, -10.08, -1.7))
  round(p.ink, 14.8, 1.18, 15.9, .48, at(0, -9.23, -1.79))
  round(p.tomato, 15.5, 8.53, 16.25, 1.6, at(0, -4.99, -1.8))
  round(p.steel, 14.4, .77, 15.61, .37, at(0, -1.04, -1.94))
  round(p.ink, 11.6, .26, 2.7, .12, at(0, -.73, -7.81))
  const slice = new THREE.Shape()
  slice.moveTo(-2.41, -1.79)
  slice.lineTo(2.41, -1.79)
  slice.lineTo(2.41, 1.81)
  slice.bezierCurveTo(4.2, 4.48, -4.2, 4.48, -2.41, 1.81)
  slice.closePath()
  const crust = new THREE.ExtrudeGeometry(slice, { depth: 1.19, bevelThickness: .16, bevelSize: .11 })
  const crumbs = new THREE.ShapeGeometry(slice).scale(.88, .88, 1)
  const crumb = material('#ffffff', .86)
  crumb.map = canvasTexture(256, 256, c => {
    const g = c.createRadialGradient(128, 115, 10, 128, 115, 158)
    g.addColorStop(0, '#ffca74'); g.addColorStop(.68, '#e68b3d'); g.addColorStop(1, '#b04717')
    c.fillStyle = g; c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 850; i++) {
      c.fillStyle = i % 2 ? '#fff5b42c' : '#8830003c'
      c.beginPath()
      c.arc(128 + 128 * Math.cos(i * 643), 128 + 128 * Math.sin(i * 171), .6 + (i % 7) * .19, 0, tau)
      c.fill()
    }
  })
  crumb.map.repeat.set(1 / 5.8, 1 / 5.8)
  crumb.map.offset.set(.5, .31)
  for (const side of [-1, 1]) {
    const x = 3.06 * side
    const point = at(x, .11, -8.4)
    batch.add(p.oak, crust.clone().translate(point.x, point.y, point.z))
    for (const dz of [-.18, 1.37]) batch.add(crumb, crumbs.clone().translate(point.x, point.y, point.z + dz))
    round(p.ink, .65, 4.7, .25, .12, at(side * 5.1, -4.6, 6.31))
    round(p.steel, .35, .33, 1.33, .11, at(side * 5.1, -4.6, 6.91))
    round(p.ink, 2.1, .72, .89, .31, at(side * 5.1, -4.6, 7.51))
  }
  crust.dispose()
  crumbs.dispose()
  batch.rod(p.steel, at(0, -4.9, 6.1), at(0, -4.9, 6.74), 1.72, 36)
  batch.rod(p.ink, at(0, -4.9, 6.73), at(0, -4.9, 7.15), 1.32, 36)
  batch.rod(p.milk, at(0, -4.9, 7.17), at(.68, -4.01, 7.17), .098)
  for (let i = -4; i <= 4; i++) {
    const a = i * .52
    batch.rod(p.milk, at(2 * Math.sin(a), -4.9 + 2 * Math.cos(a), 6.34),
      at(2.35 * Math.sin(a), -4.9 + 2.35 * Math.cos(a), 6.34), .081)
  }
  return steam(group, at(0, .24, -6.62))
}

function bottleLabel(text: string, color: string) {
  const label = material('#ffffff', .61)
  label.map = canvasTexture(512, 128, c => {
    c.fillStyle = color; c.fillRect(0, 0, 512, 128)
    c.fillStyle = '#fff7d8'
    c.fillRect(0, 6, 512, 4); c.fillRect(0, 118, 512, 4)
    c.textAlign = 'center'; c.font = 'italic 900 67px Arial, sans-serif'
    for (const x of [128, 384]) c.fillText(text, x, 88, 172)
  })
  label.map.wrapS = THREE.RepeatWrapping
  label.map.offset.x = .25
  return label
}

function tableware(batch: SceneryBatch, p: Palette, y: number) {
  const cloth = material('#fff7de', .87)
  cloth.map = canvasTexture(128, 128, c => {
    c.fillStyle = '#fff8e8'; c.fillRect(0, 0, 128, 128)
    c.fillStyle = '#df3e3390'
    c.fillRect(0, 0, 64, 128); c.fillRect(0, 0, 128, 64)
  })
  cloth.map.wrapS = cloth.map.wrapT = THREE.RepeatWrapping
  cloth.map.repeat.set(13, 9)
  for (const [x, z] of [[-40, -39], [-22, 0], [16, 1], [-57, 58], [-57, 27], [18, 57], [-13, 55]]) {
    batch.box(cloth, v(x, y + .09, z), [24, .2, 16], .07)
  }
  function cup(x: number, z: number, color: Material) {
    const at = v(x, y + .19, z)
    turned(batch, p.milk, at, [[0, 0], [5.7, 0], [7.4, .68], [7.47, .98], [7.22, 1.18], [5.9, .55], [0, .55]])
    turned(batch, color, at, [[3.6, .51], [4.29, .92], [4.7, 1.64], [5.15, 9.1], [5.03, 9.4], [4.68, 9.38], [4.59, 7]])
    turned(batch, p.coffee, at, [[4.73, 8.4], [0, 8.4]])
    batch.add(color, new THREE.TorusGeometry(2.73, .67, 8, 28).translate(x + 5.1, at.y + 5.36, z))
  }
  cup(-39, -39, p.tomato)
  cup(-57, 58, p.aqua)
  cup(18, 57, p.tomato)
  // Folded napkin, matching side plate and sunny-side-up egg.
  for (const [x, z] of [[-58, 27], [-22, 0], [-13, 55]]) {
    const at = v(x, y + .2, z)
    turned(batch, p.aqua, at, [[0, 0], [5.5, 0], [7.6, .56], [7.74, .86], [7.55, 1.03], [5.5, .41], [0, .41]])
    for (let i = 0; i < 7; i++) {
      const a = i * tau / 7
      batch.add(p.milk, new THREE.SphereGeometry(3.3, 14, 6).scale(1, .123, .8).rotateY(a)
        .translate(x + 2.25 * Math.sin(a), at.y + .72, z + 2 * Math.cos(a)))
    }
    batch.add(p.butter, new THREE.SphereGeometry(2.36, 22, 10).scale(1, .61, 1).translate(x, at.y + .98, z))
    berrySprig(batch, p, v(x + 5.4, at.y + .86, z + 1.5))
  }
  const label = bottleLabel('MILK', '#198587')
  for (const [x, z] of [[15, 0], [24, 3]]) {
    const at = v(x, y + .2, z)
    turned(batch, p.milk, at, [[3.5, 0], [3.97, .63], [4, 1.12], [4, 9.1], [3.63, 10.74], [2.38, 13.12],
      [2.15, 14], [2.15, 16.8], [2.37, 17.1]])
    turned(batch, label, at, [[4.03, 4.1], [4.03, 9.12], [3.71, 10.62]])
    turned(batch, p.tomato, at, [[2.37, 17.1], [2.46, 17.34], [2.46, 17.86], [2.29, 18], [0, 18]])
  }
}

export function addKitchen(group: THREE.Group, batch: SceneryBatch, track: CourseTrack) {
  const y = tableHeight(track)
  const p = finishes()
  kitchenRoom(group, y)
  tableware(batch, p, y)
  const [, , stack, , bend, , , bowl] = track.sections
  const center = (s: number, lateral: number) => {
    const point = track.sample(s, lateral)
    return v(point.x, y, point.z)
  }
  pancakes(batch, p, center(stack.start, 16), track.sample(stack.start).y + 3.7)
  cerealBowl(batch, p, center(bowl.start, 17), track.sample(bowl.start).y + 1.1)
  const jug = center(bend.start, -15)
  turned(batch, p.syrup, jug, [[5.1, 0], [6, .3], [6.7, 1.4], [6.86, 3.2], [6.2, 11],
    [5.68, 13], [3.28, 14.57], [2.8, 15.44], [2.8, 18.2]])
  turned(batch, p.butter, jug, [[2.92, 17.9], [3, 18], [3, 19.2], [2.8, 19.4], [0, 19.4]])
  turned(batch, bottleLabel('MAPLE', '#9f2c19'), jug, [[6.78, 5], [6.25, 10.96], [5.97, 12]])
  batch.add(p.syrup, new THREE.TorusGeometry(2.88, .85, 9, 28).translate(jug.x + 4.85, y + 14.8, jug.z))
  return toaster(group, batch, p, lifted(track.sample(paddles[0].s), 0), y)
}
