import { writeFile } from 'node:fs/promises'

// Opposite 45° easing arcs at the two spiral exits leave the next flight
// parallel to the first. Each run is horizontal arc length, before banking.
const runs = [], sections = []
let length = 0
function section(name, ...parts) {
  const start = length
  for (const [span, radius] of parts) {
    const distance = radius ? span * Math.PI / 180 * Math.abs(radius) : span
    runs.push({ length: distance, curvature: radius ? 1 / radius : 0 })
    length += distance
  }
  sections.push({ name, start, end: length })
}
section('Morning Rush', [24])
section('The Toaster', [44])
section('Pancake Stack', [225, 16], [45, -14])
section('Eggbeater Alley', [68])
section('Maple Bend', [180, -15])
section('The Rolling Pin', [50])
section('Milk Run', [36])
section('Cereal Bowl Chaos', [225, 17], [45, -15])
section('The Spatula', [66])
section('Serving Tray', [36])

const layout = {
  seed: 0xbac04, origin: { x: -22, z: -37, angle: 0 },
  halfWidth: 4.8, laneCount: 6, startS: 1.1, finishS: length - 6,
  runs, sections, launchTrims: [.14, -.06, .12, .02, -.03, .1],
}
await writeFile(new URL('../src/courses/breakfast-layout.json', import.meta.url), JSON.stringify(layout, null, 2) + '\n')
