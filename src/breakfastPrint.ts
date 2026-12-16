import * as THREE from 'three'
import { canvasTexture, material, woodTexture } from './sceneryKit'
import type { CourseTrack, Section } from './courseGeometry'
import { beaters, bowlExit, butter, paddles, rollingPin, toasterLip, tray } from './courses/breakfastObstacles'

type Paint = CanvasRenderingContext2D
const red = '#c53e30', teal = '#087e81', cream = '#fff2cf', egg = '#ffbb19', cocoa = '#683423'
const tau = Math.PI * 2

function dot(c: Paint, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath(); c.arc(x, y, r, 0, tau); c.fill()
}

function friedEgg(c: Paint, x: number, y: number) {
  c.save()
  c.translate(x, y)
  c.beginPath()
  for (let i = 0; i <= 72; i++) {
    const a = tau * i / 72, r = 65 + Math.sin(3 * a) * 6 + Math.sin(5 * a + 2) * 5
    c.lineTo(1.19 * r * Math.cos(a), r * Math.sin(a))
  }
  c.fillStyle = '#fffaf0'; c.fill()
  dot(c, -3, 1, 44, '#dc6e18')
  dot(c, -3, -3, 42, egg)
  dot(c, -21, -25, 7, cream)
  for (const dx of [-15, 15]) dot(c, dx - 3, -6, 4.3, cocoa)
  c.beginPath(); c.arc(-3, 1, 19, .19 * Math.PI, .81 * Math.PI)
  c.lineWidth = 5; c.strokeStyle = cocoa; c.lineCap = 'round'; c.stroke()
  c.restore()
}

export function breakfastSign(finish: boolean) {
  const sign = material('#ffffff', .49)
  sign.map = canvasTexture(1280, 224, c => {
    c.fillStyle = red; c.fillRect(0, 0, 1280, 224)
    c.fillStyle = cream
    c.beginPath(); c.roundRect(12, 10, 1256, 204, 52); c.fill()
    c.fillStyle = teal
    c.beginPath(); c.roundRect(18, 16, 1244, 192, 46); c.fill()
    for (const side of [-1, 1]) {
      const at = (dx: number) => 640 + side * dx
      if (finish) {
        c.fillStyle = cream
        for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
          if ((i + j) % 2 === 0) c.fillRect(at(431 + i * 32), 48 + j * 32, 32 * side, 32)
        }
      } else friedEgg(c, at(507), 112)
      c.fillStyle = egg
      for (let i = -1; i <= 1; i++) {
        c.fillRect(at(340), 104 + i * 32, side * (72 - Math.abs(i) * 22), 16)
      }
    }
    c.textAlign = 'center'
    c.font = 'italic 900 171px "Arial Black", Arial, sans-serif'
    const label = finish ? 'FINISH' : 'START'
    c.fillStyle = '#174343'; c.fillText(label, 643, 181, 636)
    c.fillStyle = cream; c.fillText(label, 637, 171, 636)
  })
  sign.emissiveMap = sign.map
  sign.emissive.set('#ffffff'); sign.emissiveIntensity = .28
  return sign
}

function chevron(c: Paint, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x, y - r); c.lineTo(x + .66 * r, y); c.lineTo(x, y + r)
  c.lineTo(x + .49 * r, y + r); c.lineTo(x + 1.15 * r, y); c.lineTo(x + .49 * r, y - r); c.fill()
}

function gingham(c: Paint, length: number, w: number, color: string) {
  const n = Math.round(length / .64) * 2, step = length / n
  for (const side of [-1, 1]) {
    const edge = side * w
    c.fillStyle = cream; c.fillRect(0, edge, length, -side * .68)
    c.fillStyle = color; c.fillRect(0, edge - side * .73, length, -side * .059)
    c.globalAlpha = .67
    c.fillRect(0, edge, length, -side * .34)
    for (let i = 0; i < n; i += 2) c.fillRect(i * step, edge, step, -side * .68)
    c.globalAlpha = 1
  }
}

function metal(c: Paint, length: number, w: number) {
  const gradient = c.createLinearGradient(0, -w, 0, w)
  for (const [t, color] of [[0, '#7f8d92'], [.07, '#ebecdf'], [.23, '#a7b8bf'], [.66, '#e1e3da'],
    [.86, '#a6b4b7'], [.96, '#f3eee4'], [1, '#697784']] as const) gradient.addColorStop(t, color)
  c.fillStyle = gradient; c.fillRect(0, -w, length, 2 * w)
  for (let i = 0; i < 400; i++) {
    c.fillStyle = i % 2 ? '#28313117' : '#ffffff36'
    c.fillRect(0, -w + i * w / 200, length, .006 + .003 * Math.cos(2.4 * i))
  }
}

function slot(c: Paint, section: Section, kind: 'toaster' | 'spatula') {
  for (const plate of paddles) {
    if (plate.kind !== kind) continue
    const { width, length, lateral, s } = plate
    c.save()
    c.translate(s - section.start, lateral)
    if (kind === 'spatula') {
      // A steel shank riveted into a lacquered grip leads into the slotted blade.
      const neck = -length / 2
      const shine = c.createLinearGradient(0, -.37, 0, .37)
      shine.addColorStop(0, '#819293'); shine.addColorStop(.54, '#f3f9fa'); shine.addColorStop(1, '#768281')
      c.fillStyle = shine; c.fillRect(neck - 3, -.37, 3, .74)
      c.fillStyle = '#802d1d'
      c.beginPath(); c.roundRect(neck - 9.3, -.77, 6.9, 1.54, .61); c.fill()
      c.fillStyle = red
      c.beginPath(); c.roundRect(neck - 9.21, -.7, 6.72, 1.36, .59); c.fill()
      for (const dx of [3.1, 4.35, 8.47]) {
        dot(c, neck - dx, 0, .21, '#5b3028')
        dot(c, neck - dx, -.04, .17, cream)
      }
    }
    for (const [margin, color] of [[.16, '#343339'], [.095, '#f98b30'], [0, '#4a2d21']] as const) {
      c.fillStyle = color
      c.beginPath()
      c.roundRect(-length / 2 - margin, -width / 2 - margin, length + 2 * margin, width + 2 * margin, .35)
      c.fill()
    }
    c.restore()
  }
}

export function paddlePrint(toast: boolean) {
  const face = material('#ffffff', toast ? .72 : .34, toast ? .02 : .62)
  face.map = canvasTexture(384, 384, c => {
    if (toast) {
      const crumb = c.createRadialGradient(192, 192, 70, 192, 192, 215)
      crumb.addColorStop(0, '#ffda8d'); crumb.addColorStop(.6, '#f4ae4f'); crumb.addColorStop(1, '#bc5720')
      c.fillStyle = crumb; c.fillRect(0, 0, 384, 384)
      for (let i = 0; i < 900; i++) {
        dot(c, i * 157 % 384, (i * i * 23 + i * 11) % 383, 1.8 + Math.cos(i), i % 3 ? '#782a003b' : '#ffeea451')
      }
      for (let i = 0; i < 3; i++) chevron(c, 94 + i * 64, 192, 101, '#90340eb0')
    } else {
      c.translate(0, 192)
      metal(c, 384, 192)
      c.fillStyle = '#273f42'
      for (let i = -2; i <= 2; i++) {
        c.beginPath(); c.roundRect(56, i * 63 - 15, 265, 30, 15); c.fill()
      }
    }
  })
  return face
}

export function shortcutPrint() {
  return print(tray, tray.halfWidth, (c, len) => {
    const w = tray.halfWidth
    metal(c, len, w)
    for (const side of [-1, 1]) {
      c.fillStyle = teal; c.fillRect(0, side * w, len, -.58 * side)
      c.fillStyle = egg; c.fillRect(0, side * (w - .6), len, -.11 * side)
      for (let x = .4; x < len; x += .62) chevron(c, x, side * (w - .28), .21, cream)
    }
  })
}

// Use track distance and lateral offset as drawing coordinates. Markings are
// baked into each surface so they follow even steep banks without a decal layer.
function print(section: Pick<Section, 'start' | 'end'>, w: number, paint: (c: Paint, length: number) => void) {
  const { start, end } = section, length = end - start
  const m = material('#ffffff', .4)
  const resolution = Math.ceil(length * 32)
  const map = m.map = canvasTexture(resolution, 320, c => {
    c.translate(0, 160)
    c.scale(resolution / length, 160 / w)
    paint(c, length)
  })
  map.repeat.set(4 / length, -1.6 / (2 * w))
  map.offset.set(-start / length, 1)
  return m
}

export function breakfastPrint(track: CourseTrack) {
  const [grid, toaster, pancakes, alley, bend, pin, milk, bowl, spatula, finish] = track.sections
  const w = track.halfWidth
  const lane = print(grid, w, (c, len) => {
    c.fillStyle = cream; c.fillRect(0, -w, len, 2 * w)
    for (let i = 0; i < track.laneCount; i++) {
      const mid = (i + .5) * track.laneWidth - w
      c.fillStyle = i % 2 ? '#74c5bf' : '#95d5cb'
      c.beginPath(); c.roundRect(-1, mid - .71, len - 2, 1.42, .7); c.fill()
      for (const x of [2.5, 8, 13.5]) {
        for (const dx of [0, .54]) chevron(c, x + dx, mid, .49, cream)
      }
      dot(c, len - 4, mid, .41, cream)
      dot(c, len - 4, mid, .29, egg)
    }
  })
  const chrome = print(toaster, w, (c, len) => {
    metal(c, len, w)
    gingham(c, len, w, red)
    slot(c, toaster, 'toaster')
    c.fillStyle = red; c.fillRect(toasterLip - .4 - toaster.start, -w, .8, 2 * w)
    for (let y = -4; y <= 4; y++) chevron(c, toasterLip - .3 - toaster.start, y, .44, cream)
  })
  chrome.metalness = .58
  const grain = woodTexture()
  const board = (section: Section, trim: string) => print(section, w, (c, len) => {
    const n = Math.round(len / 9)
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      c.drawImage(grain.image, i * len / n, w * (j / 2 - 1), len / n + .09, w / 2 + .02)
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#fff5da5e' : '#fff5da45'
      c.fillRect(0, w * (i / 4 - 1), len, w / 4)
      c.fillStyle = '#7b35194d'
      c.fillRect(0, w * (i / 4 - 1), len, .022)
    }
    gingham(c, len, w, trim)
    if (section === pancakes) for (const patch of butter) {
      const x = patch.start - pancakes.start, dx = patch.end - patch.start
      const melt = c.createLinearGradient(x, 0, x + dx, 0)
      melt.addColorStop(0, '#ffe976'); melt.addColorStop(.18, '#fff3ac')
      melt.addColorStop(.39, '#ffdb52'); melt.addColorStop(1, '#f6bc27')
      c.fillStyle = melt
      c.beginPath(); c.roundRect(x, -w + .4, dx, 2 * w - .8, 1); c.fill()
      c.lineWidth = .08; c.strokeStyle = '#fff6bc'; c.stroke()
      for (let i = 0; i < 15; i++) dot(c, (i % 2 ? x : x + dx) + .45 * Math.sin(i), .49 * (i - 7), .06 + .055 * (i % 4), '#ffe992')
      for (const y of [-2.9, 0, 2.9]) for (let i = -1; i <= 1; i++) chevron(c, x + dx / 2 + .7 * i - .36, y, .68, cream)
    }
    if (section === pin) {
      const x = rollingPin.s - pin.start
      for (let i = 0; i < 15; i++) {
        c.fillStyle = '#fff6e9a4'
        c.fillRect(x - 1, (i - 7) * .52, 2, .26)
      }
    }
    if (section === spatula) slot(c, spatula, 'spatula')
  })
  const batter = print(alley, w, (c, len) => {
    c.fillStyle = '#a9ded8'; c.fillRect(0, -w, len, w * 2)
    gingham(c, len, w, teal)
    for (const b of beaters) {
      const x = b.s - alley.start, r = b.reach + b.radius
      dot(c, x, b.lateral, r + .13, cream)
      dot(c, x, b.lateral, r + .06, teal)
      dot(c, x, b.lateral, r, '#fff8ea')
      dot(c, x, b.lateral, .8, egg)
      for (let i = -1; i <= 1; i++) chevron(c, x + i * .86 - .4, -Math.sign(b.lateral) * 2.62, .72, teal)
    }
  })
  const porcelain = (section: Section) => print(section, w, (c, len) => {
    c.fillStyle = '#fff8e4'; c.fillRect(0, -w, len, w * 2)
    for (const side of [-1, 1]) {
      const line = (dy: number, width: number, color: string) => {
        c.fillStyle = color; c.fillRect(0, side * (w - dy), len, -side * width)
      }
      line(0, .25, teal); line(.28, .065, egg); line(.93, .065, teal)
      const n = Math.round(len / 1.13)
      for (let i = 0; i < n; i++) {
        const x = (i + .5) * len / n, y = side * (w - .63)
        dot(c, x, y, .22, [red, teal, '#f49b38'][i % 3])
        dot(c, x, y, .09, cream)
      }
    }
    if (section === bowl) {
      const x = bowlExit.start - bowl.start
      c.fillStyle = teal
      c.beginPath(); c.roundRect(x, -.23, len - x - .4, .46, .23); c.fill()
      for (const y of [-2.4, 2.4]) {
        for (let i = x; i < len - 3; i += 8) chevron(c, i, y, .9, y > 0 ? teal : red)
      }
    }
  })
  const steel = print(finish, w, (c, len) => {
    metal(c, len, w)
    gingham(c, len, w, red)
    const x = track.finishS - finish.start, step = w / 10
    for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) {
      c.fillStyle = (i + j) % 2 ? '#152e32' : '#fffdf9'
      c.fillRect(x + j * step, -w + i * step, step + .01, step + .01)
    }
  })
  steel.metalness = .5
  const decks = [lane, chrome, board(pancakes, red), batter, board(bend, teal),
    board(pin, red), porcelain(milk), porcelain(bowl), board(spatula, teal), steel]
  grain.dispose()
  return decks
}
