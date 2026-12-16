import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ease, type CourseTrack } from './courseGeometry'
import { SceneryBatch, lifted, lowestDeckY, material, woodTexture } from './sceneryKit'
import { beaters, beaterYaw, deckSlope, paddleLift, paddles, pinOffset, rollingPin, tray, traySample } from './courses/breakfastObstacles'
import { addKitchen, tableHeight } from './breakfastKitchen'
import { breakfastPrint, breakfastSign, paddlePrint, shortcutPrint } from './breakfastPrint'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
function finishes() {
  const glass = material('#b6eded', .24, .08), rim = material('#a9edec', .21, .25)
  for (const m of [glass, rim]) {
    m.transparent = true; m.opacity = m === glass ? .09 : .38
    m.depthWrite = false; m.forceSinglePass = true
  }
  return {
    glass, rim, steel: material('#d9e4e6', .22, .74), dark: material('#294346', .3, .48),
    tomato: material('#d63d2a', .27), teal: material('#0d8485', .29),
    cream: material('#fff4d5', .36), gold: material('#f7b320', .27, .31),
  }
}
type Palette = ReturnType<typeof finishes>

function raceway(track: CourseTrack, batch: SceneryBatch, p: Palette) {
  const w = track.halfWidth, decks = breakfastPrint(track)
  const [, toaster, , , , , , , spatula] = track.sections
  // Flare the splash guards at each launcher. Tuck the lower guard under
  // the metal lip where the curved handle passes beneath the shortcut.
  const guard = (s: number) => 1.65
    + .95 * ease(toaster.start, toaster.start + 7, s) * (1 - ease(toaster.end - 8, toaster.end, s))
    + .95 * ease(spatula.start, spatula.start + 8, s) * (1 - ease(tray.start, tray.start + 6, s))
    - .65 * ease(tray.start + 3, tray.start + 7, s) * (1 - ease(tray.end, tray.end + 5, s))
  for (const [i, section] of track.sections.entries()) {
    const { start, end } = section
    const at = (s: number, t: number) => track.sample(s, w * (2 * t - 1))
    batch.surface(decks[i], start, end, at, 2 * w, i === 0 || i === 7 ? 48 : 24)
    batch.surface(p.cream, start, end, (s, t) => lifted(at(s, t), -.42), 2 * w, 12)
    for (const side of [-1, 1]) {
      const edge = (s: number, x: number, y: number) => {
        const a = track.sample(s, side * w)
        return v(a.x + a.rx * x * side, a.y + y, a.z + a.rz * x * side)
      }
      // Rounded diner-counter profile with twin chrome stripes and clear splash guards.
      const fascia = i % 2 ? p.tomato : p.teal
      const strip = (m: THREE.MeshStandardMaterial, x: number, y: number, x2: number, y2: number) =>
        batch.strip(m, start, end, (s, k) => k ? edge(s, x2, y2) : edge(s, x, y), 1)
      strip(p.steel, 0, 0, .17, .025)
      strip(p.steel, .17, .025, .23, -.06)
      strip(fascia, .23, -.06, .23, -.26)
      strip(p.steel, .23, -.26, .23, -.31)
      strip(fascia, .23, -.31, .18, -.42)
      strip(p.dark, .18, -.42, 0, -.42)
      batch.strip(p.glass, start, end, (s, k) => edge(s, .022, k ? guard(s) - .065 : 0), 1)
      batch.strip(p.rim, start, end, (s, k) => edge(s, .022, guard(s) - k * .065), .065)
      for (let s = start + 1.7; s < end - .5; s += 3.4) {
        batch.rod(p.steel, edge(s, .13, -.16), edge(s, .13, .20), .086)
        batch.rod(p.gold, edge(s, .13, .2), edge(s, .13, .26), .08)
      }
    }
  }
  // Cantilever brackets beneath the banked sections, supported on pairs of
  // pedestal feet. The toaster housing doubles as the support for its slots.
  const y = tableHeight(track)
  for (let s = 1; s < track.length; s += 10) {
    if (s >= 31 && s <= 51) continue
    const footY = lowestDeckY(track, s) - .83
    const a = track.sample(s)
    const at = (l: number, h: number) => v(a.x + l * a.rx, h, a.z + l * a.rz)
    batch.rod(p.teal, at(-w, footY), at(w, footY), .19, 10)
    for (const side of [-1, 1]) {
      const l = (w - .57) * side
      const high = track.sample(s, l).y - .27
      batch.rod(p.steel, at(l, y + .12), at(l, high), .17, 10)
      batch.rod(p.teal, at(l, y + .02), at(l, y + .38), .52, 14)
      batch.rod(p.tomato, at(l, footY - .76), at(l, footY + .12), .26, 12)
      batch.rod(p.gold, at(l, footY - .68), at(l, footY - .57), .28, 12)
      batch.rod(p.steel, at(l, footY - 1.8), at(l * .4, footY), .105)
    }
  }
}

function gantry(track: CourseTrack, batch: SceneryBatch, p: Palette, finish: boolean) {
  const s = finish ? track.length - 1 : 0
  const a = track.sample(s), yaw = Math.atan2(a.tx, a.tz)
  const w = track.halfWidth + .38
  const pose = new THREE.Matrix4().makeRotationY(yaw).setPosition(lifted(a, 3.1))
  const face = breakfastSign(finish)
  const bumper = lifted(track.sample(finish ? track.length : 0), .31)
  batch.add(p.teal, new RoundedBoxGeometry(w * 2, 1.5, .30, 2, .12),
    new THREE.Matrix4().makeRotationY(yaw).setPosition(bumper))
  for (const side of [-1, 1]) {
    const point = (height: number) => v(a.x + w * side * a.rx, a.y + height, a.z + w * side * a.rz)
    batch.rod(p.steel, point(-.42), point(3.65), .16, 18)
    batch.rod(p.tomato, point(-.36), point(.63), .215, 16)
    batch.rod(p.gold, point(1.83), point(2.21), .176, 16)
    batch.add(face, new THREE.PlaneGeometry(w * 2, 1.82).rotateY(side < 0 ? Math.PI : 0).translate(0, 0, side * .205), pose)
  }
  batch.add(p.steel, new RoundedBoxGeometry(w * 2 + .54, 2.15, .39, 3, .16), pose)
}

function shortcut(track: CourseTrack, batch: SceneryBatch, p: Palette) {
  const { start, end, halfWidth: w, rail } = tray
  // A polished rim surrounds a translucent insert. Keep the lower route
  // visible where the curved handle tucks under the shortcut at either end.
  const inset = shortcutPrint()
  inset.color.set('#8adbe0')
  inset.transparent = true; inset.opacity = .54; inset.forceSinglePass = true
  batch.surface(inset, start, end, (s, t) => traySample(track, s, w * (2 * t - 1)), w * 2)
  for (const side of [-1, 1]) {
    const at = (s: number, y: number) => lifted(traySample(track, s, side * w), y)
    batch.strip(p.steel, start, end, (s, k) => at(s, k ? .07 : -.10), .17)
    batch.strip(p.glass, start, end, (s, k) => at(s, k ? rail - .08 : .07), rail)
    batch.strip(p.rim, start, end, (s, k) => at(s, rail - .08 * k), .08)
    batch.rod(p.gold, at(start, .07), at(end, .07), .044, 8)
    batch.rod(p.steel, lifted(traySample(track, start, side * w), -.066),
      lifted(traySample(track, start), -.066), .063)
  }
}

function machines(track: CourseTrack, group: THREE.Group, p: Palette) {
  const whisks = beaters.map(b => {
    const rotor = new THREE.Group(), parts = new SceneryBatch()
    const { reach, radius: r, height: h } = b
    rotor.position.copy(track.sample(b.s, b.lateral))
    // The handle sits above the field. Only the two rotating cages reach the road.
    for (const side of [-1, 1]) {
      const x = side * reach
      for (let i = 0; i < 4; i++) {
        const loop = new THREE.CatmullRomCurve3([
          v(0, h, 0), v(r * .86, h * .78, 0), v(r * .87, .18, 0), v(0, .04, 0),
          v(-r * .87, .18, 0), v(-r * .86, h * .78, 0),
        ], true)
        parts.add(p.steel, new THREE.TubeGeometry(loop, 24, .061, 6, true)
          .rotateY(i * Math.PI / 4).translate(x, 0, 0))
      }
      parts.rod(p.steel, v(x, h - .05, 0), v(x, h + .57, 0), .124, 12)
      parts.rod(p.tomato, v(x, h + .01, 0), v(x, h + .32, 0), .24, 16)
      parts.rod(p.gold, v(x, h + .39, 0), v(x, h + .79, 0), .29, 16)
    }
    parts.add(p.tomato, new RoundedBoxGeometry(reach * 2 + .24, .28, .4, 2, .12).translate(0, h + .58, 0))
    parts.rod(p.dark, v(0, h + .49, 0), v(0, h + .91, 0), .39, 24)
    parts.rod(p.steel, v(0, h + .91, 0), v(0, h + 1, 0), .33, 24)
    parts.add(p.tomato, new THREE.SphereGeometry(.275, 16, 8).translate(0, h + .98, 0))
    parts.finish(rotor)
    group.add(rotor)
    return rotor
  })
  const roller = new THREE.Group(), pins = new SceneryBatch()
  const { width, radius, handle } = rollingPin
  const wood = material('#ffe0a6', .53)
  wood.map = woodTexture()
  const r = radius, d = width / 2
  const profile = [[0, -d], [r - .16, -d], [r - .04, .04 - d], [r, .16 - d],
    [r, d - .16], [r - .04, d - .04], [r - .16, d], [0, d]]
  pins.add(wood, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 32).rotateX(Math.PI / 2))
  for (const side of [-1, 1]) {
    const at = (z: number) => v(0, 0, side * (d + z))
    pins.rod(p.tomato, at(-.035), at(handle - .14), .16, 16)
    pins.rod(p.steel, at(-.06), at(.095), .21, 16)
    pins.rod(p.tomato, at(-.37), at(-.30), r + .012, 32)
    pins.rod(p.tomato, at(-.26), at(-.215), r + .012, 32)
    pins.add(p.tomato, new THREE.SphereGeometry(.162, 16, 8).translate(0, 0, side * (d + handle - .15)))
  }
  pins.finish(roller)
  group.add(roller)

  const crust = material('#aa461b', .69)
  const toast = paddlePrint(true), blade = paddlePrint(false)
  const lifts = paddles.map(plate => {
    const { s, lateral, length, width, kind } = plate, bread = kind === 'toaster'
    const a = track.sample(s, lateral)
    const pad = new THREE.Group(), parts = new SceneryBatch()
    pad.rotation.order = 'YXZ'
    pad.rotation.y = -Math.atan2(a.tz, a.tx)
    pad.rotation.z = -Math.atan(deckSlope)
    parts.add(bread ? crust : p.steel, new RoundedBoxGeometry(length, .2, width, 2, .093).translate(0, -.1, 0))
    parts.add(bread ? toast : blade, new THREE.PlaneGeometry(length - .22, width - .22)
      .rotateX(-Math.PI / 2).translate(0, .012, 0))
    parts.finish(pad)
    group.add(pad)
    return { pad, a, plate }
  })
  return (time: number) => {
    whisks.forEach((rotor, i) => { rotor.rotation.y = beaterYaw(beaters[i], time) })
    const at = track.sample(rollingPin.s, pinOffset(time))
    roller.position.set(at.x, at.y + radius, at.z)
    for (const { pad, a, plate } of lifts) {
      // At rest the hidden actuator retracts below the bed. Keep its lid
      // flush with the deck until the upstroke picks it up.
      pad.position.set(a.x, a.y + Math.max(.04, paddleLift(plate, time)), a.z)
    }
  }
}

export function createBreakfastScenery(track: CourseTrack) {
  const group = new THREE.Group(), batch = new SceneryBatch(.38, { indexed: true }), p = finishes()
  group.name = 'Breakfast of Champions'
  raceway(track, batch, p)
  gantry(track, batch, p, false)
  gantry(track, batch, p, true)
  shortcut(track, batch, p)
  const steam = addKitchen(group, batch, track)
  batch.finish(group)
  const drive = machines(track, group, p)
  const setRaceTime = (seconds: number) => {
    steam(seconds)
    drive(seconds)
  }
  setRaceTime(0)
  return Object.assign(group, { setRaceTime })
}
