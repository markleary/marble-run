import { writeFile } from 'node:fs/promises'

const seed = 0x2077ca8
let state = seed
function phase() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return state / 0x100000000 * Math.PI * 2
}
const line = length => ({ length, curvature: 0 })
const arc = (r, degrees) => ({ length: Math.abs(degrees) * Math.PI / 180 * r, curvature: Math.sign(degrees) / r })
const runs = [], sections = []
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

// Two pairs of reverse curves step the skyway around the towers. The long
// straights inside each terminal keep the whole rack on a constant grade.
section('Skyline Grid', line(19))
const boulevard = section('Pulse Boulevard', line(46))
section('Neon Narrows', arc(25, -54), arc(25, 54))
section('Upper Terminal', line(52))
const slalom = section('Skycab Slalom', line(60))
section('Reactor Loop', arc(27, 180))
section('Arc Station', line(52))
const tunnel = section('Wind Tunnel', line(69))
section('Circuit Switchbacks', arc(24, -48), arc(24, 48))
section('Data Exchange', line(50))
const rush = section('Rush Hour', line(61))
section('Satellite Bend', arc(26, -180))
section('Lower Terminal', line(49))
const overdrive = section('Overdrive', line(49))
section('Dawn Sprint', line(25))

const skyCabs = [
  [slalom + 9, 5.9], [slalom + 27, 5.1], [slalom + 45, 6.2],
  [rush + 10, 5.3], [rush + 45, 4.9],
].map(([s, period]) => ({
  s, period, phase: phase(), length: 2.6, width: 1.36, height: .93, travel: 2.36, drift: 1.5,
}))
const pulseLanes = [
  [boulevard + 3, 10, 4.7], [boulevard + 24, 10, 3.7],
  [tunnel + 13, 9, 4.6], [tunnel + 35, 9, 4.2], [tunnel + 52, 8, 3.7],
  [rush + 20, 12, 4.1],
  [overdrive + 1, 11, 5.6], [overdrive + 19, 9, 4.3], [overdrive + 35, 10, 3.6],
].map(([start, length, period]) => ({ start, end: start + length, period, phase: phase() }))
const sideJets = [4, 25, 45].map((offset, i) => ({
  start: tunnel + offset, end: tunnel + offset + 7, period: 4.3 + .35 * i, phase: phase(),
}))

const layout = {
  seed, origin: { x: -90, z: -46, angle: 0 }, laneCount: 6, halfWidth: 4.2,
  startS: 1.1, finishS: length - 7, sections, runs, skyCabs, pulseLanes, sideJets,
}
await writeFile(new URL('../src/courses/cyber-layout.json', import.meta.url), JSON.stringify(layout, null, 2) + '\n')
