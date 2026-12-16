import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import index from '../src/viraj.json' with { type: 'json' }

// Match the actual bytes decoded by Web Audio, including after offline relaunch.
const keys = {}
for (const [pack, { lines }] of Object.entries(index)) {
  const data = readFileSync('public/viraj/' + pack + '.bin')
  for (const [key, takes] of Object.entries(lines)) {
    for (const [offset, length] of takes) {
      const clip = data.subarray(offset, offset + length)
      keys[createHash('sha256').update(clip).digest('hex')] = key
    }
  }
}
const server = await preview({ base: '/marble-run/', preview: { host: '127.0.0.1', port: 0 } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/marble-run/'
const browser = await chromium.launch({ executablePath: process.env.MARBLE_CHROME, args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const requests = [], errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (r.url().includes('/viraj/')) requests.push(r.url()) })
  await page.addInitScript(keys => {
    const entries = [3, 2, 5, 0, 4, 1].map((livery, i) => ({ name: 'Guest ' + i, livery }))
    localStorage.setItem('marble-run:setup:v2', JSON.stringify({ course: 'santa', count: 6, entries }))
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = array => {
      random(array)
      if (array instanceof Uint32Array && array.length === 1) array[0] = 1
      return array
    }
    window.calls = []
    const labels = new WeakMap()
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (bytes) {
      const hash = await crypto.subtle.digest('SHA-256', bytes)
      const key = keys[Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')]
      const buffer = await decode.call(this, bytes)
      if (key) labels.set(buffer, key)
      return buffer
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      const key = labels.get(this.buffer)
      if (!key) return
      const call = { key, started: this.context.currentTime }
      this.addEventListener('ended', () => { call.end = this.context.currentTime })
      window.calls.push(call)
    }
  }, keys)
  const toggle = page.getByRole('button', { name: 'Commentary by Viraj' })
  const speaker = page.locator('.sound-button')
  const start = page.getByRole('button', { name: 'Start race' })
  const calls = n => page.waitForFunction(n => window.calls.length >= n, n, { timeout: 15000 })
  const stopped = async i => {
    await page.waitForFunction(i => window.calls[i].end !== undefined, i, { timeout: 1500 })
    assert(await page.evaluate(i => window.calls[i].end - window.calls[i].started < 1.5, i))
  }
  // Keep the start pack pending until the game plays the early leader from another pack.
  const { promise, resolve } = Promise.withResolvers()
  await page.route('**/viraj/broadcast.bin*', async route => { await promise; await route.continue() })
  await page.goto(url)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(requests.length, 0)
  await toggle.tap()
  await start.tap()
  await calls(1)
  assert.equal(await page.evaluate(() => window.calls[0].key), 'early/4')
  const recovered = page.waitForResponse(r => r.url().includes('/viraj/broadcast.bin') && r.ok())
  resolve()
  await (await recovered).finished()
  assert.equal(requests.length, Object.keys(index).length)
  await page.waitForFunction(async urls => {
    const cached = await Promise.all(urls.map(url => caches.match(url)))
    return cached.every(Boolean)
  }, requests)

  await page.context().setOffline(true)
  await page.reload()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await start.tap()
  await calls(1)
  assert.match(await page.evaluate(() => window.calls[0].key), /^start/)
  await toggle.tap()
  await stopped(0)
  await toggle.tap()
  await calls(2)
  await speaker.tap()
  await stopped(1)
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await speaker.tap()
  await calls(3)
  await page.getByRole('button', { name: 'Restart race' }).tap()
  await stopped(2)
  await calls(4)
  assert.match(await page.evaluate(() => window.calls[3].key), /^start/)
  // On this grid the field settles between the pinwheels and the parcel works.
  await page.waitForFunction(() => window.calls.slice(4).some(call => call.key === 'story' && call.end),
    undefined, { timeout: 45000 })
  const story = await page.evaluate(() => window.calls.slice(4).find(call => call.key === 'story'))
  assert(story.end - story.started > 4, 'The full anecdote should play from the offline pack')
  assert.equal(requests.length, Object.keys(index).length)
  assert.deepEqual(errors, [])
  console.log('Passed opt-in, stalled pack, offline story playback, mute and restart')
} finally {
  await browser.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
