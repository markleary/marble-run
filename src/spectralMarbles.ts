import { canvasTexture } from './sceneryKit'
import type { Racer } from './ui'

export function spectralPaint(racer: Racer) {
  return canvasTexture(512, 256, c => {
    c.fillStyle = racer.color
    c.fillRect(0, 0, 512, 256)
    // Broad cells survive minification as the camera pulls away from the pack.
    c.strokeStyle = 'rgba(255,255,255,.41)'
    c.lineWidth = 1.8
    const r = 512 / 24
    for (let x = -1; x < 18; x++) for (let y = -1; y < 9; y++) {
      const cx = x * r * 1.5, cy = (2 * y + (x & 1)) * 18
      c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx - r / 2, cy - 18)
      c.lineTo(cx + r / 2, cy - 18); c.lineTo(cx + r, cy); c.stroke()
    }
    for (const x of [100, 356]) {
      c.fillStyle = '#10152c'; c.beginPath(); c.arc(x, 128, 35, 0, Math.PI * 2); c.fill()
      c.strokeStyle = '#def5ff'; c.lineWidth = 4; c.stroke()
      c.fillStyle = '#f5fcff'; c.font = 'bold 49px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillText(String(racer.symbol + 1), x, 129)
    }
  })
}
