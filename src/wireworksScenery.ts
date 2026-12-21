import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import type { WireworksTrack } from './courses/wireworks'
import { bobbinLateral, bobbins, liftInlet, receivingDeck, upperLanes } from './courses/wireworks'
import design from './courses/wireworks-layout.json'
import { addWireworksLift, queueDeck } from './wireworksLift'
import { axisY, canvasTexture, lifted, material, SceneryBatch, signBoard, woodTexture } from './sceneryKit'

const paint = ['#f25e37', '#f4aa3c', '#276d77', '#468c8c', '#406583', '#b55742']
const sides = [-1, 1] as const

export function createWireworksScenery(course: CourseTrack) {
  const track = course as WireworksTrack
  const group = new THREE.Group()
  const batch = new SceneryBatch(.32, { indexed: true })
  const zinc = material('#b5c7c7', .23, .84)
  const blued = material('#263d45', .45, .52)
  const frame = material('#37575b', .54, .44)
  const red = material('#c3462e', .52, .36)
  const gold = material('#d99a37', .44, .42)
  const light = material('#ede5ce', .70, .11)
  const rubber = material('#293333', .78)
  const aqua = material('#559c99', .43, .25)
  const slate = material('#668097', .46, .22)
  const sidewall = material('#557477', .51, .48)
  const oak = material('#f4d7aa', .69)
  oak.map = woodTexture()
  const iron = material('#3b4342', .75, .32)
  const foundation = material('#73827c', .79)
  const apron = material('#9ea7a0', .82)
  const grid = material('#86958d', .82)
  const w = track.halfWidth
  const bed = -.94
  const { forkStart, forkEnd, liftStart, liftEnd, upperEnd } = design
  const highWidth = upperLanes.at(-1)! + .75
  const at = (s: number, l = 0, lift = 0) => lifted(track.sample(s, l), lift)
  const deck = (s: number, col: number, lift = 0) => lifted(track.deckPoint(s, col), lift)
  const rail = (s: number, lane: number, side: -1 | 1, angle: number) => lifted(track.railPoint(s, lane, side, angle), 0)
  // Upper pairs bank independently around their own centers. Their support
  // truss follows the grade along the straight line joining those centers.
  const truss = (s: number, l: number, h: number) => {
    const point = at(s, l, h)
    if (s >= liftEnd && s <= upperEnd) point.y = track.sample(s).y + h
    return point
  }

  // The upper triple shares the opening gallery's saddles and arched purlins.
  for (const [start, end, lanes, width] of [[0, receivingDeck, track.laneCount, w], [liftEnd, upperEnd, upperLanes.length, highWidth]]) {
    for (let lane = 0; lane < lanes; lane++) for (const side of sides) {
      batch.surface(zinc, start, end + 1.2, (s, t) => rail(s, lane, side, 2 * Math.PI * t), .56, 16)
      if (start === liftEnd) {
        batch.surface(gold, start, end, (s, t) => track.guardPoint(s, lane, side, 2 * Math.PI * t), .32, 10)
        // Cap the cut ends facing the lift and the exposed ends of the keepers.
        const cap = rail(start, lane, side, 0).addScaledVector(axisY, -design.railRadius)
        batch.add(zinc, new THREE.SphereGeometry(design.railRadius, 12, 8).translate(cap.x, cap.y, cap.z))
        for (const s of [start, end]) {
          const top = track.guardPoint(s, lane, side, 0)
          const bottom = track.guardPoint(s, lane, side, Math.PI)
          const radius = (top.y - bottom.y) / 2
          batch.add(gold, new THREE.SphereGeometry(radius, 10, 6).translate(top.x, top.y - radius, top.z))
        }
      }
    }
    for (let s = start + .35, rib = 0; s < end; s += 2.35, rib++) {
      const left = truss(s, -width, -.31), right = truss(s, width, -.31)
      const center = left.clone().lerp(right, .5)
      center.y -= .9
      for (const side of sides) {
        const rim = side < 0 ? left : right
        const elbow = center.clone().lerp(rim, .65)
        const shelf = rim.clone().addScaledVector(axisY, -.48)
        batch.rod(rib % 3 ? frame : red, rim, shelf, .118)
        batch.rod(rib % 3 ? frame : red, shelf, elbow, .118)
        batch.rod(rib % 3 ? frame : red, elbow, center, .118)
      }
      for (let lane = 0; lane < lanes; lane++) {
        const a = rail(s, lane, -1, Math.PI), b = rail(s, lane, 1, Math.PI)
        const mid = a.clone().lerp(b, .5).addScaledVector(axisY, -.19)
        batch.rod(gold, a, mid, .065)
        batch.rod(gold, mid, b, .065)
        if (start === liftEnd) for (const side of sides) {
          const guard = lifted(track.guardPoint(s, lane, side, Math.PI), 0)
          const elbow = guard.clone()
          elbow.y = mid.y
          batch.rod(frame, guard, elbow, .04)
          batch.rod(frame, elbow, mid, .046)
        }
        const support = mid.clone()
        const t = lanes === track.laneCount ? ((lane + .5) / lanes - .5) * 2 : upperLanes[lane] / width
        support.y = center.y + Math.abs(t) * .42 + t * (right.y - left.y) / 2
        batch.rod(frame, mid, support, .065)
      }
    }
    for (const side of sides) {
      for (const level of [-.54, -.87]) {
        batch.surface(start === liftEnd && level === -.54 ? red : frame, start, end, (s, t) => {
          const p = track.sample(s, side * (width - .28))
          const lateral = Math.sin(t * Math.PI * 2) * .085
          const y = start === liftEnd ? track.sample(s).y : p.y
          return { x: p.x + p.rx * lateral, y: y + level + .085 * Math.cos(t * Math.PI * 2), z: p.z + p.rz * lateral }
        }, .5, 8)
      }
    }
  }

  // Each racing deck shares the exact collision cross-sections. Striped
  // outside lips make the two lines easy to identify from the tower camera.
  const queue = liftInlet
  const polycarbonate = material('#bddddd', .3)
  polycarbonate.transparent = true
  polycarbonate.opacity = .22
  polycarbonate.depthWrite = false
  polycarbonate.forceSinglePass = true
  const rim = polycarbonate.clone()
  rim.color.set('#365e61')
  rim.opacity = .53
  for (const [start, end, finish] of [
    [receivingDeck, forkStart, oak], [forkStart, forkEnd, aqua], [forkEnd, queue, aqua],
    [queue, liftStart, queueDeck(queue, 2 * w)],
    [upperEnd, track.length, bobbinDeck(oak.map.image as HTMLCanvasElement, 2 * w)],
  ] as const) {
    const clearGuard = start >= queue
    if (clearGuard) {
      batch.surface(finish, start, end, (s, t) => at(s, (2 * t - 1) * w), 2 * w, 24)
      const lip = start === upperEnd ? start : end
      batch.strip(blued, -w, w, (l, t) => at(lip, l, -.29 * t), .29)
    }
    for (let col = 0; col < 28; col++) {
      const isWall = col === 0 || col === 27
      if (clearGuard && !isWall) continue
      const mat = isWall ? (clearGuard ? polycarbonate : sidewall) : start === forkStart && col >= 11 && col < 17 ? gold
        : start === forkStart && col < 11 ? slate : finish
      batch.strip(mat, start, end, (s, side) => deck(s, col + side), isWall ? .9 : .45)
    }
    for (const side of sides) {
      const col = side < 0 ? 0 : 28
      const skin = (s: number, depth: number, offset = 0) => {
        const p = track.deckPoint(s, col)
        return new THREE.Vector3(p.x + side * offset * p.rx, p.y + depth, p.z + side * offset * p.rz)
      }
      if (clearGuard) {
        // A clear rolled lip keeps the outside line visible through the rail.
        batch.surface(rim, start, end, (s, t) => skin(s, -.032 + .042 * Math.sin(2 * Math.PI * t),
          .04 + .042 * Math.cos(2 * Math.PI * t)), .26, 8)
      } else {
        batch.strip(blued, start, end, (s, t) => skin(s, t ? .025 : -.09, t ? .01 : .14), .17)
      }
      const base = (s: number) => -track.wallHeight(s)
      batch.strip(frame, start, end, (s, t) => skin(s, t ? (clearGuard ? base(s) + .09 : -.09) : base(s) - .29, .14), 1.08)
      batch.strip(gold, start, end, (s, t) => skin(s, (clearGuard ? base(s) : -.17) - .08 * t, .145), .08)
      batch.strip(blued, start, end, (s, t) => skin(s, base(s) - .29, t ? .14 : -.07), .21)
      if (clearGuard) {
        for (let s = start + .08; s < end; s += 2.55) {
          batch.rod(frame, skin(s, base(s), .08), skin(s, -.02, .08), .049)
        }
      }
    }
  }
  for (let s = receivingDeck + .75; s < forkStart; s += .87) {
    batch.strip(iron, s, s + .018, (d, t) => at(d, t ? w - .025 : -w + .025, .009), 2 * w)
  }

  // Amber bands trace the long bank into the loading queue.
  for (const side of sides) {
    const start = design.sections[6].start
    for (let s = start; s < queue - .7; s += 1.36) {
      batch.surface(gold, s, s + .56, (d, t) => at(d, side * (w - .08 - .33 * t), .017), .33)
    }
  }

  // Painted steel columns and cross-braces support the elevated wire drop and the split.
  for (let s = .5, n = 0; s < track.length; s += 5.1, n++) {
    // Follow both deck undersides at the same physical station. A straight
    // beam between the outer posts would cut through the bank's low inner lip.
    if (s > liftStart - .45 && s < liftEnd + .45) continue
    const high = s > liftEnd && s < upperEnd
    const span = (high ? highWidth : w) - .27
    const lift = s < receivingDeck || high ? -1.04 : -.35
    const beam = s > forkStart && s < forkEnd
      ? [2, 11, 17, 26].map(column => deck(s, column, lift))
      : [truss(s, -span, lift), truss(s, span, lift)]
    for (let i = 1; i < beam.length; i++) batch.rod(frame, beam[i - 1], beam[i], .145)
    for (const [top, next] of [[beam[0], beam[1]], [beam.at(-1)!, beam.at(-2)!]]) {
      const foot = top.clone(); foot.y = bed
      const boltPlate = foot.clone().addScaledVector(axisY, .07)
      batch.box(blued, boltPlate, [.77, .14, .77])
      batch.rod(n % 3 ? frame : red, boltPlate, top, .14, 8)
      for (const delta of [-.235, .235]) {
        const bolt = boltPlate.clone().add(new THREE.Vector3(delta, .12, delta))
        batch.rod(zinc, bolt, bolt.clone().addScaledVector(axisY, .045), .07, 6)
      }
      if (top.y - bed > 1.5) {
        batch.rod(frame, top.clone().addScaledVector(axisY, -1.3), top.clone().lerp(next, .23), .09)
      }
    }
  }

  // A riveted lifting tower on the central island marks the decision point.
  const towerS = (forkStart + forkEnd) * .5
  const crown = deck(towerS, 14)
  const mastBase = crown.clone().addScaledVector(axisY, .09)
  batch.box(blued, mastBase, [1.95, .20, 2.56])
  const corners = [[-.68, -.91], [.68, -.91], [.68, .91], [-.68, .91]]
  for (let i = 0; i < 4; i++) {
    const [x, z] = corners[i], [nx, nz] = corners[(i + 1) % 4]
    const foot = mastBase.clone().add(new THREE.Vector3(x, .09, z))
    const top = mastBase.clone().add(new THREE.Vector3(x * .76, 2.65, z * .76))
    const nextTop = mastBase.clone().add(new THREE.Vector3(nx * .76, 2.65, nz * .76))
    batch.rod(red, foot, top, .097)
    batch.rod(blued, foot, nextTop, .057)
    batch.rod(red, top, nextTop, .095)
  }
  const spindle = mastBase.clone().addScaledVector(axisY, 2.70)
  // Two cable sheaves share a brass axle. The course can be seen through their spokes.
  for (const offset of [-.47, .47]) {
    const hub = spindle.clone().add(new THREE.Vector3(offset, .20, 0))
    const wheel = new THREE.TorusGeometry(.75, .079, 7, 28)
    batch.add(gold, wheel, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(hub))
    for (let n = 0; n < 6; n++) {
      const spoke = n * Math.PI / 3
      batch.rod(frame, hub, hub.clone().add(new THREE.Vector3(0, Math.cos(spoke) * .74, Math.sin(spoke) * .74)), .054)
    }
  }
  batch.rod(zinc, spindle.clone().add(new THREE.Vector3(-.7, .20, 0)), spindle.clone().add(new THREE.Vector3(.7, .20, 0)), .14)

  for (const [s, label] of [[0, 'START'], [track.finishS, 'FINISH']] as const) {
    const p = track.sample(s)
    const height = Math.max(...sides.map(side => at(s, side * w).y)) + 2.30
    const center = new THREE.Vector3(p.x, height, p.z)
    if (label === 'START') center.addScaledVector(new THREE.Vector3(p.tx, 0, p.tz), -.58)
    for (const side of sides) {
      const top = center.clone().add(new THREE.Vector3(p.rx, 0, p.rz).multiplyScalar(side * (w + .19)))
      const foot = top.clone(); foot.y = at(s, side * w).y - .30
      batch.rod(red, foot, top, .105)
      batch.rod(light, top.clone().addScaledVector(axisY, -.33), top.clone().addScaledVector(axisY, -.23), .112)
    }
    signBoard(group, batch, blued, paint, label, label === 'START' ? 'start' : 'finish', center, 2 * w + .34, .56, new THREE.Vector3(p.tx, 0, p.tz))
  }
  for (let i = 0; i < 16; i++) for (let row = 0; row < 2; row++) {
    const l = -w + (i + .5) * w / 8
    const s = track.finishS + (row - .5) * .21
    batch.strip((row + i) % 2 ? blued : light, s - .105, s + .105, (d, t) => at(d, l + (t - .5) * w / 8, .010), .5)
  }
  for (const side of sides) {
    const s = track.length
    const p = at(s, side * w, .48)
    batch.rod(red, p.clone().addScaledVector(axisY, -.42), p.clone().addScaledVector(axisY, .53), .10)
  }
  const tray = track.sample(track.length)
  batch.box(rubber, at(track.length, 0, .48), [.20, 1.05, w * 2 - .06], -Math.atan2(tray.tz, tray.tx))

  // Heavy exhibition plinth, sheet-metal seams and an industrial window wall.
  batch.box(foundation, new THREE.Vector3(-17, bed - .40, -18), [78, .78, 128])
  batch.box(apron, new THREE.Vector3(-17, bed - .035, -18), [77.7, .08, 127.7])
  for (let x = -51; x < 21; x += 5) batch.box(grid, new THREE.Vector3(x, bed + .009, -18), [.016, .016, 127.65])
  for (let z = -77; z < 45; z += 5) batch.box(grid, new THREE.Vector3(-17, bed + .009, z), [77.65, .016, .016])
  batch.box(iron, new THREE.Vector3(0, bed - .93, 0), [260, .20, 220])
  const window = material('#a8c5c5', .52, .12), enamel = material('#85928a', .75, .25)
  // Allow for the portrait camera on the return banks and the finish.
  const backZ = -108
  batch.box(enamel, new THREE.Vector3(1, 8, backZ), [144, 22, .62])
  for (let x = -56; x < 61; x += 10) {
    batch.box(frame, new THREE.Vector3(x, 8, backZ + .43), [8.8, 7.0, .27])
    batch.box(window, new THREE.Vector3(x, 8, backZ + .61), [8.5, 6.7, .13])
    for (let i = -1; i <= 1; i++) batch.box(frame, new THREE.Vector3(x + i * 2.15, 8, backZ + .70), [.11, 6.8, .12])
    batch.box(frame, new THREE.Vector3(x, 8, backZ + .71), [8.57, .13, .12])
    batch.box(frame, new THREE.Vector3(x - 4.65, 8, backZ + .68), [.30, 20, .36])
  }

  // The return wall keeps the bench inside the same high-bay workshop in the
  // elevated establishing shot and in the side view looking across the wires.
  const wallX = -69
  const wallLength = 54 - backZ
  const wallCenter = backZ - .5 + wallLength / 2
  batch.box(enamel, new THREE.Vector3(wallX, 8, wallCenter), [.65, 22, wallLength])
  batch.box(frame, new THREE.Vector3(wallX + .37, .30, wallCenter), [.16, 4.4, wallLength - .1])
  batch.box(frame, new THREE.Vector3(1, .30, backZ + .36), [143.9, 4.4, .16])
  for (let z = backZ + 4; z < 50; z += 11) {
    batch.box(frame, new THREE.Vector3(wallX + .4, 8, z), [.30, 20, .35])
    batch.box(frame, new THREE.Vector3(wallX + .40, 10.0, z + 5.5), [.18, 5.0, 9.6])
    batch.box(window, new THREE.Vector3(wallX + .55, 10.0, z + 5.5), [.14, 4.75, 9.35])
    for (const offset of [-2.35, 0, 2.35]) {
      batch.box(frame, new THREE.Vector3(wallX + .65, 10.0, z + 5.5 + offset), [.10, 4.8, .12])
    }
    batch.box(frame, new THREE.Vector3(wallX + .65, 10, z + 5.5), [.10, .12, 9.42])
    batch.box(blued, new THREE.Vector3(wallX + .62, 4.8, z + 5.5), [.23, 1.5, 3.2])
    for (let row = 0; row < 5; row++) {
      batch.box(sidewall, new THREE.Vector3(wallX + .79, 4.30 + row * .23, z + 5.5), [.15, .12, 2.95])
    }
  }
  for (const [height, radius, color] of [[14.0, .13, gold], [14.65, .20, sidewall]] as const) {
    const elbow = new THREE.Vector3(wallX + .96, height, backZ + 1)
    batch.rod(color, elbow, new THREE.Vector3(66, height, backZ + 1), radius)
    batch.rod(color, elbow, new THREE.Vector3(wallX + .96, height, 52), radius)
    for (let z = backZ + 5; z < 50; z += 8) {
      batch.box(blued, new THREE.Vector3(wallX + .97, height, z), [radius * 2.5, radius * 2.5, .10])
    }
  }

  // Cable bobbins on the shop floor echo the sheaves in the racing exhibit.
  for (const [x, z, scale] of [[-22, -11, 1.0], [-25.2, -10.3, .74], [14, 8, .9], [-23, 2, .84],
    [-48, -23, 1.1], [-46.3, -26, .81], [-35.2, -55, .9], [-33.2, -57, .69], [-10, -67, .78]]) {
    const spool = new THREE.Vector3(x, bed + .14, z)
    const h = 1.55 * scale
    batch.rod(gold, spool, spool.clone().addScaledVector(axisY, .13), 1.46 * scale, 28)
    batch.rod(iron, spool.clone().addScaledVector(axisY, .07), spool.clone().addScaledVector(axisY, h), 1.13 * scale, 28)
    for (let y = .25; y < h - .05; y += .17) batch.rod(zinc, spool.clone().addScaledVector(axisY, y), spool.clone().addScaledVector(axisY, y + .085), 1.14 * scale, 28)
    batch.rod(gold, spool.clone().addScaledVector(axisY, h), spool.clone().addScaledVector(axisY, h + .13), 1.46 * scale, 28)
    batch.rod(blued, spool.clone().addScaledVector(axisY, h + .13), spool.clone().addScaledVector(axisY, h + .22), .29 * scale, 12)
  }
  batch.finish(group)
  return Object.assign(group, { updateLift: addWireworksLift(group, track, bed), setRaceTime: addBobbins(group, track) })
}

// Inlay the drives into one continuous varnished deck. The grain, metal
// guides and fasteners all share the same depth and follow the camber.
function bobbinDeck(grain: HTMLCanvasElement, width: number) {
  const { upperEnd, sections } = design
  const length = sections.at(-1)!.end - upperEnd
  const timber = material('#fff5de', .59)
  const map = canvasTexture(2048, 768, ctx => {
    ctx.scale(2048 / length, 768 / width)
    const plank = width / 8
    for (let i = 0; i < 8; i++) {
      const y = i * plank
      for (let x = -(i * 1.75 % 5); x < length; x += 5) ctx.drawImage(grain, x, y, 5, plank)
      ctx.fillStyle = ['#ffdb9822', '#fffdec29', '#a35e222c'][i % 3]
      ctx.fillRect(0, y, length, plank)
      ctx.fillStyle = '#693f2488'
      ctx.fillRect(0, y, length, .022)
      ctx.fillStyle = '#fff9dda0'
      ctx.fillRect(0, y + .022, length, .017)
    }
    for (const y of [.19, width - .19]) {
      ctx.fillStyle = '#95331b'
      ctx.fillRect(0, y - .055, length, .11)
      for (let x = .4; x < length; x += 2.15) {
        ctx.fillStyle = '#5a3e2e'
        ctx.beginPath(); ctx.arc(x, y, .084, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#f5be5f'
        ctx.beginPath(); ctx.arc(x, y, .059, 0, Math.PI * 2); ctx.fill()
      }
    }
    // Each pair sinks into the wood by 1.2. Show the powered runout
    // between the ends of the wires and the first bobbin's guide.
    for (const lane of upperLanes) {
      const y = width / 2 + lane
      for (const x of [1.53, 2.14, 2.75]) {
        ctx.beginPath()
        ctx.moveTo(x, y - .47); ctx.lineTo(x + .33, y); ctx.lineTo(x, y + .47)
        ctx.lineWidth = .22; ctx.strokeStyle = '#28484c'; ctx.stroke()
        ctx.lineWidth = .075; ctx.strokeStyle = '#ffc24d'; ctx.stroke()
      }
    }
    for (const { s } of bobbins) {
      const x = s - upperEnd
      for (const [size, color] of [[.44, '#483528'], [.39, '#b3bbaf'], [.21, '#29383c']] as const) {
        ctx.fillStyle = color
        ctx.fillRect(x - size / 2, .48, size, width - .96)
      }
      for (const side of sides) for (let i = 0; i < 21; i++) {
        const tick = i % 5 ? .11 : .23
        ctx.fillRect(x + side * .25, width / 2 + (i - 10) * .29, side * tick, .048)
      }
    }
  })
  map.repeat.set(4 / length, 1.6 / width)
  map.offset.x = -upperEnd / length
  timber.map = map
  return timber
}

function addBobbins(group: THREE.Group, track: CourseTrack) {
  const steel = material('#d0dfda', .25, .72), copper = material('#eb8745', .27, .58)
  const core = material('#432816', .5, .3)
  const parts = bobbins.map(({ radius: r, height: h }, i) => {
    const spool = new THREE.Group(), batch = new SceneryBatch()
    const enamel = material(i ? '#226b80' : '#c04124', .3, .29)
    const axis = (y: number) => new THREE.Vector3(0, y, 0)
    batch.rod(enamel, axis(-.17), axis(.14), r, 36)
    batch.rod(core, axis(.13), axis(h - .23), r - .062, 32)
    batch.rod(enamel, axis(h - .25), axis(h - .098), r, 36)
    for (let j = 0; j < 8; j++) {
      const y = .16 + (h - .43) * j / 7
      batch.add(copper, new THREE.TorusGeometry(r - .05, .045, 6, 32).rotateX(Math.PI / 2).translate(0, y, 0))
    }
    batch.add(steel, new THREE.TorusGeometry(.86 * r, .025, 6, 32).rotateX(Math.PI / 2).translate(0, h - .095, 0))
    for (let j = 0; j < 6; j++) {
      const angle = j * Math.PI / 3
      const hole = axis(h - .11).setX(.58 * r * Math.cos(angle)).setZ(.58 * r * Math.sin(angle))
      batch.rod(core, hole, hole.clone().addScaledVector(axisY, .019), .142 * r, 12)
    }
    batch.rod(steel, axis(h - .115), axis(h - .047), .34 * r, 24)
    batch.rod(core, axis(h - .056), axis(h), .20 * r, 6)
    batch.finish(spool)
    group.add(spool)
    return spool
  })
  const setRaceTime = (seconds: number) => {
    for (const [i, bobbin] of bobbins.entries()) {
      const lateral = bobbinLateral(bobbin, seconds)
      const p = track.sample(bobbin.s, lateral)
      parts[i].position.set(p.x, p.y, p.z)
      parts[i].rotation.y = lateral / bobbin.radius
    }
  }
  setRaceTime(0)
  return setRaceTime
}
