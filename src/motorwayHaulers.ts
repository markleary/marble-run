import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SceneryBatch, canvasTexture, material, type Material } from './sceneryKit'
import type { createMotorPool } from './motorwayCars'
import type { motorwayColors } from './motorwayTown'

type Point = (x: number, z: number, height: number) => THREE.Vector3
type Colors = ReturnType<typeof motorwayColors>

/** Sash windows, reflected sky and seat backs printed inside each glazing insert. */
function coachWindow() {
  const pane = material('#dbe7e3', .24, .28)
  pane.map = canvasTexture(128, 96, ctx => {
    ctx.fillStyle = '#ded7bd'; ctx.fillRect(0, 0, 128, 96)
    ctx.fillStyle = '#253238'; ctx.beginPath(); ctx.roundRect(3, 3, 122, 91, 7); ctx.fill()
    const sky = ctx.createLinearGradient(0, 4, 0, 93)
    sky.addColorStop(0, '#90abae'); sky.addColorStop(.43, '#577a81'); sky.addColorStop(.46, '#3b555e'); sky.addColorStop(1, '#253841')
    ctx.fillStyle = sky; ctx.beginPath(); ctx.roundRect(6, 6, 116, 85, 6); ctx.fill()
    ctx.fillStyle = '#a2a999'; ctx.fillRect(6, 27, 116, 2.5); ctx.fillRect(94, 5, 2, 23)
    ctx.fillStyle = '#9a6852'; ctx.beginPath(); ctx.roundRect(20, 71, 30, 20, [7, 7, 0, 0]); ctx.fill()
    ctx.beginPath(); ctx.roundRect(74, 72, 29, 19, [7, 7, 0, 0]); ctx.fill()
    ctx.fillStyle = 'rgba(206,237,237,.17)'; ctx.beginPath()
    ctx.moveTo(67, 6); ctx.lineTo(80, 6); ctx.lineTo(52, 90); ctx.lineTo(40, 90); ctx.fill()
  })
  return pane
}

function routeBlind() {
  const sign = material('#fff6da', .55)
  sign.map = canvasTexture(512, 120, ctx => {
    ctx.fillStyle = '#e0c99c'; ctx.fillRect(0, 0, 512, 120)
    ctx.fillStyle = '#161f21'; ctx.fillRect(5, 5, 502, 110)
    ctx.fillStyle = '#f8e7b6'; ctx.textBaseline = 'middle'
    ctx.font = 'bold 88px Arial, sans-serif'; ctx.fillText('64', 18, 63, 109)
    ctx.fillStyle = '#c8b184'; ctx.fillRect(142, 18, 2, 84)
    ctx.fillStyle = '#f8e7b6'; ctx.font = 'bold 48px Arial, sans-serif'; ctx.fillText('MOTORWAY', 160, 50, 335)
    ctx.font = 'bold 24px Arial, sans-serif'; ctx.fillText('VIA  SERVICE PLAZA', 164, 87)
  })
  return sign
}

function coachRoof() {
  const ring = [[-4.03, .64, .08], [-3.98, .78, .15], [-3.84, .89, .26], [-3.62, .92, .33],
    [3.57, .92, .33], [3.84, .89, .26], [3.98, .78, .15], [4.03, .64, .08]]
  const points: number[] = [], uv: number[] = [], faces: number[] = []
  const cuts = 20
  for (const [i, [z, width, rise]] of ring.entries()) {
    for (let j = 0; j <= cuts; j++) {
      const angle = j * Math.PI / cuts
      points.push(width * Math.cos(angle), 2.58 + rise * Math.sin(angle), z); uv.push(j / cuts, i / (ring.length - 1))
      if (i && j) {
        const a = (i - 1) * (cuts + 1) + j - 1, b = a + cuts + 1
        faces.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }
  for (const [i, dz] of [[0, -1], [ring.length - 1, 1]]) {
    const first = i * (cuts + 1), center = points.length / 3
    points.push(0, 2.58, ring[i][0]); uv.push(.5, 0)
    for (let j = 0; j < cuts; j++) faces.push(center, first + j + (dz < 0 ? 1 : 0), first + j + (dz < 0 ? 0 : 1))
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); shape.setIndex(faces); shape.computeVertexNormals()
  return shape
}

export function addStuntHauler(batch: SceneryBatch, point: Point, yaw: number, bus: boolean,
  colors: Colors, pool: ReturnType<typeof createMotorPool>) {
  const { tire, navy, red, ivory, aluminum } = colors
  const pose = (x: number, z: number, h: number, heading = yaw) => new THREE.Matrix4().makeRotationY(heading).setPosition(point(x, z, h))
  const box = (m: Material, x: number, z: number, h: number, w: number, l: number, height: number) =>
    batch.box(m, point(x, z, h), [w, height, l], yaw)
  const shell = (m: Material, x: number, z: number, h: number, w: number, l: number, height: number, r: number) =>
    batch.add(m, new RoundedBoxGeometry(w, height, l, 2, r), pose(x, z, h))
  const pane = (m: Material, x: number, z: number, h: number, w: number, height: number, angle: number) =>
    batch.add(m, new THREE.PlaneGeometry(w, height), pose(x, z, h, yaw + angle))
  // Slightly inset rubber and turned rims keep the axle visible through the arch.
  const wheel = (side: number, z: number, radius: number) => {
    const disk = (m: Material, a: number, b: number, r: number) =>
      batch.rod(m, point(side * a, z, radius), point(side * b, z, radius), r, 24)
    disk(tire, .73, .954, radius); disk(aluminum, .954, .964, radius * .65)
    disk(navy, .964, .969, radius * .52); disk(bus ? red : aluminum, .969, .982, radius * .35)
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3, r = radius * .43
      const a = point(side * .97, z + Math.sin(angle) * r, radius + Math.cos(angle) * r)
      const b = point(side * .98, z + Math.sin(angle) * r, radius + Math.cos(angle) * r)
      batch.rod(aluminum, a, b, radius * .056, 7)
    }
  }
  if (bus) {
    const glass = coachWindow(), blind = routeBlind()
    // The rear stays open below the upper saloon, exposing the hop-on
    // platform. A projecting engine bonnet leaves the driver in a half cab.
    box(tire, 0, 0, .40, 1.54, 7.93, .24)
    shell(red, 0, -.12, .99, 1.82, 6.17, 1.24, .16)
    shell(red, 0, -.01, 2.05, 1.85, 8.05, 1.13, .20)
    shell(red, -.46, 3.43, 1.12, .87, 1.02, 1.07, .12)
    shell(red, .28, 3.62, .80, 1.10, .79, .61, .13)
    shell(red, .75, -3.56, .96, .22, .95, 1.18, .08)
    shell(red, 0, -3.59, .44, 1.82, .89, .17, .07)
    for (const side of [-1, 1]) {
      batch.rod(aluminum, point(side * .82, -3.92, .52), point(side * .82, -3.92, 1.66), .027, 8)
      batch.rod(aluminum, point(side * .82, -3.16, .52), point(side * .82, -3.16, 1.66), .027, 8)
      box(ivory, side * .925, 0, 1.64, .04, 7.66, .105)
      box(aluminum, side * .916, 0, 2.56, .057, 7.37, .044)
      for (let i = 0; i < 8; i++) {
        const z = -3.25 + .925 * i
        pane(glass, side * .93, z, 2.19, .826, .647, side * Math.PI / 2)
      }
      for (let i = 0; i < 6; i++) {
        pane(glass, side * .917, -2.51 + i * .946, 1.258, .854, .562, side * Math.PI / 2)
      }
      pane(blind, side * .95, -.12, 1.69, 2.27, .46, side * Math.PI / 2)
      wheel(side, -2.31, .438); wheel(side, 2.65, .438)
    }
    for (const end of [-1, 1]) {
      for (const side of [-1, 1]) pane(glass, side * .405, end * 4.023, 2.18, .707, .584, end > 0 ? 0 : Math.PI)
    }
    pane(glass, -.46, 3.945, 1.207, .630, .453, 0)
    pane(glass, -.902, 3.44, 1.218, .68, .47, -Math.PI / 2)
    pane(blind, 0, 4.027, 1.73, 1.38, .31, 0)
    box(navy, .28, 4.031, .78, .76, .055, .39)
    for (let i = 0; i < 10; i++) box(aluminum, -.05 + i * .075, 4.066, .78, .016, .020, .365)
    for (const x of [-.71, .70]) {
      batch.rod(ivory, point(x, 4.002, .75), point(x, 4.061, .75), .108, 16)
      box(red, x, -4.00, .60, .13, .03, .16)
    }
    shell(aluminum, 0, 4.015, .479, 1.78, .17, .10, .044)
    batch.add(ivory, coachRoof(), pose(0, 0, 0))
    for (const z of [-1.8, 1.85]) shell(ivory, 0, z, 2.918, .54, .42, .10, .046)
    return
  }
  // A low-bed hauler has twin rear axles, open loading skids, chrome
  // running boards and a ribbed cab face. The cargo shares the racing castings.
  box(tire, 0, -.07, .40, 1.39, 7.95, .31)
  shell(red, 0, -.90, .69, 1.88, 6.55, .265, .085)
  box(aluminum, 0, -.90, .851, 1.91, 6.54, .095)
  for (const x of [-.68, .68]) {
    box(tire, x, -.88, .906, .277, 6.06, .026)
    box(aluminum, x, -3.96, .89, .39, .58, .10)
  }
  shell(red, 0, 3.18, .94, 1.87, 1.80, 1.07, .22)
  shell(red, 0, 3.27, 1.56, 1.77, 1.55, .72, .19)
  for (const side of [-1, 1]) {
    pane(pool.glass, side * .897, 3.27, 1.60, 1.10, .426, side * Math.PI / 2)
    box(aluminum, side * .907, 3.60, 1.61, .016, .036, .41)
    box(aluminum, side * .945, 3.0, 1.15, .022, .21, .040)
    box(aluminum, side * .883, 2.78, .504, .26, .75, .098)
    batch.rod(aluminum, point(side * .86, 3.65, 1.40), point(side * 1.025, 3.66, 1.55), .021)
    shell(aluminum, side * 1.035, 3.68, 1.60, .063, .135, .205, .022)
    for (const z of [-3.01, -1.95, 3.02]) wheel(side, z, .40)
  }
  shell(ivory, 0, 3.26, 1.94, 1.79, 1.62, .20, .093)
  for (const side of [-1, 1]) {
    pane(pool.glass, side * .399, 4.05, 1.60, .72, .43, 0)
    batch.rod(ivory, point(side * .718, 4.06, .98), point(side * .718, 4.12, .98), .103, 16)
  }
  box(navy, 0, 4.083, 1.00, 1.02, .049, .352)
  for (let j = 0; j < 4; j++) box(aluminum, 0, 4.113, .87 + j * .077, .973, .020, .027)
  shell(aluminum, 0, 4.057, .63, 1.82, .18, .156, .06)
  for (const [i, z] of [-2.39, .603].entries()) pool.park(batch, point(0, z, .921), yaw, i + 3, 2.73)
}
