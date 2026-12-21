import * as THREE from 'three'
import type { CourseTrack } from './courseGeometry'
import { activeLane, jetPressure, pulseLanes, sideJets, skyCabs, skyCabPose } from './courses/cyber'
import { checkpointStations } from './courses/checkpoints'
import { checkpointRack } from './courses/checkpointRack'
import { SceneryBatch, canvasTexture, lifted, lowestDeckY, material, type Material } from './sceneryKit'
import { addCity, airCar, neon, screen } from './cyberCity'

const aqua = '#34f7ff', rose = '#ff2678', amber = '#ffbc25'
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

// Long cyan and pink reflections fall across the wet, jointed panels.
// Thin grooves and inset markers are all part of the same road surface.
function skyway(width: number, lanes: number, stripe = false) {
  const m = material('#ffffff', .32, .38)
  const map = canvasTexture(768, 768, c => {
    const g = c.createLinearGradient(0, 0, 0, 768)
    g.addColorStop(0, '#279ec1'); g.addColorStop(.14, '#355384')
    g.addColorStop(.53, '#475780'); g.addColorStop(.87, '#554172'); g.addColorStop(1, '#b83375')
    c.fillStyle = g; c.fillRect(0, 0, 768, 768)
    let state = 237
    const random = () => ((state = Math.imul(state, 16807) >>> 0) / 0x100000000)
    for (let i = 0; i < 3800; i++) {
      const x = random() * 768, y = random() * 768
      c.fillStyle = i % 2 ? '#c1c6ff14' : '#0810381a'
      c.fillRect(x, y, 1 + random() * 20, .7)
    }
    for (let i = 0; i < 44; i++) {
      const x = random() * 738, side = i % 2
      c.fillStyle = side ? '#ff4bad1c' : '#8afcff1f'
      c.fillRect(x, side ? 768 : 0, 3 + random() * 25, (side ? -1 : 1) * random() * 289)
    }
    for (const x of [0, 384]) {
      c.fillStyle = '#141333'; c.fillRect(x, 0, 3, 768)
      c.fillStyle = '#8b96c2'; c.fillRect(x + 3, 0, 1, 768)
      for (let i = 1; i < lanes; i++) {
        const y = 768 * i / lanes
        c.fillStyle = '#161831'; c.fillRect(x, y - 5, 384, 10)
        c.fillStyle = '#afc6ff'; c.fillRect(x + 10, y - 2, lanes > 2 ? 364 : 94, 4)
      }
    }
    for (const side of [0, 1]) {
      c.save()
      if (side) { c.translate(0, 768); c.scale(1, -1) }
      c.fillStyle = '#121733'; c.fillRect(0, 0, 768, 39)
      c.fillStyle = side ? rose : aqua; c.fillRect(0, 37, 768, 6)
      c.fillStyle = '#e0eaff'; c.fillRect(0, 48, 768, 2)
      for (let x = 0; x < 768; x += 384) {
        c.fillRect(x + 17, 9, 118, 12)
        for (let j = 0; j < 6; j++) c.fillRect(x + 151 + 14 * j, 9, 6, 12)
      }
      c.restore()
    }
    if (stripe) {
      for (let j = 0; j < 16; j++) for (let i = 0; i < 3; i++) {
        c.fillStyle = (i + j) % 2 ? '#fcfdff' : '#090a1e'
        c.fillRect(i * 256, j * 48, 256, 48)
      }
    }
  })
  map.flipY = false
  map.wrapS = THREE.RepeatWrapping
  map.repeat.set(4 / (stripe ? 1.2 : 8.4), 1.6 / width)
  m.map = m.emissiveMap = map
  m.emissive.setRGB(.37, .39, .54)
  return m
}

function pulsePlate(width: number) {
  const m = screen(512, 512, c => {
    c.fillStyle = '#10172f'; c.fillRect(0, 0, 512, 512)
    const g = c.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, '#16cad1'); g.addColorStop(.22, '#08688a')
    g.addColorStop(.5, '#07274c'); g.addColorStop(.78, '#08688a'); g.addColorStop(1, '#16cad1')
    c.fillStyle = g; c.fillRect(0, 19, 512, 474)
    c.fillStyle = '#bfffff'
    c.fillRect(0, 22, 512, 5); c.fillRect(0, 485, 512, 5)
    c.shadowColor = aqua; c.shadowBlur = 35
    for (const x of [37, 178]) {
      c.beginPath()
      c.moveTo(x, 62); c.lineTo(x + 156, 256); c.lineTo(x, 450)
      c.lineTo(x + 72, 450); c.lineTo(x + 228, 256); c.lineTo(x + 72, 62); c.fill()
    }
    c.fillStyle = '#0b245a55'
    for (let y = 0; y < 512; y += 8) c.fillRect(0, y, 512, 2)
  })
  m.emissiveMap!.wrapS = THREE.RepeatWrapping
  m.emissiveMap!.repeat.set(1, 1.6 / width)
  return m
}

function gantry(finish: boolean) {
  return screen(1024, 160, c => {
    c.fillStyle = '#0e0b21'; c.fillRect(0, 0, 1024, 160)
    c.fillStyle = c.shadowColor = finish ? rose : aqua
    c.shadowBlur = 16
    for (const y of [6, 148]) c.fillRect(0, y, 1024, 6)
    for (let i = 0; i < 5; i++) for (const x of [3, 891]) {
      c.beginPath()
      const k = x + 23 * i
      c.moveTo(k, 120); c.lineTo(k + 15, 120); c.lineTo(k + 42, 40); c.lineTo(k + 27, 40); c.fill()
    }
    c.font = 'italic 900 104px Arial, sans-serif'
    c.fillStyle = '#f4fcff'; c.textAlign = 'center'
    c.fillText(finish ? 'FINISH' : 'CYBERPUNK CITY', 512, 118, 702)
  })
}

function ventilation(group: THREE.Group, batch: SceneryBatch, track: CourseTrack, frame: Material) {
  // Opposing blowers share a phase. Illuminated impellers and air streaks
  // indicate both the sign and strength of the actual lateral impulse.
  const fan = screen(256, 256, c => {
    c.fillStyle = '#11112a'; c.fillRect(0, 0, 256, 256)
    c.translate(128, 128)
    for (let i = 0; i < 9; i++) {
      c.rotate(Math.PI * 2 / 9)
      c.fillStyle = i % 3 === 0 ? '#fffaca' : amber
      c.beginPath(); c.moveTo(-8, -15); c.quadraticCurveTo(-41, -61, -13, -112)
      c.lineTo(36, -105); c.quadraticCurveTo(2, -67, 12, -15); c.fill()
    }
    c.fillStyle = '#29134e'; c.beginPath(); c.arc(0, 0, 31, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#fffcee'; c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fill()
  })
  const rim = neon(amber), steelCap = material('#4f5380', .35, .55)
  const rotors: { mesh: THREE.Mesh<THREE.CircleGeometry, Material>, jet: typeof sideJets[number], side: number }[] = []
  const winds = sideJets.map(jet => {
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const p = track.sample(jet.start + (i + .5) * (jet.end - jet.start) / 3, side * (track.halfWidth + .42))
      const center = lifted(p, .66)
      const yaw = Math.atan2(-p.rx * side, -p.rz * side)
      const place = (dz: number) => new THREE.Matrix4().makeRotationY(yaw)
        .setPosition(center.x - side * p.rx * dz, center.y, center.z - side * p.rz * dz)
      batch.add(frame, new THREE.CylinderGeometry(1, .85, .57, 16).rotateX(Math.PI / 2), place(0))
      batch.add(rim, new THREE.TorusGeometry(.91, .047, 6, 24), place(.31))
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(.875, 32), fan.clone())
      mesh.position.setFromMatrixPosition(place(.32))
      mesh.rotation.set(0, yaw, 0, 'YXZ')
      batch.add(steelCap, new THREE.CylinderGeometry(.67, .68, .066, 16).rotateX(Math.PI / 2), place(-.301))
      batch.add(rim, new THREE.TorusGeometry(.51, .028, 6, 24), place(-.34))
      group.add(mesh)
      rotors.push({ mesh, jet, side })
    }
    const air = screen(512, 512, c => {
      c.clearRect(0, 0, 512, 512)
      for (let i = 0; i < 15; i++) {
        const x = 13 + i * 33, y = (i * 149) % 320
        const g = c.createLinearGradient(0, y, 0, y + 160)
        g.addColorStop(0, 'transparent'); g.addColorStop(1, '#ffeeb9')
        c.fillStyle = g; c.fillRect(x, y, i % 3 ? 2 : 4, 154)
        c.fillStyle = '#ffeeb9'
        c.beginPath(); c.moveTo(x - 7, y + 148); c.lineTo(x + 2, y + 163); c.lineTo(x + 11, y + 148); c.fill()
      }
    })
    air.map = air.emissiveMap
    air.color.set(0); air.transparent = true; air.depthWrite = false
    const map = air.map!
    map.wrapT = THREE.RepeatWrapping
    map.repeat.set(4 / (jet.end - jet.start), 1.6 / 4.2)
    batch.surface(air, 0, jet.end - jet.start, (ds, t) =>
      lifted(track.sample(jet.start + ds, (t * 2 - 1) * track.halfWidth), .15), track.halfWidth * 2, 12)
    return { jet, air, map }
  })
  return (seconds: number) => {
    for (const { mesh, jet, side } of rotors) {
      const force = jetPressure(jet, seconds)
      mesh.rotation.z = side * 4 * Math.cos(jet.phase + seconds * 2 * Math.PI / jet.period)
      mesh.material.emissiveIntensity = .14 + Math.max(0, -side * force)
    }
    for (const { jet, air, map } of winds) {
      const force = jetPressure(jet, seconds)
      air.opacity = Math.abs(force) * .87
      map.repeat.y = -Math.sign(force) * 1.6 / 4.2
      map.offset.y = seconds * 2.1
    }
  }
}

export function createCyberScenery(track: CourseTrack) {
  const group = new THREE.Group(), batch = new SceneryBatch(.46, { indexed: true })
  group.name = 'Cyberpunk City'
  const traffic = addCity(group, track)
  const width = track.halfWidth, full = width * 2
  const at = (s: number, lateral = 0, up = 0) => lifted(track.sample(s, lateral), up)
  const frame = material('#272044', .37, .51), steel = material('#666996', .31, .49)
  const lights = [neon(aqua), neon(rose)], white = neon('#c7feff')
  const glass = material('#669ad4', .24)
  glass.transparent = true; glass.opacity = .085; glass.depthWrite = false; glass.forceSinglePass = true
  const road = skyway(full, 2), plate = pulsePlate(width)
  const stations = checkpointStations(track.id, track.sections)
  const pulses: { lane: typeof pulseLanes[number], half: number, light: Material }[] = []
  // Trim the running surface at all seams, including at each rubber checkpoint belt.
  const deck = (m: Material, start: number, end: number, left = -width, right = width, bands = 24) => {
    if (end <= start) return
    batch.surface(m, 0, end - start, (ds, t) => at(start + ds, left + (right - left) * t), right - left, bands)
  }
  let cursor = track.sections[0].end
  deck(skyway(full, track.laneCount), 0, cursor, -width, width, track.laneCount * 10)
  const inserts = [
    ...stations.map(g => ({ start: g.entryS, end: g.s + checkpointRack.launchEnd, type: 'gate' as const })),
    ...pulseLanes.map(lane => ({ ...lane, type: 'pulse' as const })),
  ].sort((a, b) => a.start - b.start)
  for (const lane of inserts) {
    deck(road, cursor, lane.start)
    for (const half of [-1, 1]) {
      if (lane.type === 'gate') {
        deck(frame, lane.start, lane.end, half * (width - .12), half * width, 1)
      } else {
        const light = plate.clone()
        light.emissiveMap = plate.emissiveMap!.clone()
        light.emissiveMap.repeat.x = Math.round((lane.end - lane.start) / 3.5) * 4 / (lane.end - lane.start)
        deck(light, lane.start, lane.end, Math.min(0, half * width), Math.max(0, half * width), 12)
        pulses.push({ lane, half, light })
      }
    }
    cursor = lane.end
  }
  deck(road, cursor, track.finishS)
  deck(skyway(full, 1, true), track.finishS, track.finishS + 1.2)
  deck(road, track.finishS + 1.2, track.length)

  const trim = new SceneryBatch(.63, { indexed: true })
  for (const side of [-1, 1]) {
    const light = lights[side < 0 ? 0 : 1]
    const edge = (s: number, offset: number, up: number) => {
      const p = track.sample(s, side * width)
      return v(p.x + side * p.rx * offset, p.y + up, p.z + side * p.rz * offset)
    }
    batch.strip(frame, 0, track.length, (s, t) => edge(s, .012, t ? .21 : -.65), .86)
    batch.strip(light, 0, track.length, (s, t) => edge(s, -.016, t ? .185 : .06), .125)
    batch.strip(light, 0, track.length, (s, t) => edge(s, .032, t ? -.36 : -.46), .1)
    batch.strip(steel, 0, track.length, (s, t) => edge(s, t ? .12 : -.06, .22), .18)
    trim.strip(glass, 0, track.length, (s, t) => edge(s, 0, t ? track.wallHeight(s) : .22), 1)
    for (let s = 1.5; s < track.length - 1.3; s += 4) {
      trim.strip(white, s, s + .68, (d, t) => edge(d, -.029, t ? .168 : .077), .091)
      if (!sideJets.some(jet => s + 1.2 > jet.start && s < jet.end)) {
        trim.strip(light, s, s + 1.2, (d, t) => edge(d, .007, track.wallHeight(d) - t * .037), .037)
      }
    }
  }
  trim.finish(group)
  // Forked pylons with luminous bands tie the road to the city below.
  for (let s = 2; s < track.length - 1; s += 15) {
    const p = track.sample(s), y = lowestDeckY(track, s) - 1.11, yaw = Math.atan2(p.tx, p.tz)
    const post = v(p.x, y - 3.7, p.z)
    batch.box(frame, v(p.x, y, p.z), [full + .3, .61, .94], yaw)
    batch.box(steel, v(p.x, (post.y - 45) / 2, p.z), [1.63, post.y + 45, 1.8], yaw)
    batch.box(lights[0], v(p.x, y - 4.4, p.z), [1.72, .28, 1.89], yaw)
    for (const side of [-1, 1]) {
      batch.rod(frame, post, v(p.x + side * p.rx * 3.6, y, p.z + side * p.rz * 3.6), .58, 5)
      batch.rod(steel, v(p.x + side * p.rx * 3.6, y, p.z + side * p.rz * 3.6), at(s, side * 3.6, -.5), .22)
    }
  }
  for (const finish of [false, true]) {
    const s = finish ? track.finishS + .64 : .18
    const p = track.sample(s), yaw = Math.atan2(p.tx, p.tz)
    const center = lifted(p, 2.94)
    for (const side of [-1, 1]) {
      batch.box(steel, at(s, side * (width + .21), 1.15), [.4, 3.78, .53], yaw)
      batch.box(lights[side < 0 ? 0 : 1], at(s, side * (width + .03), 1.3), [.093, 2.8, .31], yaw)
    }
    batch.box(frame, center, [full + .94, 1.63, .49], yaw)
    const face = gantry(finish)
    for (const dir of [-1, 1]) {
      const pos = center.clone().add(v(p.tx * dir * .26, 0, p.tz * dir * .26))
      batch.add(face, new THREE.PlaneGeometry(full + .7, 1.46),
        new THREE.Matrix4().makeRotationY(yaw + (dir < 0 ? Math.PI : 0)).setPosition(pos))
    }
  }
  const end = track.sample(track.length)
  batch.box(frame, lifted(end, .28), [full + .24, 1.61, .25], Math.atan2(end.tx, end.tz))
  const fans = ventilation(group, batch, track, frame)
  const model = airCar(true, '#ffa715')
  const cabs = skyCabs.map(cab => {
    const car = model.clone()
    group.add(car)
    return { car, cab }
  })
  batch.finish(group)
  function setRaceTime(seconds: number) {
    for (const { car, cab } of cabs) {
      const p = skyCabPose(track, cab, seconds)
      car.position.copy(p)
      car.rotation.y = p.yaw
    }
    for (const { lane, half, light } of pulses) {
      const on = activeLane(lane, seconds) === half
      light.emissiveIntensity = on ? 1 : .18
      light.emissiveMap!.offset.x = on ? -seconds * .85 : 0
    }
    fans(seconds)
    traffic(seconds)
  }
  setRaceTime(0)
  return Object.assign(group, { setRaceTime })
}
