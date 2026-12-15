import { writeFile } from 'node:fs/promises'

// Four flights run down the cabinet, connected by banked 180-degree returns.
const runs = [], sections = []
let length = 0
function section(name, span, radius = 0) {
  const start = length
  length += span
  runs.push({ length: span, curvature: radius ? 1 / radius : 0 })
  sections.push({ name, start, end: length })
}
section('Plunger Lane', 18)
section('Bumper Alley', 82)
section('Neon Bend', 14 * Math.PI, 14)
section('Drop Target Gauntlet', 56)
section('Slingshot Row', 52)
section('High Score Hairpin', 14 * Math.PI, -14)
section('Jackpot Ramp', 62)
section('Bonus Bank', 46)
section('Skyline Turn', 14 * Math.PI, 14)
section('Flipper Finale', 68)
section('Cash Out', 32)

const layout = {
  seed: 0x71c17, origin: { x: -48, z: -42, angle: 0 },
  halfWidth: 4.8, laneCount: 6, startS: 1.1, finishS: length - 6,
  runs, sections, launchTrims: [.15, -.08, .11, .03, -.05, .13],
}
await writeFile(new URL('../src/courses/tilt-layout.json', import.meta.url), JSON.stringify(layout, null, 2) + '\n')
