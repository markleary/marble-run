import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import { SceneryBatch, canvasTexture, material, type Material } from './sceneryKit'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const ice = '#3dfaff', pink = '#ff308e', gold = '#ffab34'
export function neon(color: string, intensity = 1) {
  const m = material('#101227')
  m.emissive.set(color)
  m.emissiveIntensity = intensity
  m.toneMapped = false
  return m
}

export function screen(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const finish = neon('white')
  finish.emissiveMap = canvasTexture(width, height, paint)
  return finish
}

// One texture covers a bank of offices. Scale the UVs by the actual height of
// each tower so the windows stay the same size all the way down to street level.
function offices(random: () => number, accent: string, columns: number) {
  const m = screen(256, 1024, c => {
    const facade = c.createLinearGradient(0, 0, 256, 0)
    facade.addColorStop(0, '#0c1126')
    facade.addColorStop(.3, '#212645')
    facade.addColorStop(.95, '#11132f')
    facade.addColorStop(1, '#343564')
    c.fillStyle = facade
    c.fillRect(0, 0, 256, 1024)
    const pitch = 256 / columns
    for (let y = 0; y < 1024; y += 16) {
      c.fillStyle = '#060923'
      c.fillRect(0, y, 256, 12)
      const color = random() < .86 ? accent : '#ffd99e'
      const power = random() > .25 ? 1 : .12
      for (let i = 0; i < columns; i++) {
        c.fillStyle = color
        c.globalAlpha = random() < .48 ? .06 : (.18 + random() * .78) * power
        c.fillRect(i * pitch + 1, y + 2, pitch - 3, 9)
        c.globalAlpha *= .6
        c.fillRect(i * pitch + 1, y + 1, pitch - 3, 2)
        c.globalAlpha = 1
      }
    }
    c.fillStyle = '#171936'
    for (const x of [0, 123, 248]) c.fillRect(x, 0, 8, 1024)
    for (let y = 0; y < 1024; y += 128) c.fillRect(0, y, 256, 17)
  })
  m.emissiveMap!.wrapT = THREE.RepeatWrapping
  return m
}

// Backlit shop signs with original pictograms. Bake the colored halos and
// scan lines into the signs to avoid a full-screen bloom pass on phones.
function marquee(index: number) {
  const name = ['LUCKY', 'RAMEN', 'ORBIT', 'VOLT'][index]
  const light = [pink, gold, ice, '#bb80ff'][index]
  return screen(384, 768, c => {
    c.fillStyle = '#100a27'
    c.fillRect(0, 0, 384, 768)
    c.translate(192, 0)
    c.strokeStyle = c.shadowColor = light
    c.shadowBlur = 27
    c.lineWidth = 9
    c.lineCap = c.lineJoin = 'round'
    c.beginPath(); c.roundRect(-174, 18, 348, 732, 38); c.stroke()
    c.strokeStyle = '#fff8e2'
    c.lineWidth = 4
    c.stroke()
    c.fillStyle = light
    c.font = 'italic 900 86px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText(name, 0, 490, 305)
    c.fillStyle = '#fff5ef'
    c.font = 'bold 48px monospace'
    c.fillText(['招き猫', 'ラーメン', '宇宙港', '電気街'][index], 0, 555)
    c.strokeStyle = light
    c.lineWidth = 14
    const line = (path: string) => c.stroke(new Path2D(path))
    if (index === 0) {
      line('M-112 221 L-108 103 L-46 154 Q0 132 46 154 L108 103 L112 221 C170 405 -170 405 -112 221Z')
      c.strokeStyle = ice
      line('M-81 243 q18 -26 36 0 M45 243 q18 -26 36 0 M-35 286 Q-16 307 0 280 Q16 307 35 286')
      for (const d of [-1, 1]) {
        c.beginPath(); c.moveTo(d * 88, 278); c.lineTo(d * 138, 264); c.stroke()
      }
    } else if (index === 1) {
      line('M-132 238 H132 Q93 352 0 352 Q-93 352 -132 238Z M-38 365 H38 M-116 266 H116')
      c.strokeStyle = pink
      line('M-66 205 C-32 174 -100 154 -54 111 M-4 205 C30 174 -38 146 8 85 M43 225 L120 107 M78 225 L145 134')
    } else if (index === 2) {
      c.beginPath(); c.arc(0, 226, 96, 0, 2 * Math.PI); c.stroke()
      c.strokeStyle = pink
      c.beginPath(); c.ellipse(0, 226, 158, 41, -.51, 0, 2 * Math.PI); c.stroke()
    } else {
      line('M20 81 L-99 252 H-14 L-48 370 L106 183 H25 L68 81Z')
    }
    c.strokeStyle = '#fff5ef'
    for (const x of [-68, 0, 68]) {
      c.beginPath(); c.moveTo(x - 22, 626); c.lineTo(x + 10, 655); c.lineTo(x - 22, 684); c.stroke()
    }
    c.shadowBlur = 0
    c.fillStyle = '#0e123a33'
    for (let y = 0; y < 768; y += 5) c.fillRect(-192, y, 384, 2)
  })
}

/** Chamfered hull and raked windshield, facing local +Z. The same airframe
 * flies in the distant traffic lanes and carries the taxi lights on the deck. */
function bodywork(batch: SceneryBatch, m: Material, sections: number[][]) {
  const xyz: number[] = [], indices: number[] = []
  for (const [i, [z, lower, upper, base, roof]] of sections.entries()) {
    xyz.push(-lower, base, z, lower, base, z, upper, roof, z, -upper, roof, z)
    if (i === 0) continue
    for (let j = 0; j < 4; j++) {
      const a = 4 * i + j, b = 4 * i + (j + 1) % 4
      indices.push(a - 4, b - 4, b, a - 4, b, a)
    }
  }
  const k = 4 * (sections.length - 1)
  indices.push(0, 2, 1, 0, 3, 2, k, k + 1, k + 2, k, k + 2, k + 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.setIndex(indices)
  const flat = geometry.toNonIndexed()
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(indices.length * 2), 2))
  batch.add(m, flat)
}

export function airCar(taxi: boolean, color: string) {
  const group = new THREE.Group(), batch = new SceneryBatch()
  const paint = material(color, .23, .37), glass = material('#162241', .14, .45)
  paint.emissive.set(color).multiplyScalar(.42)
  glass.emissive.set('#182441')
  const headlamp = neon('#ceffff'), tail = neon('#ff1457', 1.6), boost = neon(ice, 1.45)
  bodywork(batch, paint, [
    [-1.29, .49, .59, .19, .5], [-1, .58, .67, .1, .57],
    [.67, .59, .67, .085, .48], [1.27, .54, .55, .15, .36],
  ])
  bodywork(batch, glass, [
    [-1, .45, .44, .51, .57], [-.52, .55, .42, .45, .83],
    [.19, .53, .43, .42, .81], [.8, .52, .48, .41, .46],
  ])
  batch.box(paint, v(0, .817, -.17), [.85, .045, .73])
  batch.box(glass, v(0, .133, -.06), [1.04, .186, 2.3])
  batch.box(boost, v(0, .057, -.05), [1.09, .055, 2.18])
  batch.box(tail, v(0, .396, -1.3), [1.11, .07, .042])
  for (const d of [-1, 1]) {
    batch.box(headlamp, v(d * .35, .296, 1.276), [.36, .083, .041])
    batch.box(glass, v(d * .641, .254, -.11), [.07, .19, 1.98])
    batch.box(boost, v(d * .68, .27, -.12), [.016, .038, 1.73])
    batch.box(paint, v(d * .56, .532, -.97), [.085, .17, .56])
    // Twin, recessed ion nozzles. The soft exhaust extends aft of the chassis.
    batch.add(glass, new THREE.CylinderGeometry(.154, .138, .21, 10).rotateX(Math.PI / 2).translate(d * .39, .181, -1.22))
    batch.add(boost, new THREE.CylinderGeometry(.107, .105, .04, 10).rotateX(Math.PI / 2).translate(d * .39, .181, -1.33))
    batch.add(headlamp, new THREE.CylinderGeometry(.062, .059, .025, 10).rotateX(Math.PI / 2).translate(d * .39, .181, -1.351))
    batch.box(paint, v(d * .489, .629, -.285), [.09, .365, .064])
    batch.box(glass, v(d * .631, .522, .395), [.117, .074, .169])
    if (taxi) {
      for (let i = 0; i < 12; i++) batch.box(glass, v(d * .664, .385 + i % 2 * .069, -.66 + i * .105), [.038, .068, .104])
    }
  }
  if (taxi) {
    const fare = screen(192, 54, c => {
      c.fillStyle = '#fff29a'; c.fillRect(0, 0, 192, 54)
      c.fillStyle = '#14112c'; c.font = '900 48px sans-serif'; c.textAlign = 'center'; c.fillText('TAXI', 96, 45)
    })
    batch.box(glass, v(0, .882, -.28), [.53, .143, .159])
    for (const d of [-1, 1]) batch.add(fare, new THREE.PlaneGeometry(.51, .134),
      new THREE.Matrix4().makeRotationY(d > 0 ? 0 : Math.PI).setPosition(0, .885, -.28 + .085 * d))
  }
  const wake = screen(128, 256, c => {
    c.translate(64, 256); c.scale(1, 3.9)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 64)
    g.addColorStop(0, '#efffff'); g.addColorStop(.23, '#4afaff'); g.addColorStop(.52, '#028eff99')
    g.addColorStop(1, '#112cff00')
    c.fillStyle = g; c.fillRect(-64, -66, 128, 66)
  })
  wake.map = wake.emissiveMap
  wake.transparent = true; wake.depthWrite = false; wake.blending = THREE.AdditiveBlending
  const length = taxi ? .65 : 2
  for (const d of [-1, 1]) {
    const beam = new THREE.PlaneGeometry(.59, length).rotateX(-Math.PI / 2)
    batch.add(wake, beam.translate(.39 * d, .18, -1.35 - length / 2))
  }
  batch.finish(group)
  return group
}

// Reserve straight flight corridors between blocks. Shift the two streets
// below the hairpins away from their elevated road's support pylons.
function flyways(group: THREE.Group, rows: number[]) {
  const vehicle = airCar(false, '#9da9e3')
  const flights = rows.flatMap((z, row) => Array.from({ length: 11 }, (_, i) => ({
    z: z === -67.5 ? z - .95 : z === 22.5 ? z - .4 : z + (row % 2 ? -.6 : .6),
    y: z < -80 || z > 76 ? 42 + 9 * (row % 3) : z < -21 ? 23 + row % 4 : z < 10 ? 5 : -7,
    start: 43 * i + 17 * Math.sin(i * 6.8 + row * .91),
    speed: (row % 2 ? 1 : -1) * (9 + row % 5),
  })))
  // These upper air lanes run parallel to the track, in the canyons
  // bordering the grid, the taxi slalom and the terminal straight.
  for (const [z, y, speed] of [[-82.5, 43, -16], [-37.5, 54, 13], [22.1, 3, -14], [67.5, 8, 14]]) {
    for (let i = 0; i < 11; i++) flights.push({ z, y, start: 43 * i + 11 * Math.sin(i), speed })
  }
  const fleet = vehicle.children.map(part => {
    const { geometry, material } = part as THREE.Mesh
    const mesh = new THREE.InstancedMesh(geometry, material, flights.length)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  })
  const transform = new THREE.Matrix4()
  return (time: number) => {
    flights.forEach(({ start, y, z, speed }, i) => {
      const x = THREE.MathUtils.euclideanModulo(start + time * speed, 476) - 238
      transform.makeRotationY(Math.sign(speed) * Math.PI / 2).setPosition(x, y, z)
      for (const mesh of fleet) mesh.setMatrixAt(i, transform)
    })
    for (const mesh of fleet) mesh.instanceMatrix.needsUpdate = true
  }
}

export function addCity(group: THREE.Group, track: CourseTrack) {
  const batch = new SceneryBatch(.5, { indexed: true })
  let seed = track.seed
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000)
  const faces = [offices(random, '#70dbff', 12), offices(random, '#967aff', 18),
    offices(random, '#ff70ae', 16), offices(random, '#9bffd9', 10)]
  const signs = [0, 1, 2, 3].map(marquee)
  const roof = material('#1d2142', .45, .34), shell = material('#34335b', .34, .33)
  const lamps = [ice, pink, '#857aff', gold].map(color => neon(color))
  const beacon = neon('#ff4050', 1.35)
  const floor = -45
  // Street and rooftop detail is visible through the gaps between the ramps.
  const street = screen(256, 256, c => {
    c.fillStyle = '#101128'; c.fillRect(0, 0, 256, 256)
    for (let d = 0; d < 2; d++) {
      for (const x of [15, 241]) {
        c.fillStyle = d ? '#fc4685' : '#27d4e8'
        c.fillRect(x, 0, 2, 256)
      }
      c.translate(256, 0); c.rotate(Math.PI / 2)
    }
  })
  const pitch = 15
  const map = street.emissiveMap!
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(54, 54)
  batch.add(street, new THREE.PlaneGeometry(810, 810).rotateX(-Math.PI / 2).translate(7.5, floor, 7.5))
  const rows: number[] = []
  for (let row = -11; row <= 11; row++) {
    const z = row * pitch
    rows.push(z + pitch / 2)
    for (let x = -255; x <= 255; x += pitch) {
      const s = track.locate(x, z).s, nearest = track.sample(s)
      const gap = Math.hypot(nearest.x - x, nearest.z - z)
      if (gap < 12) continue
      const w = 7 + random() * 4, d = 7 + random() * 4
      const top = gap < 20 ? nearest.y - 9 - random() * 15 : nearest.y - 14 + random() * (gap < 42 ? 46 : 92)
      const h = top - floor
      const accent = lamps[Math.floor(random() * lamps.length)]
      const skin = faces[Math.floor(random() * faces.length)]
      const tower = new THREE.BoxGeometry(w, h, d)
      const uv = tower.getAttribute('uv')
      // The slab at the crown conceals the texture on the roof.
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * h / 41)
      batch.add(skin, tower.translate(x, top - h / 2, z))
      batch.box(roof, v(x, top, z), [w + .13, .52, d + .13])
      batch.box(accent, v(x, top - .61, z), [w + .1, .17, d + .1])
      if (random() < .65) {
        const tier = 1 + random() * 5
        batch.box(shell, v(x, top + tier / 2, z), [w * .72, tier, d * .7])
        batch.box(accent, v(x, top + tier - .16, z), [w * .75, .11, d * .73])
        batch.box(roof, v(x - 1, top + tier + .28, z), [w * .4, .65, d * .52])
        if (gap > 20 && random() < .5) {
          const tip = top + tier + 2 + random() * 7
          batch.box(shell, v(x, (top + tip) / 2, z), [.12, tip - top, .12])
          batch.box(beacon, v(x, tip, z), [.225, .245, .225])
        }
      } else {
        for (const side of [-1, 1]) batch.box(accent, v(x + side * w / 2, top - 13, z + d / 2), [.15, 24, .15])
      }
      // Face advertising toward the nearest part of the raceway.
      if (gap > 19 && gap < 68 && random() < .61) {
        const dx = nearest.x - x, dz = nearest.z - z
        const yaw = Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) * Math.PI / 2 : dz > 0 ? 0 : Math.PI
        const size = Math.min(w, d) * .86
        const height = Math.min(top - size - 1, nearest.y + 9 * random())
        const offset = (Math.abs(dx) > Math.abs(dz) ? w : d) * .5 + .13
        const pos = v(x + offset * Math.sin(yaw), height, z + offset * Math.cos(yaw))
        batch.add(signs[Math.floor(random() * 4)], new THREE.PlaneGeometry(size, 2 * size).rotateY(yaw).translate(pos.x, pos.y, pos.z))
      }
    }
  }
  // Keep towers out of the moving shadow map so the track remains lit in the canyons.
  const skyline = new THREE.Group()
  batch.finish(skyline)
  for (const mesh of skyline.children) mesh.castShadow = mesh.receiveShadow = false
  group.add(skyline)
  return flyways(group, rows)
}
