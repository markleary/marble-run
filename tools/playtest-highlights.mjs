import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import index from '../src/viraj.json' with { type: 'json' }

const server = await preview({ base: '/marble-run/', preview: { host: '127.0.0.1', port: 0 } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/marble-run/'
const browser = await chromium.launch({ executablePath: process.env.MARBLE_CHROME, args: ['--enable-unsafe-swiftshader'] })
const pack = readFileSync('public/viraj/obstacles.bin')
const stoneCalls = index.obstacles.lines['hit/stone/3'].map(([offset, length]) =>
  createHash('sha256').update(pack.subarray(offset, offset + length)).digest('hex'))

async function race(course, seed, mobile = false) {
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(({ course, seed, stoneCalls }) => {
    const entries = [1, 3, 4, 0, 2, 5].map((livery, i) => ({ livery, name: i === 1 ? 'Blue Jay' : 'Racer ' + (i + 1) }))
    localStorage.setItem('marble-run:setup:v2', JSON.stringify({ course, count: course === 'prism' ? 2 : 6, entries }))
    if (course === 'frostline') localStorage.setItem('marble-run:commentary:v1', 'on')
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = array => {
      random(array)
      if (array instanceof Uint32Array && array.length === 1) array[0] = window.seed ?? seed
      return array
    }
    // Advance the game clock without skipping fixed steps. Use a finer step for replay shots.
    let now = 100
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = cb => frame(() => {
      now += document.body.dataset.view === 'replay' ? window.step ?? 60 : 390
      cb(now)
    })
    // Watch the actual Web Audio source, including the chosen livery, rather than a text cue.
    const labels = new WeakSet()
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (bytes) {
      const hash = await crypto.subtle.digest('SHA-256', bytes)
      const buffer = await decode.call(this, bytes)
      if (stoneCalls.includes(Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join(''))) labels.add(buffer)
      return buffer
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      if (document.body.dataset.view === 'replay' && labels.has(this.buffer)) {
        window.stone = { speed: this.playbackRate.value, at: document.querySelector('.replay-progress').value }
        this.addEventListener('ended', () => { window.stone.ended = true })
      }
    }
  }, { course, seed, stoneCalls })
  const click = selector => page.locator(selector).click()
  const view = value => page.locator('body[data-view="' + value + '"]').waitFor({ timeout: 90000 })
  const shot = name => page.screenshot({ path: 'test-results/highlights/' + name + '.png', scale: 'css' })
  const progress = () => page.locator('.replay-progress').evaluate(el => el.value)
  const snapshot = () => page.evaluate(() => ({
    order: document.querySelector('.finish-order').innerText,
    session: { ...sessionStorage }, saved: { ...localStorage },
  }))
  const choose = async title => {
    await click('.replay-list-button')
    await page.locator('.replay-list button', { hasText: title }).click()
    await page.locator('.replay-title', { hasText: title }).waitFor()
  }
  await page.goto(url)
  if (course === 'frostline') await page.getByRole('button', { name: 'Grand Prix', exact: true }).click()
  await click('.start-button')
  await view('results')
  const before = await snapshot()
  await shot(course + '-results')
  await click('.watch-highlights')
  await view('replay')
  if (course === 'frostline') {
    assert.equal(JSON.parse(before.saved['marble-run:grand-prix:v1']).results.length, 1)
    await click('.replay-pause')
    const held = await progress()
    await page.waitForTimeout(250)
    assert.equal(await progress(), held)
    await click('.replay-pause')
    await click('.replay-next')
    assert.equal(await page.locator('.replay-title').innerText().then(t => t.toLowerCase()), 'pass for the win')
    await click('.replay-previous')
    await click('.replay-list-button')
    await shot('clips')
    await page.getByRole('button', { name: 'Close highlights list' }).click()
    await choose('Biggest collision')
    assert.match(await page.locator('.replay-summary').textContent(), /Blue Jay.*Curling stone.*9\.08/s)
    await page.waitForFunction(() => window.stone)
    await shot('stone')
    const call = await page.evaluate(() => window.stone)
    assert.equal(call.speed, 1)
    assert(call.at >= .35 && call.at < .5)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.stone.ended)
    await view('results')
    assert.deepEqual(await snapshot(), before)
    await click('.watch-highlights')
    await page.evaluate(() => { window.step = 330 })
    await view('results')
    assert.deepEqual(await snapshot(), before)
    await click('.rematch-button')
    await view('countdown')
  } else if (course === 'prism') {
    await page.locator('.replay-speed', { hasText: 'Freeze frame' }).waitFor()
    await shot('photo')
    await view('results')
    assert.deepEqual(await snapshot(), before)
    await page.evaluate(() => { window.seed = 5 })
    await click('.rematch-button')
    await view('results')
    assert.equal(await page.locator('.watch-highlights').count(), 0)
  } else {
    const title = { afterglow: 'Closest elimination', tilt: 'Last to first', orrery: 'Longest jump' }[course]
    await choose(title)
    if (course === 'tilt') {
      await page.locator('.replay-detail', { hasText: 'In last place' }).waitFor()
      await shot('last')
      await page.locator('.replay-detail', { hasText: 'Gained 5 places' }).waitFor()
    }
    await page.waitForFunction(() => document.querySelector('.replay-progress').value > .44)
    await shot(course)
    await click('.replay-exit')
    await view('results')
    assert.deepEqual(await snapshot(), before)
  }
  assert.deepEqual(errors, [])
  console.log(course, mobile ? 'portrait' : 'desktop', 'passed')
  await page.close()
}

try {
  await race('frostline', 2)
  await race('prism', 34, true)
  await race('afterglow', 17, true)
  await race('orrery', 30)
  await race('tilt', 22)
} finally {
  await browser.close()
  server.httpServer.close()
}
