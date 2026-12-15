import { canvasTexture } from './sceneryKit'

type Ink = CanvasRenderingContext2D
export const ink = '#100e32', pink = '#ff326e', aqua = '#3ff7ff', gold = '#ffb344', cream = '#fff8c9'
const tau = Math.PI * 2

function polygon(c: Ink, points: number[], color: string) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function star(c: Ink, x: number, y: number, r: number, color: string) {
  polygon(c, [x, y - r, x + .18 * r, y - .18 * r, x + r * .8, y, x + .18 * r, y + .18 * r,
    x, y + r, x - .18 * r, y + .18 * r, x - r * .8, y, x - .18 * r, y - .18 * r], color)
}

// Cut vinyl logo. Use the same letter outlines on the molded launch gate and the backglass.
const glyphs = {
  T: [0, 0, 78, 0, 78, 25, 54, 25, 54, 100, 24, 100, 24, 25, 0, 25],
  I: [0, 0, 32, 0, 32, 100, 0, 100],
  L: [0, 0, 30, 0, 30, 75, 65, 75, 65, 100, 0, 100],
  C: [16, 0, 78, 0, 78, 25, 33, 25, 29, 29, 29, 71, 33, 75, 78, 75, 78, 100, 16, 100, 0, 84, 0, 16],
  Y: [0, 0, 32, 0, 46, 34, 61, 0, 93, 0, 62, 59, 62, 100, 31, 100, 31, 59],
}
function logo(c: Ink, x: number, y: number, scale: number) {
  c.save()
  c.translate(x, y)
  c.transform(scale, -.05 * scale, -.24 * scale, scale, 0, 0)
  c.translate(-310, -50)
  c.beginPath()
  let left = 0
  for (const [i, letter] of [...'TILTCITY'].entries()) {
    if (i === 4) left += 45
    const path = glyphs[letter as keyof typeof glyphs]
    c.moveTo(left + path[0], path[1])
    for (let j = 2; j < path.length; j += 2) c.lineTo(left + path[j], path[j + 1])
    c.closePath()
    left += Math.max(...path.filter((_, i) => !(i % 2))) + 9
  }
  c.lineJoin = 'round'
  c.shadowColor = '#ff2472'; c.shadowBlur = scale * 12
  for (const [edge, width] of [[aqua, 19], [ink, 16], ['#e71869', 12], [ink, 7], [cream, 2]] as const) {
    c.strokeStyle = edge; c.lineWidth = width; c.stroke()
    c.shadowBlur = 0
  }
  const foil = c.createLinearGradient(0, 0, 0, 100)
  for (const [t, color] of [[0, '#ffffff'], [.4, '#ffef8b'], [.48, '#ffbb39'], [.49, '#ff7947'],
    [.9, '#ff3580'], [1, '#fff3ba']] as const) foil.addColorStop(t, color)
  c.fillStyle = foil; c.fill()
  for (const [a, b] of [[26, 3], [163, 72], [408, 24], [576, 2]]) star(c, a, b, 17, '#ffffff')
  c.restore()
}

export function backglass() {
  return canvasTexture(1536, 576, c => {
    const sky = c.createLinearGradient(0, 0, 0, 576)
    for (const [a, color] of [[0, '#0d0d32'], [.28, '#372283'], [.55, '#bb267b'], [.75, '#ff6747'], [1, '#200d47']] as const)
      sky.addColorStop(a, color)
    c.fillStyle = sky; c.fillRect(0, 0, 1536, 576)
    for (let i = 0; i < 57; i++) star(c, 18 + (i * 229 % 1500), 18 + (i * 121 % 260), 2 + i % 8, '#faecff')
    c.save()
    c.beginPath(); c.arc(768, 333, 312, 0, tau); c.clip()
    const sun = c.createLinearGradient(0, 22, 0, 450)
    sun.addColorStop(0, '#fff798'); sun.addColorStop(.38, '#ff994a'); sun.addColorStop(1, '#ee1478')
    c.fillStyle = sun
    for (let i = 0; i < 15; i++) c.fillRect(450, 20 + i * 31, 636, 31 - i)
    c.restore()
    // Offset windows and stepped roof lines on two layers of painted skyscrapers.
    for (let tier = 0; tier < 2; tier++) {
      for (let i = 0; i < 42; i++) {
        const x = i * 38 - tier * 17
        const h = 150 + (i * 77 + i ** 2 * 13 + tier * 49) % 137 + 84 * Math.cos(x / 237) ** 2 - tier * 93
        c.fillStyle = tier ? ink : '#452678'
        c.fillRect(x, 576 - h, 39, h)
        if (i % 3) c.fillRect(x + 8, 552 - h, 24, 25)
        if (i % 3 === 1) {
          c.fillRect(x + 20, 515 - h, 3, 40)
          star(c, x + 21, 515 - h, 8, '#ff86ae')
        }
        c.fillStyle = tier ? '#6f53bf' : '#b051a4'; c.fillRect(x, 576 - h, 4, h)
        for (let j = 0; j < 3; j++) for (let y = 584 - h; y < 567; y += 14) {
          c.fillStyle = (i * 7 + j * 19 + y) % 17 < 8 ? (tier ? '#52c6df' : '#ffab68') : '#06093344'
          c.fillRect(x + 8 + 10 * j, y, 6, 6)
        }
      }
    }
    for (const sign of [1, -1]) {
      c.save()
      c.translate(768, 0); c.scale(sign, 1)
      for (let i = 0; i < 3; i++) {
        const x = 722 - i * 23
        polygon(c, [331, 363, x - 94, 363, x, 258, 507, 303], ink)
        polygon(c, [336, 351, x - 89, 351, x - 24, 277, 490, 309], [pink, gold, aqua][i])
        c.translate(0, 44)
      }
      c.restore()
    }
    logo(c, 768, 252, 1.84)
    c.fillStyle = ink; c.fillRect(0, 531, 1536, 45)
    c.fillStyle = aqua; c.fillRect(0, 531, 1536, 5)
    for (let x = 24; x < 1536; x += 21) star(c, x, 555, 7, x % 2 ? gold : pink)
    c.strokeStyle = gold; c.lineWidth = 5; c.strokeRect(4, 4, 1528, 568)
  })
}

export function gatePrint(finish: boolean) {
  return canvasTexture(1024, 176, c => {
    c.fillStyle = ink; c.fillRect(0, 0, 1024, 176)
    for (const dir of [1, -1]) {
      c.save(); c.translate(512, 88); c.scale(dir, 1)
      for (const y of [-69, 62]) {
        c.fillStyle = dir === 1 ? aqua : pink
        c.fillRect(0, y, 503, 6)
      }
      for (let i = 0; i < 3; i++) {
        const x = 306 + i * 63
        polygon(c, [x, 0, x + 47, -49, x + 95, -49, x + 48, 0, x + 95, 49, x + 47, 49], [gold, pink, aqua][i])
      }
      c.restore()
    }
    if (!finish) logo(c, 512, 88, .85)
    else {
      c.font = 'italic 900 134px Arial, sans-serif'; c.textAlign = 'center'
      c.fillStyle = pink; c.fillText('FINISH', 509, 139)
      c.fillStyle = cream; c.fillText('FINISH', 515, 134)
    }
  })
}

// A quiet center leaves the field readable. The pinstripe borders carry the speed marks.
export function deckPrint(kind: 'grid' | 'alley' | 'curve' | 'bonus') {
  return canvasTexture(1024, 512, c => {
    const cool = kind === 'alley' || kind === 'bonus', edge = cool ? aqua : pink
    const base = c.createLinearGradient(0, 0, 0, 512)
    base.addColorStop(0, ink); base.addColorStop(.17, cool ? '#23386e' : '#382956')
    base.addColorStop(.5, cool ? '#246179' : '#584675')
    base.addColorStop(.83, cool ? '#23386e' : '#382956'); base.addColorStop(1, ink)
    c.fillStyle = base; c.fillRect(0, 0, 1024, 512)
    if (kind === 'grid') {
      for (let i = 0; i < 6; i++) {
        c.save(); c.translate(0, (i + .5) * 512 / 6)
        const color = [aqua, pink, gold][i % 3]
        c.fillStyle = color; c.globalAlpha = .24; c.fillRect(0, -42, 1024, 84); c.globalAlpha = 1
        c.fillRect(0, -41, 1024, 3); c.fillRect(0, 38, 1024, 3)
        for (let x = 190; x < 985; x += 201) {
          polygon(c, [x - 75, -24, x, -24, x + 32, 0, x, 24, x - 75, 24, x - 24, 0], ink)
          polygon(c, [x - 31, -19, x, -19, x + 24, 0, x, 19, x - 31, 19, x - 6, 0], color)
        }
        c.restore()
      }
      return
    }
    for (let x = 0; x < 1024; x += 64) for (let y = 0; y < 512; y += 64) {
      c.strokeStyle = '#99bbff21'; c.lineWidth = 1
      c.strokeRect(x, y, 64, 64)
      c.fillStyle = '#ffffff33'; c.fillRect(x - 1, y - 1, 3, 3)
    }
    for (let i = 0; i < 26; i++) star(c, 18 + i * 239 % 986, 66 + i * 61 % 381, 3 + i % 7, '#c0fafc5e')
    if (kind !== 'bonus') {
      c.save(); c.globalAlpha = .24
      for (const [x, y, size] of [[321, 228, 120], [768, 277, 81]]) {
        c.strokeStyle = edge; c.lineWidth = 3
        c.beginPath(); c.arc(x, y, size, 0, tau); c.stroke()
        star(c, x, y, size * .97, edge)
        star(c, x, y, size * .66, ink)
      }
      c.restore()
    }
    for (const side of [1, -1]) {
      c.save()
      if (side < 0) { c.translate(0, 512); c.scale(1, -1) }
      c.fillStyle = ink; c.fillRect(0, 0, 1024, 41)
      c.fillStyle = edge; c.fillRect(0, 3, 1024, 6); c.fillRect(0, 38, 1024, 3)
      c.fillStyle = gold; c.fillRect(0, 45, 1024, 1.8)
      for (let x = 0; x < 1024; x += 128) {
        c.fillStyle = '#9373bd'; c.fillRect(x + 1, 22, 31, 2)
        for (let i = 0; i < 3; i++) {
          const a = x + 38 + i * 27
          polygon(c, [a, 12, a + 12, 12, a + 28, 23, a + 12, 34, a, 34, a + 15, 23], [pink, gold, edge][i])
        }
      }
      c.restore()
    }
  })
}
