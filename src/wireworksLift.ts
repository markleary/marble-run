import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import { upperLanes } from './courses/wireworks'
import design from './courses/wireworks-layout.json'
import { canvasTexture, material, SceneryBatch } from './sceneryKit'
import { addLiftBarrier } from './wireworksBarrier'
import { addSpringDrive } from './wireworksSpring'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Paint the waiting circles, queue dividers and tread onto the same surface. */
export function queueDeck(start: number, width: number) {
  const length = design.liftStart - start
  const deck = material('#ffffff', .55, .21)
  const map = canvasTexture(768, 1024, ctx => {
    ctx.scale(768 / length, 1024 / width)
    ctx.fillStyle = '#345957'
    ctx.fillRect(0, 0, length, width)
    for (const lane of upperLanes) {
      ctx.save()
      ctx.translate(0, width / 2 + lane)
      ctx.fillStyle = '#e9ad40'
      ctx.fillRect(0, -.7, length, 1.4)
      ctx.fillStyle = '#263d45'
      ctx.fillRect(0, -.63, length, 1.26)
      ctx.fillStyle = '#344a51'
      for (let x = 0; x < length; x += .106) ctx.fillRect(x, -.63, .025, 1.26)
      ctx.strokeStyle = '#fff3cc'
      ctx.lineWidth = .088
      for (let x = .5; x < length - 2.6; x += .84) {
        ctx.beginPath()
        ctx.moveTo(x - .22, -.35); ctx.lineTo(x + .06, 0); ctx.lineTo(x - .22, .35)
        ctx.stroke()
      }
      ctx.lineWidth = .06
      for (const gap of [.85, 1.95]) {
        ctx.beginPath(); ctx.arc(length - gap, 0, .45, 0, Math.PI * 2); ctx.stroke()
      }
      ctx.restore()
    }
    ctx.fillStyle = '#f1ba4b'
    ctx.fillRect(length - .325, .1, .09, width - .2)
    ctx.fillStyle = '#0e1e24'
    ctx.fillRect(length - .235, width / 2 - 3, .235, 6)
  })
  map.repeat.set(4 / length, 1.6 / width)
  map.offset.x = -start / length
  deck.map = map
  return deck
}

function liftPlate() {
  const plate = material('#ffffff', .53, .18)
  plate.map = canvasTexture(1024, 96, ctx => {
    ctx.fillStyle = '#122b33'
    ctx.fillRect(0, 0, 1024, 96)
    ctx.fillStyle = '#ffbd41'
    for (const edge of [0, 738]) {
      for (let i = 0; i < 5; i++) {
        const x = edge + i * 59
        ctx.beginPath()
        ctx.moveTo(x, 88); ctx.lineTo(x + 25, 88)
        ctx.lineTo(x + 50, 8); ctx.lineTo(x + 25, 8)
        ctx.fill()
      }
    }
    ctx.font = '900 72px Arial, sans-serif'
    ctx.fillStyle = '#fff4d3'
    ctx.textAlign = 'center'
    ctx.fillText('MAX  3', 512, 74)
  })
  return plate
}

/** Local X follows the queue, Y follows the two guide columns and Z spans the three pockets. */
export function addWireworksLift(group: THREE.Group, track: CourseTrack, bed: number) {
  const { liftStart, liftEnd, liftRise } = design
  const origin = track.sample(liftStart)
  const base = bed - origin.y, length = liftEnd - liftStart, center = length / 2
  const tower = new THREE.Group(), platform = new THREE.Group(), ballast = new THREE.Group()
  tower.position.set(origin.x, origin.y, origin.z)
  tower.rotation.y = -Math.atan2(origin.tz, origin.tx)
  tower.add(platform, ballast)
  group.add(tower)
  const updateBarrier = addLiftBarrier(tower)
  const fixed = new SceneryBatch(), car = new SceneryBatch(), weights = new SceneryBatch()
  const steel = material('#bfd9da', .26, .72), oil = material('#1a3037', .46, .36)
  const enamel = material('#23646b', .37, .28), red = material('#d44524', .42, .29)
  const brass = material('#f5b43c', .29, .47), cream = material('#fff1ca', .52, .16)
  const { arrows, wind } = addSpringDrive(platform, center, { oil, enamel, brass, steel, red })
  const signal = material('#ffffff', .3)
  signal.emissiveIntensity = .75

  // The car has an open front at both landings. Recessed runners and three
  // brass rings line up with the transfer seats in the simulation.
  // Leave room for the projecting amber collars on the entrance bar.
  const front = .04
  car.box(red, v(center + front / 2, -.33, 0), [length - front - .04, .58, 6.16])
  car.box(oil, v(center + front / 2, -.072, 0), [length - front - .025, .122, 6.12])
  for (const lane of upperLanes) {
    car.box(enamel, v(center + front / 2, -.015, lane), [length - front - .03, .03, 1.46])
    car.add(brass, new THREE.TorusGeometry(.47, .043, 6, 32),
      new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(center, -.01, lane))
    for (const sign of [-1, 1]) {
      car.rod(steel, v(front + .035, .002, lane + sign * .67), v(length - .035, .002, lane + sign * .67), .055)
      for (const x of [.44, .85, length - .85, length - .44]) {
        car.rod(arrows, v(x - .13, .011, lane + sign * .28), v(x + .075, .011, lane), .031, 5)
      }
    }
  }
  car.add(liftPlate(), new THREE.PlaneGeometry(5.53, .48),
    new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(front + .003, -.34, 0))
  const axleY = liftRise + 1.45, radius = .59
  const pulleys: THREE.Group[] = []
  // Both ends of each cable ride over one sheave. Scaling the two straight
  // lengths in opposite directions keeps the counterweight under tension.
  const up = new THREE.Group(), down = new THREE.Group()
  tower.add(up, down)
  const cables = [up, down].map(() => new SceneryBatch())
  for (const side of [-1, 1]) {
    const z = side * 3.36
    fixed.box(oil, v(center, base + .12, z), [2.35, .23, 1.08])
    fixed.box(red, v(center, base + .27, z), [2.08, .10, .94])
    // The two landing lights stay visible with the car in either position.
    fixed.box(oil, v(-.35, .046, z), [.56, .106, .58])
    fixed.rod(brass, v(-.35, .087, z), v(-.35, .14, z), .212, 16)
    fixed.add(signal, new THREE.SphereGeometry(.158, 16, 8).scale(1, .65, 1).translate(-.35, .14, z))
    // Slim upright guide, with brass scale divisions at each floor.
    const mast = side * 3.91
    fixed.box(enamel, v(center, (axleY + base) / 2, mast), [.54, axleY - base, .25])
    for (const shift of [-.285, .285]) {
      fixed.box(oil, v(center + shift, (axleY + base) / 2, mast), [.08, axleY - base + .1, .34])
    }
    for (let i = 0; i <= 18; i++) {
      fixed.box(i % 3 ? cream : brass, v(center - .34, liftRise * i / 18, mast), [.04, .055, i % 3 ? .14 : .29])
    }
    fixed.rod(steel, v(center, base + .20, z), v(center, liftRise + .51, z), .095, 12)
    fixed.rod(oil, v(center, liftRise + .48, z), v(center, liftRise + .48, mast), .116)
    fixed.rod(oil, v(center, axleY, z - side * .16), v(center, axleY, mast), .19, 12)
    fixed.box(enamel, v(center, axleY, mast), [.82, .76, .38])
    fixed.add(oil, new THREE.TorusGeometry(radius, .041, 8, 20, Math.PI).translate(center, axleY, z))
    const wheel = new THREE.Group(), spokes = new SceneryBatch()
    tower.add(wheel)
    pulleys.push(wheel)
    wheel.position.set(center, axleY, z)
    for (const face of [-1, 1]) {
      spokes.add(brass, new THREE.TorusGeometry(radius, .068, 8, 32).translate(0, 0, face * .061))
    }
    for (let n = 0; n < 8; n++) {
      const a = n * Math.PI / 4
      spokes.rod(red, v(0, 0, 0), v(Math.cos(a) * radius, Math.sin(a) * radius, 0), .065)
    }
    spokes.rod(brass, v(0, 0, -.185), v(0, 0, .185), .156, 20)
    spokes.finish(wheel)

    car.box(enamel, v(center, -.12, side * 2.94), [length - .15, .49, .40])
    car.box(brass, v(center, .114, side * 2.94), [length - .22, .056, .35])
    car.box(oil, v(center - .3, -.22, side * 3.15), [1.12, .47, .69])
    car.rod(red, v(center, -.50, z), v(center, .26, z), .18, 12)
    car.rod(brass, v(center - radius, -.08, z), v(center - radius, .25, z), .13, 12)
    for (const x of [.4, length - .4]) {
      car.rod(steel, v(x, .11, side * 2.94), v(x, .18, side * 2.94), .092, 6)
    }
    for (const [i, x] of [center - radius, center + radius].entries()) {
      cables[i].rod(oil, v(x, -1, z), v(x, 0, z), .041)
    }
    weights.box(oil, v(center + radius, .06, z), [.49, .92, .39])
    for (const y of [-.20, .06, .32]) {
      weights.box(brass, v(center + radius, y, z), [.50, .13, .40])
    }
  }
  fixed.finish(tower)
  weights.finish(ballast)
  car.finish(platform)
  up.position.y = down.position.y = axleY
  cables[0].finish(up)
  cables[1].finish(down)
  const updateLift = (fraction: number, charge: number, barrier: number) => {
    updateBarrier(barrier)
    wind(charge)
    platform.position.y = liftRise * fraction
    signal.color.set(barrier === 0 && fraction === 0 ? '#48fd9c' : '#ff552b')
    signal.emissive.copy(signal.color)
    ballast.position.y = liftRise - platform.position.y
    up.scale.y = axleY - platform.position.y - .23
    down.scale.y = axleY - ballast.position.y - .5
    for (const pulley of pulleys) pulley.rotation.z = -platform.position.y / radius
  }
  updateLift(0, 0, 0)
  return updateLift
}
