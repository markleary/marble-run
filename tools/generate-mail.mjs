import { writeFile } from 'node:fs/promises'

const seed = 0x4d41494c
let state = seed
function phase() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return state * 2 * Math.PI / 0x100000000
}

const line = length => ({ length, curvature: 0 })
const arc = (radius, degrees) => ({ length: radius * Math.abs(degrees) * Math.PI / 180, curvature: Math.sign(degrees) / radius })
const sections = [], runs = []
let length = 0
function section(name, ...pieces) {
  const start = length
  for (const piece of pieces) {
    runs.push(piece)
    length += piece.length
  }
  sections.push({ name, start, end: length })
  return start
}

section('Dispatch Yard', line(20))
const yard = section('Flying Switch', line(63))
section('Semaphore Bend', arc(15, -180))
const crossing = section('Railroad Crossing', line(83))
section('Boiler Curve', arc(15, 180))
const shops = section('Turntable', line(83))
section('Sorting Loop', arc(15, -180))
const junction = section('Express Line', line(22), arc(17, 90), line(10))
const signals = section('Signal Straight', line(52))
const station = section('Baggage Claim', line(31))
section('Platform Sprint', line(18), line(7))

const layout = {
  seed, origin: { x: -41, z: 67, angle: 0 }, laneCount: 6, halfWidth: 4.2,
  startS: 1.1, finishS: length - 7, sections, runs,
  launchTrims: [.1, .08, 0, 0, .08, .1],
  points: { kind: 'points', s: yard + 8, length: 5, width: .24, height: .45, phase: phase(), period: 3.6 },
  train: { kind: 'train', s: crossing + 23, length: 1.38, width: 3.4, height: 1.2, phase: phase(), period: 8, wagonOffset: 3.45 },
  turntable: { kind: 'turntable', s: shops + 21, length: 5.4, width: 5.4, height: .18, phase: phase(), period: 6.5,
    railLength: 5.1, railWidth: .16, gauge: 1.2 },
  express: { entry: junction + 14, merge: signals - 1 },
  suitcases: [0, 1, 2].map(i => ({
    kind: 'suitcase', s: station + 6 + 10 * i, length: .8, width: 1.2, height: .78,
    period: [4.6, 4.1, 3.7][i], phase: phase(), travel: [1.35, 1.7, 1.45][i],
  })),
}
await writeFile(new URL('../src/courses/mail-layout.json', import.meta.url), JSON.stringify(layout, null, 2) + '\n')
