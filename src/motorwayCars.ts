import * as THREE from 'three'
import { SceneryBatch, axisY, canvasTexture, material, type Material } from './sceneryKit'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const lerp = THREE.MathUtils.lerp
// Length and width are in the same units. The moving castings are fitted to
// their Rapier dimensions only after the wheels, glass and shell are assembled.
type Station = [z: number, halfWidth: number, crown: number]
interface Casting {
  color: string; number: number; belt: number; roof: number
  // Rear sill, rear roof, front roof, front sill.
  cabin: [number, number, number, number]
  pillars: number[]; axles: [number, number]; stations: Station[]
}
const castings: Casting[] = [
  {
    color: '#bd2034', number: 17, belt: .415, roof: .67, cabin: [-.81, -.385, -.01, .47],
    pillars: [.39], axles: [-.70, .68], stations: [[-1.08, .33, .345], [-.94, .431, .419], [-.70, .472, .462], [-.23, .447, .438], [.32, .45, .424], [.68, .477, .443], [.95, .414, .359], [1.08, .30, .295]]
  },
  {
    color: '#077f81', number: 64, belt: .43, roof: .785, cabin: [-.93, -.83, .17, .48],
    pillars: [.24, .59], axles: [-.70, .67], stations: [[-1.08, .425, .40], [-.96, .464, .448], [-.69, .475, .466], [-.22, .459, .456], [.46, .455, .45], [.66, .467, .454], [.96, .451, .392], [1.08, .414, .377]]
  },
  {
    color: '#f1a619', number: 8, belt: .436, roof: .775, cabin: [-.85, -.58, .17, .49],
    pillars: [.51], axles: [-.72, .67], stations: [[-1.08, .39, .36], [-.94, .455, .425], [-.72, .481, .468], [-.21, .449, .453], [.42, .45, .451], [.67, .483, .465], [.96, .435, .401], [1.08, .394, .377]]
  },
  {
    color: '#184e97', number: 32, belt: .433, roof: .704, cabin: [-.76, -.46, -.055, .35],
    pillars: [.39], axles: [-.71, .70], stations: [[-1.08, .424, .393], [-.97, .458, .424], [-.71, .477, .463], [-.20, .448, .448], [.30, .451, .441], [.70, .474, .456], [.98, .442, .389], [1.08, .396, .378]]
  },
  {
    color: '#8baa33', number: 55, belt: .446, roof: .782, cabin: [-.08, -.055, .275, .54],
    pillars: [.77], axles: [-.71, .69], stations: [[-1.08, .433, .425], [-.98, .455, .453], [-.71, .476, .479], [-.18, .452, .466], [.47, .46, .46], [.69, .477, .473], [.98, .452, .414], [1.08, .417, .402]]
  },
]

function panel(points: THREE.Vector3[]) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(p => [p.x, p.y, p.z]), 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2))
  geo.setIndex([0, 2, 1, 1, 2, 3])
  geo.computeVertexNormals()
  return geo
}

function sectionAt(stations: Station[], z: number) {
  const end = stations.findIndex(s => s[0] >= z)
  if (end <= 0) return end === 0 ? stations[0] : stations[stations.length - 1]
  const a = stations[end - 1], b = stations[end], t = (z - a[0]) / (b[0] - a[0])
  return [z, lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
}

function pressedShell(spec: Casting) {
  const points: number[] = [], indices: number[] = []
  // Include the exact tangencies of both fender openings. The roll-under
  // only reaches the sill between the axles, exposing the rubber sidewalls.
  const stations = new Set(spec.stations.map(s => s[0]))
  for (const axle of spec.axles) for (let i = 0; i <= 18; i++) stations.add(axle + .208 * Math.cos(i * Math.PI / 18))
  const rows = [...stations].sort((a, b) => a - b), ringSize = 16
  for (const z of rows) {
    const [, w, h] = sectionAt(spec.stations, z)
    const axleDistance = Math.min(...spec.axles.map(s => Math.abs(s - z)))
    const sill = axleDistance < .208 ? .18 + Math.sqrt(Math.max(0, .208 ** 2 - axleDistance ** 2)) : .155
    const edge = h - .026
    const ring = [[-.32, .16], [-w + .018, sill], [-w, sill + .011], [-w, edge - .018],
    [-w + .018, edge], [-w * .78, h - .007], [-w * .44, h + .01], [0, h + .014],
    [w * .44, h + .01], [w * .78, h - .007], [w - .018, edge], [w, edge - .018],
    [w, sill + .011], [w - .018, sill], [.32, .16], [0, .151]]
    for (const [x, y] of ring) points.push(x, y, z)
  }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < ringSize; j++) {
    const a = i * ringSize + j, b = i * ringSize + (j + 1) % ringSize
    indices.push(a, a + ringSize, b, b, a + ringSize, b + ringSize)
  }
  for (const row of [0, rows.length - 1]) {
    const first = row * ringSize, center = points.length / 3
    points.push(0, .28, rows[row])
    for (let j = 0; j < ringSize; j++) {
      const a = first + j, b = first + (j + 1) % ringSize
      if (row) indices.push(center, b, a)
      else indices.push(center, a, b)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2))
  geo.setIndex(indices); geo.computeVertexNormals()
  return geo
}

function glazing() {
  const glass = material('#d4ebed', .20, .26)
  glass.map = canvasTexture(128, 96, c => {
    const tint = c.createLinearGradient(0, 0, 0, 96)
    tint.addColorStop(0, '#406571'); tint.addColorStop(.36, '#73949c'); tint.addColorStop(.41, '#547784'); tint.addColorStop(1, '#1e3946')
    c.fillStyle = tint; c.fillRect(0, 0, 128, 96)
    c.fillStyle = 'rgba(226,246,249,.17)'; c.beginPath(); c.moveTo(45, 0); c.lineTo(60, 0); c.lineTo(23, 96); c.lineTo(9, 96); c.fill()
  })
  return glass
}

function roundel(number: number) {
  const face = material('#fffefa', .41)
  face.map = canvasTexture(96, 96, c => {
    c.beginPath(); c.arc(48, 48, 45, 0, 2 * Math.PI); c.fillStyle = '#fff5d8'; c.fill()
    c.lineWidth = 3; c.strokeStyle = '#243d46'; c.stroke()
    c.fillStyle = '#19303e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 900 54px Arial, sans-serif'
    c.fillText(String(number), 46, 51, 75)
  })
  face.alphaTest = .5
  return face
}

export function createMotorPool() {
  const rubber = material('#202529', .82), seal = material('#1a282e', .53)
  const chrome = material('#cee0e1', .19, .83), alloy = material('#afbdbe', .32, .60)
  const glass = glazing(), ivory = material('#fff0cf', .36), tail = material('#a81820', .31)
  const wood = material('#a96330', .51), bed = material('#424947', .72)
  const templates = castings.map((spec, index) => {
    const model = new THREE.Group(), b = new SceneryBatch(.32, { indexed: true })
    const paint = material(spec.color, .24, .48), badge = roundel(spec.number)
    const wagon = index === 1, rally = index === 2, pickup = index === 4
    const roofPaint = wagon ? ivory : rally ? seal : paint
    const box = (m: Material, x: number, y: number, z: number, width: number, height: number, length: number) =>
      b.box(m, v(x, y, z), [width, height, length])
    b.add(paint, pressedShell(spec))
    box(seal, 0, .176, 0, .70, .115, 1.79)
    const [back, roofBack, roofFront, front] = spec.cabin
    const roofHalf = wagon || rally || pickup ? .358 : .332
    const point = (side: number, u: number, h: number) => v(side * lerp(.412, roofHalf, h),
      lerp(spec.belt, spec.roof, h), lerp(lerp(back, front, u), lerp(roofBack, roofFront, u), h))
    const sheet = (m: Material, left: THREE.Vector3, right: THREE.Vector3, upperLeft: THREE.Vector3, upperRight: THREE.Vector3) =>
      b.add(m, panel([left, right, upperLeft, upperRight]))
    for (const side of [-1, 1]) {
      sheet(paint, point(side, 0, 0), point(side, 1, 0), point(side, 0, 1), point(side, 1, 1))
      const pillars = [0, ...spec.pillars, 1]
      for (let i = 0; i < pillars.length - 1; i++) {
        const sideGlass = (u0: number, u1: number, h0: number, h1: number, lift: number, m: Material) => {
          const corner = (u: number, h: number) => point(side, u, h).add(v(side * lift, 0, 0))
          sheet(m, corner(u0, h0), corner(u1, h0), corner(u0, h1), corner(u1, h1))
        }
        const rearPillar = !i && !wagon && !pickup ? .130 : .032
        const u0 = pillars[i] + (i ? .022 : rearPillar), u1 = pillars[i + 1] - (i === pillars.length - 2 ? .045 : .02)
        sideGlass(u0, u1, .08, .93, .003, seal)
        sideGlass(u0 + .009, u1 - .009, .12, .89, .006, glass)
      }
      b.rod(chrome, point(side, 0, .055), point(side, 1, .055), .010, 6)
    }
    for (const end of [0, 1]) {
      const a = point(-1, end, 0), c = point(1, end, 0), d = point(-1, end, 1), e = point(1, end, 1)
      sheet(paint, a, c, d, e)
      const winds = (u: number, h: number, lift: number) => a.clone().lerp(c, u).lerp(d.clone().lerp(e, u), h)
        .add(v(0, lift * .7, (end ? 1 : -1) * lift))
      sheet(seal, winds(.045, .07, .003), winds(.955, .07, .003), winds(.044, .94, .003), winds(.956, .94, .003))
      sheet(glass, winds(.064, .11, .006), winds(.936, .11, .006), winds(.06, .91, .006), winds(.94, .91, .006))
    }
    // A crown between the rain gutters carries a broad, continuous enamel
    // highlight across each roof instead of a flat cap over the windscreens.
    const roof = (x: number, z: number) => v(x, spec.roof + .031 * (1 - (x / roofHalf) ** 2), z)
    for (let i = 0; i < 12; i++) {
      const x0 = roofHalf * (i / 6 - 1), x1 = roofHalf * ((i + 1) / 6 - 1)
      sheet(roofPaint, roof(x0, roofBack), roof(x1, roofBack), roof(x0, roofFront), roof(x1, roofFront))
    }
    for (const side of [-1, 1]) {
      if (wagon) {
        // The cream roof and framed woodgrain panel identify the estate.
        const z0 = -.77, z1 = .40
        for (const [m, y, h] of [[alloy, .365, .088], [wood, .365, .068]] as const) {
          const lift = m === alloy ? .002 : .006
          const pt = (z: number, dy: number) => v(side * (sectionAt(spec.stations, z)[1] + lift), y + dy, z)
          for (const [a, d] of [[z0, -.25], [-.25, z1]]) sheet(m, pt(a, -h / 2), pt(d, -h / 2), pt(a, h / 2), pt(d, h / 2))
        }
        b.rod(alloy, v(side * .27, spec.roof + .078, roofBack + .07), v(side * .27, spec.roof + .078, roofFront - .07), .015, 8)
        for (const z of [roofBack + .12, roofFront - .12]) box(seal, side * .27, spec.roof + .04, z, .045, .061, .07)
      }
      box(chrome, side * .457, .378, pickup ? .12 : -.13, .018, .023, .108)
      if (!pickup) {
        const g = new THREE.PlaneGeometry(.265, .23); g.rotateY(side * Math.PI / 2)
        g.translate(side * .462, .315, .065); b.add(badge, g)
      }
      const mirror = point(side, .84, .12)
      b.rod(chrome, mirror, mirror.clone().add(v(side * .069, .035, 0)), .010, 6)
      box(paint, mirror.x + side * .07, mirror.y + .045, mirror.z, .054, .055, .095)
    }
    if (pickup) {
      // A recessed dark bed, full-length rails and ribs make the pickup
      // legible from the high cross-traffic camera.
      box(bed, 0, .484, -.553, .759, .033, .872)
      for (let i = -3; i <= 3; i++) box(alloy, i * .092, .505, -.553, .020, .018, .76)
      for (const side of [-1, 1]) {
        box(paint, side * .412, .536, -.557, .081, .19, .927)
        box(chrome, side * .411, .634, -.557, .082, .017, .928)
      }
      box(paint, 0, .523, -1.013, .813, .166, .065)
      box(chrome, 0, .617, -1.014, .813, .018, .069)
    }
    const hoodStart = front + .02
    for (const side of [-1, 1]) {
      if (index === 0 || index === 3) {
        const center = side * .119, half = index === 3 ? .069 : .034
        const top = (x: number, z: number) => v(x, sectionAt(spec.stations, z)[2] + .017, z)
        const knots = [hoodStart, ...spec.stations.map(st => st[0]).filter(z => z > hoodStart && z < 1.03), 1.03]
        for (let i = 1; i < knots.length; i++) sheet(ivory, top(center - half, knots[i - 1]), top(center + half, knots[i - 1]),
          top(center - half, knots[i]), top(center + half, knots[i]))
        const up = (x: number, z: number) => roof(x, z).add(v(0, .003, 0))
        sheet(ivory, up(center - half, roofBack), up(center + half, roofBack), up(center - half, roofFront), up(center + half, roofFront))
      }
      for (const axle of spec.axles) {
        const wheel = (m: Material, from: number, to: number, radius: number) =>
          b.rod(m, v(side * from, .18, axle), v(side * to, .18, axle), radius, 24)
        wheel(rubber, .347, .478, .18); wheel(chrome, .478, .485, .129)
        wheel(seal, .485, .488, .108); wheel(alloy, .488, .494, .046)
        for (let j = 0; j < 5; j++) {
          const a = j * Math.PI * .4 + .17
          const spoke = new THREE.BoxGeometry(.008, .077, .025)
          spoke.rotateX(a); spoke.translate(side * .492, .18 + .068 * Math.cos(a), axle + .068 * Math.sin(a)); b.add(alloy, spoke)
        }
      }
    }
    const [, nose, lip] = spec.stations.at(-1)!
    const lampY = lip - .055
    box(seal, 0, lampY, 1.081, nose * 1.86, .112, .016)
    for (const x of [-1, 1]) {
      const center = x * nose * .72
      if (index === 0 || rally) {
        for (const offset of [-.038, .038]) b.rod(ivory, v(center + offset, lampY, 1.088), v(center + offset, lampY, 1.104), .035, 12)
      } else box(ivory, center, lampY, 1.094, .154, .065, .031)
      box(tail, x * .293, .314, -1.082, .176, .07, .028)
      if (rally) b.rod(ivory, v(x * .145, lampY + .023, 1.084), v(x * .145, lampY + .023, 1.132), .058, 16)
    }
    for (const y of [lampY - .024, lampY + .018]) box(alloy, 0, y, 1.094, nose * .70, .008, .01)
    box(chrome, 0, lip - .137, 1.071, nose * 1.88, .049, .06)
    box(chrome, 0, .22, -1.071, .795, .052, .06)
    if (index === 3) box(paint, 0, .451, -1.012, .83, .055, .117)
    b.finish(model)
    return model
  })
  const dimensions = templates.map(t => new THREE.Box3().setFromObject(t).getSize(v(0, 0, 0)))
  return {
    glass,
    moving(index: number, length: number, width: number, height: number) {
      const i = index % templates.length, model = templates[i].clone(), size = dimensions[i]
      model.scale.set(width / size.x, height / size.y, length / size.z)
      return model
    },
    park(batch: SceneryBatch, position: THREE.Vector3, yaw: number, index: number, length = 2.9) {
      const i = index % templates.length, scale = length / dimensions[i].z
      const transform = new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromAxisAngle(axisY, yaw), v(scale, scale, scale))
      for (const piece of templates[i].children) {
        const mesh = piece as THREE.Mesh<THREE.BufferGeometry, Material>
        batch.add(mesh.material, mesh.geometry.clone(), transform)
      }
    },
  }
}
