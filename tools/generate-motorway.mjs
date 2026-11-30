import { writeFile } from 'node:fs/promises'

const seed = 0x4d424f58
let state = seed
function random() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return state / 0x100000000
}
const line = length => ({ length, curvature: 0 })
const turn = (radius, side) => ({ length: Math.PI * radius, curvature: side / radius })
const runs = [], sections = []
let length = 0
function section(name, ...pieces) {
  const start = length
  for (const piece of pieces) {
    runs.push(piece)
    length += piece.length
  }
  sections.push({ name, start, end: length })
}

section('Blister Pack Grid', line(24))
section('Service Plaza', line(65))
section('Drum Turn', turn(26, 1))
section('Stunt Launcher', line(78))
section('Cross Traffic', line(80))
section('Redline U-Turn', turn(26, -1))
section('Skyway Jump', line(78))
// Beyond the third rack the two broad lane-change curves offset the
// motorway sideways before it wraps around the tire display.
section('Customs Lane', line(82), { length: 25, curvature: 1 / 33 }, { length: 25, curvature: -1 / 33 })
section('Tire Wall Bend', turn(29, 1))
section('Pit Lane', line(47))
section('Bumper Run', line(30))
section('Finish Gantry', line(16))

const jumps = [3, 6].map((index, i) => {
  const takeoff = sections[index].start + 25
  return {
    name: ['Transporter Leap', 'Double-Decker Gap'][i],
    diveStart: takeoff - 21, rampStart: takeoff - 4.8, takeoff, landing: takeoff + 4.8,
    catchEnd: takeoff + 42, dive: 2.3, rise: 1.5, drop: 2.1,
  }
})
const boosts = jumps.map(jump => ({ start: jump.diveStart, end: jump.rampStart,
  targetSpeed: 12, traction: 4.8 }))
const cars = [
  [4, 7, -.36, 2.05, 7.7, 1], [4, 19, .38, 2.05, 8.3, -1], [4, 31, -.18, 2.13, 7.1, 1],
  [10, 6, 0, 2.04, 5.4, -1], [10, 18, 0, 2.02, 4.9, 1],
].map(([index, offset, center, travel, period, facing]) => ({
  s: sections[index].start + offset, center, travel, period, facing, phase: random() * Math.PI * 2,
  length: index === 4 ? 2.02 : 2.42, width: 1.05, height: .82,
}))

const layout = {
  seed, origin: { x: -24, z: -60, angle: 0 }, laneCount: 6, halfWidth: 4.3,
  startS: 1.1, finishS: length - 7, launchTrims: [.92, .77, .57, .35, .16, .02],
  sections, runs, jumps, boosts, cars,
}
await writeFile(new URL('../src/courses/motorway-layout.json', import.meta.url), JSON.stringify(layout, null, 2) + '\n')
