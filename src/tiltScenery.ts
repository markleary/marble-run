import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CourseTrack } from './courseGeometry'
import { SceneryBatch, canvasTexture, lifted, material, lowestDeckY, type Material } from './sceneryKit'
import { aqua, backglass, cream, deckPrint, gatePrint, gold, ink, pink } from './tiltPrint'
import { createTiltMachines } from './tiltMachines'
import { tiltMachines } from './courses/tiltObstacles'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
function light(color: string) {
  const lamp = material(color, .3, .08)
  lamp.emissive.set(color)
  lamp.emissiveIntensity = 1.15
  return lamp
}
function print(map: THREE.CanvasTexture, illuminated = false) {
  const m = material(illuminated ? '#666666' : '#eeeeff', illuminated ? .52 : .38, .08)
  m.map = m.emissiveMap = map
  m.emissive.set('#ffffff')
  m.emissiveIntensity = illuminated ? .94 : .24
  m.envMapIntensity = illuminated ? .05 : .23
  m.toneMapped = !illuminated
  return m
}
function finishes() {
  return {
    chrome: material('#c6c6d9', .24, .73), shell: material(ink, .4, .29),
    magenta: light(pink), blue: light(aqua), bulbs: Array.from({ length: 5 }, () => light('#ffb444')),
  }
}
type Finishes = ReturnType<typeof finishes>

function playfield(track: CourseTrack, batch: SceneryBatch, p: Finishes) {
  const w = track.halfWidth
  const deck = (kind: Parameters<typeof deckPrint>[0]) => {
    const map = deckPrint(kind)
    map.wrapS = THREE.RepeatWrapping
    map.repeat.set(4 / (kind === 'grid' ? track.sections[0].end : 19.2), -1.6 / (2 * w))
    map.offset.y = 1
    return print(map)
  }
  const grid = deck('grid'), alley = deck('alley'), curve = deck('curve'), bonus = deck('bonus')
  const finishes = [grid, alley, curve, alley, curve, alley, bonus, alley, curve, alley, curve]
  for (const [i, section] of track.sections.entries()) {
    // Match the fine collision grid across the launch channels and raised center express lane.
    batch.surface(finishes[i], section.start, section.end, (s, t) => track.sample(s, (2 * t - 1) * w),
      2 * w, i === 0 || i === 6 ? 48 : 16)
  }
  const glass = material('#97dff6', .23, .12)
  glass.transparent = true; glass.opacity = .13; glass.depthWrite = false; glass.forceSinglePass = true
  const shoulder = print(canvasTexture(512, 128, c => {
    c.fillStyle = '#201644'; c.fillRect(0, 0, 512, 128)
    for (const y of [12, 98]) {
      c.fillStyle = '#93549e'; c.fillRect(0, y, 512, 4)
      c.fillStyle = '#4e3574'; c.fillRect(0, y + 9, 512, 2)
    }
    for (let x = 10; x < 512; x += 128) {
      c.fillStyle = ink; c.beginPath(); c.arc(x + 50, 61, 38, 0, 2 * Math.PI); c.fill()
      c.strokeStyle = '#9e4d80'; c.lineWidth = 3; c.stroke()
      // The striped sunset from the backglass repeats around the apron.
      c.save()
      c.beginPath(); c.arc(x + 50, 61, 28, 0, 2 * Math.PI); c.clip()
      const sun = c.createLinearGradient(0, 32, 0, 90)
      sun.addColorStop(0, '#ea8d77'); sun.addColorStop(1, '#b4317b'); c.fillStyle = sun
      c.fillRect(x + 20, 32, 60, 16)
      for (let i = 0; i < 5; i++) c.fillRect(x + 20, 49 + i * 9, 60, 7 - i * .8)
      c.restore()
    }
  }))
  shoulder.map!.wrapS = THREE.RepeatWrapping
  shoulder.map!.repeat.x = .42
  for (const side of [-1, 1]) {
    const color = side < 0 ? p.blue : p.magenta
    const edge = (s: number, beyond: number, height: number) => {
      const pt = track.sample(s, side * w)
      return v(pt.x + side * beyond * pt.rx, pt.y + height, pt.z + side * beyond * pt.rz)
    }
    const strip = (m: Material, x: number, y: number, x2: number, y2: number) =>
      batch.strip(m, 0, track.length, (s, k) => k ? edge(s, x2, y2) : edge(s, x, y), 1.6)
    strip(p.shell, 0, -.99, 0, .10)
    strip(p.chrome, 0, .10, .48, .10)
    strip(p.shell, .48, .10, .48, -1.14)
    strip(color, .49, -.09, .49, -.21)
    strip(shoulder, .48, -1.12, 2.68, -1.12)
    strip(p.shell, 2.68, -1.12, 2.68, -1.33)
    strip(p.chrome, 2.48, -1.10, 2.69, -1.10)
    batch.strip(glass, 0, track.length, (s, k) => edge(s, .028, k ? .095 : track.wallHeight(s)), 1)
    // A hairline edge along the molded acrylic, transparent even when it crosses the pack.
    const lip = light(side < 0 ? aqua : pink)
    lip.transparent = true; lip.opacity = .46; lip.depthWrite = false; lip.forceSinglePass = true
    batch.strip(lip, 0, track.length, (s, k) => edge(s, k ? .057 : -.022, track.wallHeight(s)), .079)
    for (let i = 0; i * 1.08 + .4 < track.length; i++) {
      const s = i * 1.08 + .4
      const at = edge(s, .28, .10)
      const lamp = new THREE.SphereGeometry(.145, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2)
      batch.add(p.bulbs[i % p.bulbs.length], lamp.translate(at.x, at.y, at.z))
      if (i % 6) continue
      batch.rod(p.chrome, edge(s, 1.55, -1.33), edge(s, .32, -.38), .073)
      batch.rod(p.chrome, edge(s, .57, -1.17), edge(s, .57, .02), .115)
      batch.rod(color, edge(s, .57, -.77), edge(s, .57, -.44), .137)
    }
  }
  const finish = print(canvasTexture(64, 512, c => {
    c.fillStyle = ink; c.fillRect(0, 0, 64, 512)
    c.fillStyle = cream
    for (let i = 0; i < 16; i++) c.fillRect(i % 2 * 32, i * 32, 32, 32)
  }), true)
  finish.map!.offset.x = -track.finishS / 1.2
  finish.map!.repeat.set(4 / 1.2, 1.6 / (2 * w))
  batch.surface(finish, track.finishS, track.finishS + 1.2, (s, t) => lifted(track.sample(s, w * (2 * t - 1)), .02), 2 * w, 16)
  const end = track.sample(track.length)
  batch.box(p.shell, lifted(end, .04), [.2, 2.32, 2 * w + .94])
  batch.box(p.magenta, lifted(end, 1.24), [.24, .09, 2 * w + .99])
}

// Six spring-loaded plungers behind the colored launch chutes.
function plungers(track: CourseTrack, batch: SceneryBatch, p: Finishes, group: THREE.Group) {
  const start = track.sample(0)
  const coils = new THREE.Group(), tips = new THREE.Group()
  const springs = new SceneryBatch(), caps = new SceneryBatch()
  coils.position.x = start.x - 2.39
  batch.box(p.shell, v(start.x - 1.48, start.y - .72, start.z), [3.04, 1.18, track.halfWidth * 2 + .94])
  batch.box(p.shell, v(start.x - 2.96, start.y + .22, start.z), [.36, 1.82, track.halfWidth * 2 + .86])
  batch.box(p.magenta, v(start.x - 2.96, start.y + 1.14, start.z), [.32, .05, track.halfWidth * 2 + .8])
  const spring = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(
    Array.from({ length: 81 }, (_, i) => v(i / 40, .265 * Math.sin(i * Math.PI / 5), .265 * Math.cos(i * Math.PI / 5)))),
    80, .046, 6)
  for (let i = 0; i < track.laneCount; i++) {
    const anchor = track.sample(0, (i + .5) * track.laneWidth - track.halfWidth)
    const at = (x: number) => v(anchor.x + x, anchor.y + .4, anchor.z)
    batch.rod(p.shell, at(-2.94), at(-2.35), .49, 20)
    batch.rod(i % 2 ? p.blue : p.magenta, at(-2.73), at(-2.46), .51, 20)
    caps.rod(p.chrome, at(-2.91), at(-.12), .12, 14)
    springs.add(p.chrome, spring.clone(), new THREE.Matrix4().makeTranslation(0, anchor.y + .4, anchor.z))
    caps.rod(p.shell, at(-.33), at(.30), .35, 20)
    caps.rod(i % 2 ? p.blue : p.magenta, at(-.19), at(.06), .38, 20)
  }
  spring.dispose()
  caps.finish(tips)
  springs.finish(coils)
  group.add(coils, tips)
  return (seconds: number) => {
    // Fire once on release. Scale the springs about the fixed back plate.
    const stroke = seconds < .48 ? .44 * Math.sin(Math.PI * Math.sqrt(seconds / .48)) ** 2 : 0
    tips.position.x = stroke
    coils.scale.x = 1 + stroke / 2
  }
}

function gantry(track: CourseTrack, batch: SceneryBatch, p: Finishes, finish: boolean) {
  const s = finish ? track.length - 1.1 : .06
  const at = track.sample(s), w = track.halfWidth, yaw = Math.atan2(at.tx, at.tz)
  const center = lifted(at, 3.55), width = 2 * w + 1.55
  const face = print(gatePrint(finish), true)
  for (const side of [-1, 1]) {
    const foot = lifted(track.sample(s, side * (w + .88)), -1.22)
    const top = v(foot.x, center.y + .68, foot.z)
    batch.rod(p.chrome, foot, top, .21, 12)
    batch.rod(side < 0 ? p.blue : p.magenta, foot.clone().lerp(top, .38), foot.clone().lerp(top, .70), .228, 12)
    batch.add(face, new THREE.PlaneGeometry(width, 1.88).rotateY(yaw + (side < 0 ? Math.PI : 0))
      .translate(center.x + at.tx * .174 * side, center.y, center.z + at.tz * .174 * side))
  }
  batch.add(p.chrome, new RoundedBoxGeometry(width + .29, 2.08, .32, 2, .12),
    new THREE.Matrix4().makeRotationY(yaw).setPosition(center))
}

// A miniature skyline on the apron. Keep the roofs under the roadway between
// straights so the low-angle follow cameras retain an open sightline.
function cabinet(track: CourseTrack, batch: SceneryBatch, p: Finishes) {
  const ground = lowestDeckY(track, track.length) - 4
  const table = print(canvasTexture(512, 512, c => {
    c.fillStyle = '#121031'; c.fillRect(0, 0, 512, 512)
    c.strokeStyle = '#42286d'; c.lineWidth = 3
    for (let i = 0; i < 512; i += 64) for (let j = 0; j < 512; j += 64) {
      c.strokeRect(i, j, 64, 64)
      c.fillStyle = '#744783'; c.fillRect(i - 3, j - 3, 6, 6)
    }
  }))
  table.roughness = .88
  table.map!.wrapS = table.map!.wrapT = THREE.RepeatWrapping; table.map!.repeat.set(48, 48)
  batch.add(table, new THREE.PlaneGeometry(960, 960).rotateX(-Math.PI / 2).translate(0, ground, 0))
  for (let s = 1; s < track.length; s += 7) {
    const anchor = track.sample(s)
    const yaw = -Math.atan2(anchor.tz, anchor.tx)
    const bar = v(anchor.x, lowestDeckY(track, s) - 1.5, anchor.z)
    batch.box(p.shell, bar, [.56, .38, 2 * track.halfWidth + 4.4], yaw)
    for (const side of [-1, 1]) {
      const tip = lifted(track.sample(s, side * (track.halfWidth - .32)), -.68)
      batch.rod(p.chrome, v(tip.x, ground, tip.z), tip, .25, 10)
      batch.rod(p.shell, v(tip.x, bar.y - 1.04, tip.z), v(tip.x, bar.y, tip.z), .43, 10)
      batch.rod(p.blue, v(tip.x, bar.y - .88, tip.z), v(tip.x, bar.y - .73, tip.z), .45, 10)
    }
  }
  const facade = print(canvasTexture(192, 384, c => {
    c.fillStyle = '#171339'; c.fillRect(0, 0, 192, 384)
    for (let x = 0; x < 12; x++) for (let y = 0; y < 24; y++) {
      const n = (7 * x + 11 * y + 5 * x * y) % 23
      c.fillStyle = n < 2 ? '#d8867f' : n < 6 ? '#538eb6' : n < 10 ? '#665598' : '#2d2557'
      c.fillRect(3 + x * 16, 5 + y * 16, 10, 6)
    }
    c.fillStyle = '#110a323f'
    c.fillRect(0, 0, 32, 384); c.fillRect(146, 0, 48, 384)
  }), true)
  facade.map!.wrapT = THREE.RepeatWrapping
  let seed = track.seed
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = -18; i <= 18; i++) for (let j = -14; j <= 14; j++) {
    const x = i * 5.7, z = j * 7
    const { s } = track.locate(x, z), near = track.sample(s)
    const d = Math.hypot(x - near.x, z - near.z)
    if (d < 12 || d > 46) continue
    const height = near.y - ground - 5.5 + random() * 3.7 + Math.max(0, d - 20) * random() * .83
    if (height < 2.1) continue
    const w = 2 + random() * 3, depth = 2 + random() * 4
    const tower = new THREE.BoxGeometry(w, height, depth), uv = tower.getAttribute('uv')
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * height / 8)
    batch.add(facade, tower.translate(x, ground + height / 2, z))
    const y = ground + height
    batch.box(p.shell, v(x, y + .14, z), [w + .21, .3, depth + .21])
    if (random() < .62) {
      batch.box(i % 2 ? p.magenta : p.blue, v(x, y + .31, z), [w + .045, .061, depth + .045])
      batch.box(p.shell, v(x, y + .52, z), [w * .9, .36, depth * .88])
      if ((i + 3 * j) % 4 === 1) {
        batch.box(p.shell, v(x - .13 * w, y + .95, z), [w * .46, .56, depth * .42])
        batch.rod(p.chrome, v(x, y + 1.18, z), v(x, y + 2, z), .04, 6)
        batch.rod(p.magenta, v(x, y + 1.98, z), v(x, y + 2.18, z), .076, 6)
      }
    }
  }
}

function scoreboard(track: CourseTrack, batch: SceneryBatch, p: Finishes) {
  const alley = track.sections[1]
  const center = lifted(track.sample((alley.start + alley.end) / 2, -8.8), 3.65)
  const at = (x: number, y: number, z: number) => v(center.x + x, center.y + y, center.z + z)
  batch.add(p.shell, new RoundedBoxGeometry(25.2, 10.12, .8, 2, .35).translate(center.x, center.y, center.z))
  batch.add(print(backglass(), true), new THREE.PlaneGeometry(24, 9).translate(center.x, center.y, center.z + .416))
  for (const side of [-1, 1]) {
    batch.box(side < 0 ? p.magenta : p.blue, at(12.1 * side, 0, .42), [.11, 9.27, .13])
    batch.box(p.chrome, at(0, 4.57 * side, .42), [24.08, .102, .13])
    batch.box(p.shell, at(9.45 * side, -5.15, 1.83), [1.65, .27, 3.83])
    for (let i = 0; i < 47; i++) {
      const a = at((i - 23) * .51, 4.80 * side, .39)
      batch.add(p.bulbs[i % p.bulbs.length], new THREE.SphereGeometry(.13, 7, 5).translate(a.x, a.y, a.z))
    }
  }
  // Amber dot-matrix display counts switches triggered by the whole field.
  const display = canvasTexture(512, 88, () => {})
  const count = print(display, true)
  batch.box(p.chrome, at(0, -3.08, .53), [8.21, 1.48, .21])
  batch.add(count, new THREE.PlaneGeometry(8.03, 1.35).translate(center.x, center.y - 3.08, center.z + .65))
  const end = track.sample(track.length)
  batch.box(p.chrome, lifted(end, 1.74), [.17, 1.04, 5.95])
  batch.add(count, new THREE.PlaneGeometry(5.8, .96).rotateY(Math.PI / 2).translate(end.x + .10, end.y + 1.74, end.z))
  const c = display.image.getContext('2d')!
  const total = tiltMachines(track).length
  let last = -1
  return (hits: readonly number[]) => {
    const active = hits.reduce((n, hit) => Number.isFinite(hit) ? n + 1 : n, 0)
    if (active === last) return
    last = active
    c.fillStyle = '#200921'; c.fillRect(0, 0, 512, 88)
    c.fillStyle = '#ffba4c'; c.font = 'bold 52px monospace'; c.textAlign = 'center'
    c.fillText('SWITCHES  ' + String(active).padStart(2, '0') + '/' + total, 256, 62)
    c.fillStyle = '#47121b85'
    for (let i = 0; i < 512; i += 6) c.fillRect(i, 0, 1.7, 88)
    for (let i = 0; i < 88; i += 6) c.fillRect(0, i, 512, 1.7)
    display.needsUpdate = true
  }
}

export function createTiltScenery(track: CourseTrack) {
  const group = new THREE.Group(), batch = new SceneryBatch(.47, { indexed: true }), p = finishes()
  group.name = 'Tilt City'
  playfield(track, batch, p)
  cabinet(track, batch, p)
  const updateScore = scoreboard(track, batch, p)
  const launch = plungers(track, batch, p, group)
  gantry(track, batch, p, false)
  gantry(track, batch, p, true)
  batch.finish(group)
  for (const mesh of group.children) {
    if (mesh instanceof THREE.Mesh && mesh.material.emissiveIntensity > .9) mesh.castShadow = false
  }
  const machines = createTiltMachines(track)
  group.add(machines)
  updateScore([])
  const flash = new THREE.Color(cream)
  return Object.assign(group, {
    setRaceTime(seconds: number) {
      const phase = seconds * 6
      p.bulbs.forEach((lamp, i) => {
        const bright = Math.max(0, Math.cos((phase - i) * Math.PI * 2 / p.bulbs.length)) ** 3
        lamp.emissiveIntensity = .28 + bright * 3.3
        lamp.emissive.set(gold).lerp(flash, bright)
      })
      machines.setRaceTime(seconds)
    },
    updateTilt(events: readonly number[], seconds: number) {
      launch(seconds)
      updateScore(events)
      machines.updateTilt(events, seconds)
    },
  })
}
