import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import { motorwayBoosts, motorwayCars, motorwayCarPose, motorwayDeckSpans, motorwayJumps, motorwayJumpShield } from './courses/motorway'
import { addMotorwaySignals } from './motorwaySignals'
import { createMotorPool } from './motorwayCars'
import { addStuntHauler } from './motorwayHaulers'
import { addMotorwayTown, motorwayColors } from './motorwayTown'
import { SceneryBatch, axisY, canvasTexture, lifted, material, type Material } from './sceneryKit'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const edgeClip = { first: 2.4, spacing: 7.6, length: .5 }

/** An oblique display stand shows each vehicle broadside beneath the flight. */
export function motorwayStuntVehicle(track: CourseTrack, jump: typeof motorwayJumps[number]) {
  const p = track.sample((jump.takeoff + jump.landing) * .5), side = p.rz < 0 ? -1 : 1
  const deckY = Math.min(track.sample(jump.takeoff).y, track.sample(jump.landing).y)
  const baseY = deckY - (jump === motorwayJumps[0] ? 2.72 : 3.34)
  const yaw = Math.atan2(-.78 * p.tx + side * .63 * p.rx, -.78 * p.tz + side * .63 * p.rz)
  const point = (x: number, z: number, y: number) => v(p.x + side * 3.85 * p.rx + x * Math.cos(yaw) + z * Math.sin(yaw),
    baseY + y, p.z + side * 3.85 * p.rz - x * Math.sin(yaw) + z * Math.cos(yaw))
  return { point, yaw, baseY }
}

function gantryPlate(finish: boolean) {
  const label = material('#ffffff', .48)
  label.map = canvasTexture(1024, 176, c => {
    c.fillStyle = '#18395c'; c.fillRect(0, 0, 1024, 176)
    c.fillStyle = '#e04628'; c.fillRect(0, 153, 1024, 23)
    c.fillStyle = '#ffd05c'; c.fillRect(0, 155, 1024, 6)
    // A cream die-cut surround and a red inset evoke a printed toy car carton.
    c.lineJoin = 'round'; c.lineWidth = 21; c.strokeStyle = '#fff0c8'
    c.fillStyle = '#c53729'; c.beginPath(); c.roundRect(26, 29, 361, 96, 44); c.stroke(); c.fill()
    c.fillStyle = '#fff4d9'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'italic 900 63px Arial, sans-serif'; c.fillText('MATCHBOX', 204, 81, 321)
    c.font = 'italic 900 77px Arial, sans-serif'
    c.fillText(finish ? 'FINISH' : 'MOTORWAY', 657, 82, 464)
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
      if ((row + col) % 2 === 0) c.fillRect(916 + col * 26, 40 + row * 26, 26, 26)
    }
  })
  return label
}

/** One repeating length of orange plastic, with a molded join and painted edge lines. */
function motorwayDeckFinish(width: number) {
  const finish = material('#ffffff', .32)
  const size = 512
  const map = canvasTexture(size, size, ctx => {
    const plastic = ctx.createLinearGradient(0, 0, 0, size)
    plastic.addColorStop(0, '#d74b12'); plastic.addColorStop(.08, '#ff711d')
    plastic.addColorStop(.5, '#ff7925')
    plastic.addColorStop(.92, '#ff711d'); plastic.addColorStop(1, '#d74b12')
    ctx.fillStyle = plastic; ctx.fillRect(0, 0, size, size)
    // The join crosses the track at the middle of each blue edge clip.
    const joint = (edgeClip.first + edgeClip.length / 2) / edgeClip.spacing * size
    ctx.fillStyle = '#c64b11'; ctx.fillRect(joint - 2, 0, 3, size)
    ctx.fillStyle = '#ffa054'; ctx.fillRect(joint + 1, 0, 1.5, size)
    for (const y of [30, size - 30]) for (const x of [joint - 8, joint + 8]) {
      ctx.strokeStyle = '#de5817'; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(x, y, 3, 0, 2 * Math.PI); ctx.stroke()
    }
    const inset = .22 / width * size, stripe = .064 / width * size
    ctx.fillStyle = '#fff1ce'
    ctx.fillRect(0, inset, size, stripe)
    ctx.fillRect(0, size - inset - stripe, size, stripe)
  })
  // SceneryBatch maps four track units along U and 1.6 across V.
  map.wrapS = THREE.RepeatWrapping
  map.repeat.set(4 / edgeClip.spacing, 1.6 / width)
  finish.map = map
  return finish
}

export function createMotorwayScenery(track: CourseTrack) {
  const group = new THREE.Group(), batch = new SceneryBatch(.44, { indexed: true })
  const glassBatch = new SceneryBatch(.65, { indexed: true })
  group.name = 'Matchbox Motorway'
  const c = motorwayColors(), pool = createMotorPool(), floor = addMotorwayTown(group, batch, track, pool, c)
  const w = track.halfWidth, at = (s: number, l = 0, h = 0) => lifted(track.sample(s, l), h)
  const strip = (m: Material, a: number, b: number, left: number, right: number, h: number, bands = 1, origin = 0) =>
    batch.surface(m, a - origin, b - origin, (s, t) => at(origin + s, left + t * (right - left), h), Math.abs(right - left), bands)
  const clear = material('#abc9d6', .39, .01)
  clear.transparent = true; clear.opacity = .095; clear.depthWrite = false; clear.forceSinglePass = true
  const shaded = material('#e85d18', .48)
  const chrome = c.aluminum
  const deckFinish = motorwayDeckFinish(2 * w)
  for (const { start, end } of motorwayDeckSpans) {
    // Sample the launch troughs at their full resolution. The open plastics
    // only need to describe the curvature, banking and molded outer channels.
    const gridEnd = Math.min(track.sections[0].end, end)
    if (start < gridEnd) {
      strip(deckFinish, start, gridEnd, -w, w, 0, track.laneCount * 8, start)
      strip(shaded, start, gridEnd, -w, w, -.25, track.laneCount * 8)
    }
    strip(deckFinish, Math.max(start, gridEnd), end, -w, w, 0, 20, start)
    strip(shaded, Math.max(start, gridEnd), end, -w, w, -.25, 14)
    for (const side of [-1, 1]) {
      const edge = (s: number, l: number, h: number) => {
        const p = track.sample(s, side * w)
        return v(p.x + p.rx * l * side, p.y + h, p.z + p.rz * l * side)
      }
      batch.strip(shaded, start, end, (s, k) => edge(s, .025, k ? .29 : -.25), .54)
      batch.strip(c.orange, start, end, (s, k) => edge(s, k ? .10 : -.045, .29), .145)
      batch.strip(c.amber, start, end, (s, k) => edge(s, -.025, k ? .29 : .12), .17)
      glassBatch.strip(clear, start, end, (s, k) => edge(s, .015, k ? track.wallHeight(s) : .29), 1)
      glassBatch.strip(clear, start, end, (s, k) => edge(s, k ? -.028 : .032, track.wallHeight(s)), .06)
      for (let s = start + edgeClip.first; s + edgeClip.length + .05 < end; s += edgeClip.spacing) {
        batch.strip(c.blue, s, s + edgeClip.length, (d, k) => edge(d, .13, k ? .315 : -.37), .685)
        batch.strip(c.blue, s, s + edgeClip.length, (d, k) => edge(d, k ? -.075 : .15, .317), .225)
        batch.strip(c.ivory, s + .13, s + .36, (d, k) => edge(d, .139, k ? -.04 : -.15), .11)
      }
    }
  }
  for (let i = 1; i < track.laneCount; i++) {
    const l = -w + i * track.laneWidth
    strip(c.amber, 0, track.sections[0].end, l - .05, l + .05, .012)
  }
  // Close the molded troughs at the back of the starting grid.
  batch.surface(shaded, 0, 1, (t, across) => at(0, w * (2 * across - 1), -.25 * t),
    2 * w, track.laneCount * 8)
  for (const [s, finish] of [[.08, false], [track.finishS + .18, true]] as const) {
    const p = track.sample(s), yaw = Math.atan2(p.tx, p.tz)
    const center = at(s); center.y = Math.max(at(s, w).y, at(s, -w).y) + 2.53
    for (const side of [-1, 1]) {
      const low = at(s, side * (w + .24), -.36), high = low.clone(); high.y = center.y
      batch.box(c.blue, high.clone().lerp(low, .5), [.41, high.y - low.y, .54], yaw)
      batch.box(c.red, low, [.82, .52, .94], yaw)
    }
    batch.box(c.red, center, [2 * w + .90, 1.54, .38], yaw)
    const face = gantryPlate(finish)
    for (const dir of [-1, 1]) {
      const pos = center.clone().add(v(p.tx * dir * .20, 0, p.tz * dir * .20))
      const transform = new THREE.Matrix4().makeRotationY(yaw + (dir < 0 ? Math.PI : 0)).setPosition(pos)
      batch.add(face, new THREE.PlaneGeometry(2 * w + .79, 1.43), transform)
    }
  }
  for (let col = 0; col < 18; col++) for (let row = 0; row < 2; row++) {
    const s = track.finishS + row * .27
    strip((col + row) % 2 ? c.ivory : c.tire, s, s + .27, -w + col * w / 9, -w + (col + 1) * w / 9, .018)
  }
  const end = track.sample(track.length)
  batch.box(c.red, lifted(end, .39), [2 * w + .16, .81, .30], Math.atan2(end.tx, end.tz))

  // A level crosshead sits under the lowest trough across its whole footprint.
  // The launch grid slopes both across its lanes and along the first straight.
  const crosshead = (s: number, height: number, depth: number) => {
    const p = track.sample(s)
    let surfaceY = Infinity
    for (const offset of [-depth / 2, 0, depth / 2]) {
      for (let band = 0; band <= track.laneCount * 8; band++) {
        const lateral = -w + track.laneWidth * band / 8
        surfaceY = Math.min(surfaceY, track.sample(s + offset, lateral).y)
      }
    }
    const center = v(p.x, surfaceY - .23 - height / 2, p.z)
    batch.box(c.blue, center, [2 * w + .33, height, depth], Math.atan2(p.tx, p.tz))
    return center.y
  }
  crosshead(.14, .57, .28)

  // Molded plastic piers and the cross-braces of a build-up playset.
  for (let s = 1; s < track.length; s += 11.5) {
    if (motorwayJumps.some(j => s > j.takeoff - .3 && s < j.landing + .4)) continue
    const p = track.sample(s), yaw = Math.atan2(p.tx, p.tz)
    const soffit = crosshead(s, .41, .48)
    const feet = [-1, 1].map(side => v(p.x + side * w * .78 * p.rx, floor + .06, p.z + side * w * .78 * p.rz))
    const crowns = feet.map(foot => v(foot.x, soffit, foot.z))
    for (const [i, low] of feet.entries()) {
      const high = crowns[i], h = high.y - low.y
      batch.box(c.blue, low.clone().lerp(high, .5), [.60, h, .74], yaw)
      batch.box(c.red, low, [1.42, .38, 1.53], yaw)
      for (let y = 4.5; y < h - .8; y += 5.2) {
        batch.box(c.navy, v(low.x, low.y + y, low.z), [.70, .26, .84], yaw)
        if (!i) {
          const cross = v(feet[1].x, low.y + y, feet[1].z)
          batch.rod(c.blue, v(low.x, low.y + y - 4.3, low.z), cross, .19, 4)
          batch.rod(c.blue, v(low.x, low.y + y, low.z), cross, .17, 4)
        }
      }
    }
  }
  // Red-and-ivory kerbs mark each apex. The Tire Wall's infield uses
  // short stacks of real toy tires where the bank meets the tabletop display.
  for (const [turn, inside] of [[2, 1], [5, -1], [8, 1]] as const) {
    const { start, end } = track.sections[turn]
    const apex = (start + end) / 2
    for (let s = apex - 13, i = 0; s < apex + 13; s += 1.08, i++) {
      strip(i % 2 ? c.red : c.ivory, s, Math.min(apex + 13, s + 1.08),
        inside * (w - .32), inside * (w - .79), .024, 4)
      if (turn !== 8 || i % 2) continue
      const stack = at(s, inside * (w + .56), -.21)
      for (let k = 0; k < 2; k++) {
        const lo = stack.clone().addScaledVector(axisY, k * .26)
        batch.rod(c.tire, lo, lo.clone().addScaledVector(axisY, .23), .60, 16)
      }
      const hub = stack.clone().addScaledVector(axisY, .49)
      batch.rod(c.navy, hub, hub.clone().addScaledVector(axisY, .014), .32, 12)
    }
    // A collector's car on a ribbed tire-shaped plinth sits on the inside of
    // each hairpin. The large casting is visible from the outer rail.
    const p = track.sample(apex, inside * w)
    const center = v(p.x + p.rx * inside * 5.6, p.y - .16, p.z + p.rz * inside * 5.6)
    const low = center.clone(); low.y = floor
    batch.rod(c.blue, low, center, 1.38, 12)
    for (let j = 0; j < 3; j++) {
      const y = -.95 + j * .34
      batch.rod(c.tire, center.clone().addScaledVector(axisY, y), center.clone().addScaledVector(axisY, y + .30), 3.60, 48)
    }
    batch.rod(chrome, center, center.clone().addScaledVector(axisY, .13), 3.35, 48)
    batch.rod(c.navy, center.clone().addScaledVector(axisY, .13), center.clone().addScaledVector(axisY, .18), 3.03, 48)
    pool.park(batch, center.clone().addScaledVector(axisY, .19), Math.atan2(p.tx, p.tz) - inside * .24,
      turn === 2 ? 0 : turn === 5 ? 2 : 3, 5.24)
  }
  // The booster is a navy rubber belt with swept yellow tread and paired
  // red motor housings. The chevrons point along the actual force field.
  for (const boost of motorwayBoosts) {
    strip(c.navy, boost.start, boost.end, -w + .31, w - .31, .018, 18)
    for (let s = boost.start + .44; s < boost.end - 1.4; s += 2.55) {
      for (const side of [-1, 1]) {
        batch.surface(c.amber, s, s + .41, (d, t) => at(d + 1.10 * (1 - t), side * t * (w - .76), .039), w, 12)
      }
    }
    const motor = (boost.start + boost.end) / 2
    for (const side of [-1, 1]) {
      const low = at(motor, side * (w + .78), -.52), high = low.clone().addScaledVector(axisY, 1.0)
      batch.rod(c.red, low, high, .79, 20); batch.rod(c.navy, high, high.clone().addScaledVector(axisY, .10), .67, 20)
      const rotor = new THREE.CylinderGeometry(.37, .37, .085, 12)
      batch.add(chrome, rotor, new THREE.Matrix4().makeTranslation(high.x, high.y + .15, high.z))
    }
  }

  for (const [index, jump] of motorwayJumps.entries()) {
    for (const side of [-1, 1]) {
      const [lip, top, catchAt, catchTop] = motorwayJumpShield(track, jump, side).map(p => lifted(p, 0))
      glassBatch.strip(clear, 0, 1, (u, k) => k ? top.clone().lerp(catchTop, u) : lip.clone().lerp(catchAt, u), 1)
      glassBatch.rod(clear, top, catchTop, .025, 6)
      for (const [s, b] of [[jump.takeoff, top], [jump.catchEnd, catchTop]] as const) {
        // The physical shields extend below the deck. Posts start in the molded rim.
        batch.rod(c.blue, at(s, side * w, -.15), b, .037, 6)
      }
      for (let i = 0; i < 4; i++) {
        const s = jump.takeoff - 1.1 - .67 * i
        strip(c.ivory, s, s + .26, side * (w - .36), side * (w - 1.35 + i * .16), .025)
      }
    }
    strip(c.red, jump.takeoff - .26, jump.takeoff, -w, w, .02, 24)
    strip(c.amber, jump.landing, jump.landing + .32, -w, w, .02, 24)
    // The jumps clear two different toy vehicles. A transporter carries
    // two castings under the first lip; a double-decker waits under the second.
    const { point: pos, yaw, baseY } = motorwayStuntVehicle(track, jump)
    const box = (m: Material, along: number, across: number, h: number, wid: number, len: number, ht: number) =>
      batch.box(m, pos(along, across, h), [wid, ht, len], yaw)
    box(c.asphalt, 0, 0, -.13, 2.75, 11.30, .26)
    // End the pillars inside the platform so their tops never show through the asphalt.
    const pillarTop = baseY - .13
    for (const a of [-4.7, 4.7]) {
      const pillar = pos(0, a, 0); pillar.y = (pillarTop + floor) / 2
      batch.box(c.navy, pillar, [1.1, Math.max(.1, pillarTop - floor), 1.6], yaw)
    }
    addStuntHauler(batch, pos, yaw, index === 1, c, pool)
  }
  // White stop bars and an inset guide slot identify streets with live traffic.
  const updateSignal = addMotorwaySignals(group, batch, track, c)
  const traffic = motorwayCars.map((car, i) => {
    const { s } = car
    strip(c.asphalt, s - .97, s + .97, -w + .02, w - .02, .014, 16)
    strip(c.tire, s - .042, s + .042, -w + .32, w - .32, .023, 16)
    for (const side of [-1, 1]) {
      strip(c.ivory, s + side * .76, s + side * .76 + .074, -w + .05, w - .05, .024, 16)
    }
    const body = pool.moving(i, car.length, car.width, car.height)
    // Each crossing is a uniformly pitched straight. Roll the casting about
    // the axle contact plane to plant both sides on the sloping asphalt.
    const up = track.sample(s - car.width / 2, car.center)
    const down = track.sample(s + car.width / 2, car.center)
    body.rotation.order = 'YXZ'
    body.rotation.z = Math.atan2(car.facing * (down.y - up.y), car.width)
    group.add(body)
    return body
  })
  batch.finish(group)
  const guards = new THREE.Group(); glassBatch.finish(guards)
  for (const mesh of guards.children) { mesh.castShadow = false; mesh.receiveShadow = false }
  group.add(guards)
  const setRaceTime = (seconds: number) => {
    for (const [i, car] of motorwayCars.entries()) {
      const p = motorwayCarPose(track, car, seconds)
      traffic[i].position.set(p.x, p.y + .018, p.z); traffic[i].rotation.y = p.yaw
      updateSignal(i, p.lateral, seconds)
    }
  }
  setRaceTime(0)
  return Object.assign(group, { setRaceTime })
}
