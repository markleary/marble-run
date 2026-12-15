import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ease, type CourseTrack } from './courseGeometry'
import { SceneryBatch, canvasTexture, lifted, material } from './sceneryKit'
import { bumper, flipper, flipperYaw, jackpot, sling, target, targetDropSeconds, tiltMachines } from './courses/tiltObstacles'

const tau = Math.PI * 2
const ink = '#130f38', pink = '#ff286a', pool = '#24e3ee', cream = '#fff3c4', gold = '#ffb345'
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function lamp(color: string, intensity: number) {
  const m = material(color, .24)
  m.emissive.set(color)
  m.emissiveIntensity = intensity
  return m
}

// Screen printed medallion on the bright translucent bumper cap.
function medallion(color: string) {
  return canvasTexture(256, 256, c => {
    c.translate(128, 128)
    for (const [r, fill] of [[128, color], [118, cream], [113, ink], [94, cream], [89, color]] as const) {
      c.fillStyle = fill
      c.beginPath()
      c.arc(0, 0, r, 0, tau)
      c.fill()
    }
    c.fillStyle = cream
    for (let i = 0; i < 20; i++) {
      c.beginPath()
      c.arc(104, 0, 4.5, 0, tau)
      c.fill()
      c.rotate(tau / 20)
    }
    c.beginPath()
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 52 : 88
      c.lineTo(r * Math.cos(i * tau / 16), r * Math.sin(i * tau / 16))
    }
    c.fill()
    c.font = 'italic 900 84px Arial, sans-serif'
    c.textAlign = 'center'
    c.lineWidth = 16
    c.strokeStyle = ink
    c.strokeText('100', -3, 32, 154)
    c.fillText('100', -3, 32, 154)
  })
}

function targetPrint(color: string) {
  return canvasTexture(256, 256, c => {
    c.fillStyle = ink
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = color
    c.fillRect(10, 10, 236, 236)
    for (const y of [0, 70]) {
      c.beginPath()
      c.moveTo(44, y + 38)
      c.lineTo(128, y + 87)
      c.lineTo(212, y + 38)
      c.lineWidth = 46
      c.strokeStyle = ink
      c.stroke()
      c.lineWidth = 26
      c.strokeStyle = cream
      c.stroke()
    }
  })
}

function jackpotPrint() {
  return canvasTexture(768, 192, c => {
    c.fillStyle = '#200a25'
    c.fillRect(0, 0, 768, 192)
    c.textAlign = 'center'
    c.font = '900 148px Arial, sans-serif'
    c.fillStyle = '#ffc745'
    c.shadowColor = '#ff4419'
    c.shadowBlur = 22
    c.fillText('JACKPOT', 384, 147, 696)
    c.shadowBlur = 0
    c.fillStyle = '#47121bbf'
    for (let i = 0; i < 768; i += 8) c.fillRect(i, 0, 2, 192)
    for (let i = 0; i < 192; i += 8) c.fillRect(0, i, 768, 2)
  })
}

// A flat outline in local forward/right coordinates, moulded upwards.
function mould(outline: THREE.Shape, bottom: number, top: number, bevel = 0) {
  return new THREE.ExtrudeGeometry(outline, {
    depth: top - bottom - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 2, curveSegments: 8,
  }).rotateX(-Math.PI / 2).translate(0, bottom + bevel, 0)
}

function jackpotRun(track: CourseTrack, batch: SceneryBatch, chrome: THREE.MeshStandardMaterial) {
  const { start, end, halfWidth } = jackpot
  // Follow the crown right up to its edges. The chase bulbs are recessed in
  // the chrome, so even a marble entering from the side can cross them.
  const arrows = material('#fff9f8', .54)
  arrows.map = canvasTexture(512, 256, c => {
    c.fillStyle = '#411653'
    c.fillRect(0, 0, 512, 256)
    c.strokeStyle = pink
    c.lineWidth = 14
    c.strokeRect(-10, 12, 532, 232)
    for (const x of [32, 152, 272]) {
      c.strokeStyle = x === 32 ? pink : x === 152 ? gold : cream
      c.lineWidth = 46
      c.beginPath()
      c.moveTo(x, 50)
      c.lineTo(x + 118, 128)
      c.lineTo(x, 206)
      c.stroke()
    }
  })
  arrows.map.wrapS = THREE.RepeatWrapping
  const pitch = (end - start) / Math.round((end - start) / 4)
  arrows.map.repeat.set(4 / pitch, 1.6 / (2 * halfWidth))
  arrows.map.offset.x = -start / pitch
  batch.surface(arrows, start, end, (s, t) => lifted(track.sample(s, (2 * t - 1) * halfWidth), .026), 2 * halfWidth, 6)
  const sign = lamp('#ffffff', .93)
  sign.map = sign.emissiveMap = jackpotPrint()
  sign.color.set('#444444')
  sign.roughness = .65
  const frame = lamp(pink, .5)
  const bulbs = Array.from({ length: 4 }, () => lamp(gold, .2))
  for (const side of [-1, 1]) {
    batch.strip(chrome, start, end, (s, edge) => lifted(track.sample(s, side * (halfWidth - .14 + .14 * edge)), .04), .14)
    for (let i = 0; start + .28 + .58 * i < end; i++) {
      const p = lifted(track.sample(start + .28 + .58 * i, side * (halfWidth - .07)), .053)
      batch.add(bulbs[i % 4], new THREE.SphereGeometry(.062, 8, 4).translate(p.x, p.y, p.z))
    }
    // Incline the sign towards the approaching pack and overhead camera.
    const edge = track.sample(start + 3, side * track.halfWidth)
    const at = lifted(edge, 0).addScaledVector(v(edge.rx, 0, edge.rz), side * 1.55)
    const yaw = -Math.atan2(edge.tz, edge.tx) - Math.PI / 2 - side * .21
    const pose = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationX(-.78))
      .setPosition(lifted(at, 1.24))
    batch.rod(chrome, lifted(at, -1.45), lifted(at, 1.20), .085)
    batch.add(chrome, new RoundedBoxGeometry(2.76, .86, .16, 2, .055), pose)
    batch.add(frame, new RoundedBoxGeometry(2.67, .77, .125, 2, .038).translate(0, 0, .052), pose)
    batch.add(sign, new THREE.PlaneGeometry(2.55, .65).translate(0, 0, .125), pose)
  }
  return (time: number) => {
    const step = Math.floor(time * 8) % bulbs.length
    bulbs.forEach((m, i) => { m.emissiveIntensity = step === i ? 3.8 : .14 })
  }
}

function batOutline(r: number) {
  const shape = new THREE.Shape()
  const nose = .86 * r
  shape.moveTo(0, -r)
  shape.lineTo(flipper.length, -nose)
  shape.absarc(flipper.length, 0, nose, -Math.PI / 2, Math.PI / 2, false)
  shape.lineTo(0, r)
  shape.absarc(0, 0, r, Math.PI / 2, 1.5 * Math.PI, false)
  return shape
}

export function createTiltMachines(track: CourseTrack) {
  const group = new THREE.Group()
  group.name = 'Tilt City mechanisms'
  const batch = new SceneryBatch()
  const chrome = material('#d2e5ff', .19, .84), black = material(ink, .48)
  const enamel = material('#fff7db', .26)
  const reds = material('#ed1950', .4)
  const bulbs = lamp(cream, .8)
  const chase = jackpotRun(track, batch, chrome)
  const finishes = [pink, pool, gold].map(color => ({
    color, resin: lamp(color, .22), badge: medallion(color), print: targetPrint(color),
  }))
  const swings: Array<(seconds: number) => void> = []
  const hits: Array<(age: number) => void> = []
  for (const m of tiltMachines(track)) {
    const { color, resin, badge, print } = finishes[m.id % finishes.length]
    const pose = new THREE.Matrix4().makeRotationY(m.yaw).setPosition(m.at.x, m.at.y, m.at.z)
    const strike = lamp(color, .45)
    hits[m.id] = age => { strike.emissiveIntensity = .45 + 5 * (1 - ease(0, .36, age)) }
    if (m.kind === 'bumper') {
      const { radius: r, height: h } = bumper
      // Wide rubber skirt, metal striker, waist, and a bevelled illuminated cap.
      const clearance = track.halfWidth - Math.abs(m.lateral) - .02
      const foot = Math.min(r + .10, clearance), cap = Math.min(r + .06, clearance)
      const tier = (mat: THREE.MeshStandardMaterial, lower: number, upper: number, a: number, b: number) =>
        batch.add(mat, new THREE.CylinderGeometry(upper, lower, b - a, 24).translate(0, (a + b) / 2, 0), pose)
      tier(black, foot, foot, -.10, .08)
      tier(resin, foot - .03, r - .14, .08, .25)
      tier(chrome, r, r, .25, .36)
      tier(black, r, r - .09, .36, .51)
      tier(bulbs, r - .22, r - .22, .51, .72)
      tier(chrome, r - .09, cap, .72, .81)
      tier(strike, cap, cap, .81, h - .11)
      tier(resin, cap, r, h - .11, h)
      const face = material('#ffffff', .58)
      face.map = badge
      batch.add(face, new THREE.CircleGeometry(r - .02, 24).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2)
        .translate(0, h + .009, 0), pose)
      hits[m.id] = age => {
        const flash = 1 - ease(0, .38, age)
        strike.emissiveIntensity = .45 + 6 * flash
        face.emissive.set(color).multiplyScalar(2 * flash)
      }
    } else if (m.kind === 'target') {
      const { width: w, depth: d, height: h } = target
      const pad = new THREE.Group()
      pad.position.copy(m.at)
      pad.rotation.y = m.yaw
      group.add(pad)
      batch.add(chrome, new RoundedBoxGeometry(d + .26, .14, w + .2, 1, .03).translate(0, -.015, 0), pose)
      batch.add(black, new THREE.BoxGeometry(d + .10, .12, w + .08).translate(0, .003, 0), pose)
      const key = new THREE.Mesh(new RoundedBoxGeometry(d, h, w, 2, .06), enamel)
      key.position.y = h / 2 - .05
      key.castShadow = true
      pad.add(key)
      const label = material('#ffffff', .32)
      label.map = print
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(w - .17, h - .23), label)
      plate.rotation.y = -Math.PI / 2
      plate.position.set(-d / 2 - .009, h / 2 - .02, 0)
      pad.add(plate)
      const lit = new THREE.Mesh(new THREE.BoxGeometry(d - .16, .015, w - .22), strike)
      lit.position.y = h - .042
      pad.add(lit)
      hits[m.id] = age => {
        const descent = Number.isFinite(age) ? Math.min(1, Math.max(0, age / targetDropSeconds)) : 0
        strike.emissiveIntensity = descent > 0 ? 4 : .36
        pad.position.y = m.at.y - (h + .12) * descent
        pad.visible = descent < 1
      }
    } else if (m.kind === 'sling') {
      const points = sling.points.map(([x, z]) => new THREE.Vector2(x, -z * m.side))
      const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector2()).multiplyScalar(1 / points.length)
      const triangle = (scale: number) => new THREE.Shape(points.map(p => center.clone().lerp(p, scale)))
      batch.add(black, mould(triangle(.96), -.18, .81, .026), pose)
      batch.add(reds, mould(triangle(1), .25, .55, .032), pose)
      batch.add(chrome, mould(triangle(.91), .77, sling.height, .025), pose)
      batch.add(strike, mould(triangle(.8), sling.height, sling.height + .03), pose)
      batch.add(black, mould(triangle(.57), sling.height + .03, sling.height + .044), pose)
      batch.add(resin, mould(triangle(.42), sling.height + .044, sling.height + .052), pose)
      for (const p of points) {
        const { x, y } = center.clone().lerp(p, .63)
        batch.add(chrome, new THREE.CylinderGeometry(.097, .12, .095, 10).translate(x, sling.height + .048, -y), pose)
        batch.add(bulbs, new THREE.SphereGeometry(.081, 8, 5).translate(x, sling.height + .088, -y), pose)
      }
    } else {
      const bat = new THREE.Group(), parts = new SceneryBatch()
      const { radius: r, height: h, length } = flipper
      bat.position.copy(m.at)
      parts.add(enamel, mould(batOutline(r - .057), .02, h, .044))
      parts.add(reds, mould(batOutline(r - .009), .19, h - .12, .02))
      // Hot-stamped lightning bolt runs from the pivot to the tip of the bat.
      const bolt = new THREE.Shape([[.39, -.11], [2.05, 0], [1.88, -.14],
        [length - .19, .075], [1.54, .025], [1.71, .149]].map(([x, y]) => new THREE.Vector2(x, y)))
      parts.add(reds, mould(bolt, h + .006, h + .013))
      parts.rod(chrome, v(0, h, 0), v(0, h + .074, 0), r * .7, 18)
      parts.rod(strike, v(0, h + .074, 0), v(0, h + .105, 0), r * .48, 16)
      parts.finish(bat)
      group.add(bat)
      swings.push(seconds => { bat.rotation.y = flipperYaw(m, seconds) })
    }
  }
  batch.finish(group)
  const setRaceTime = (seconds: number) => {
    chase(seconds)
    for (const swing of swings) swing(seconds)
  }
  const updateTilt = (events: readonly number[], seconds: number) => {
    hits.forEach((react, id) => react(seconds - (events[id] ?? -Infinity)))
  }
  setRaceTime(0)
  return Object.assign(group, { setRaceTime, updateTilt })
}
