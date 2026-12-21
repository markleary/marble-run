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
    if (!localStorage.getItem('marble-run:setup:v2')) {
      localStorage.setItem('marble-run:setup:v2', JSON.stringify({ course: 'santa', count: 6, entries }))
    }
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = array => {
      random(array)
      if (array instanceof Uint32Array && array.length === 1) array[0] = window.seed ?? 1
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
  console.log('Passed opt-in, stalled pack, offline story playback, mute and restart')

  // Two real wins by entrant two, from different start slots with the mic off.
  await toggle.tap()
  await page.evaluate(() => {
    const entries = [{ name: 'Lemon', livery: 1 }, { name: 'Skye', livery: 3 }]
    localStorage.setItem('marble-run:setup:v2', JSON.stringify({ course: 'prism', count: 2, entries }))
  })
  await page.reload()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  const fastForward = () => page.evaluate(() => {
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = callback => frame(t => callback(t * 12))
  })
  await fastForward()
  const button = name => page.getByRole('button', { name, exact: true })
  for (const seed of [2, 1]) {
    await page.evaluate(seed => { window.seed = seed }, seed)
    await button(seed === 2 ? 'Start race' : 'Race again').tap()
    assert.equal(await page.locator('body[data-view="results"] .winner-card h2').textContent(), 'Skye')
  }
  const reset = async scope => {
    await button('Standings').tap()
    await button(scope).tap()
    if (scope === 'Session') assert.equal(await page.locator('.race-count').textContent(), '2 races in this tab')
    const name = 'Reset ' + scope.toLowerCase()
    await button(name).tap()
    await page.getByRole('dialog', { name: name + ' standings?' }).getByRole('button', { name }).tap()
    await page.locator('.standings-empty').waitFor()
    await button('Close standings').tap()
  }
  // Reload returns the clock to real time. Only the session reset clears the streak.
  await page.reload()
  await reset('All-time')
  await toggle.tap()
  await start.tap()
  await calls(1)
  assert.equal(await page.evaluate(() => window.calls[0].key), 'double/3')
  await page.waitForFunction(() => window.calls[0].end)
  await page.reload()
  await reset('Session')
  await start.tap()
  await calls(1)
  assert.match(await page.evaluate(() => window.calls[0].key), /^start(\/2)?$/)
  console.log('Passed offline Azure streak after reload and all-time reset, ordinary opener after session reset')

  // Skye wins the race, but Lemon's two previous wins secure the title.
  const saveFinale = () => page.evaluate(() => {
    localStorage.setItem('marble-run:grand-prix:v1', JSON.stringify({
      id: 'test-123', title: 'My Cup',
      racers: [
        { name: 'Lemon', id: 'marble-0', color: '#edae17', symbol: 1, marked: true },
        { name: 'Skye', id: 'marble-1', color: '#168bd2', symbol: 3, marked: false },
      ],
      rounds: Array(3).fill({ course: 'prism', format: 'endurance' }),
      results: Array(2).fill(['marble-0', 'marble-1']),
    }))
  })
  for (const seed of [30, 1]) {
    await saveFinale()
    await page.reload()
    // Seed 30 puts both crossings (35.88 and 36.14) in one frame from
    // 35.805 to 36.190. Seed 1 separates the crossings by 4.75 seconds.
    await page.evaluate(seed => {
      window.seed = seed
      const frame = window.requestAnimationFrame.bind(window)
      let last, now = 0
      window.requestAnimationFrame = callback => frame(t => {
        if (t !== last) { last = t; now += 385 }
        callback(now)
      })
    }, seed)
    await button('Resume Grand Prix').tap()
    await calls(1)
    assert.equal(await page.evaluate(() => window.calls[0].key), 'cupFinal')
    await page.waitForFunction(() => window.calls.some(call => call.key.startsWith('champion/')),
      undefined, { timeout: 90000 })
    const finale = await page.evaluate(() => window.calls)
    const results = finale.filter(call => /^(win|narrow|champion)\//.test(call.key))
    assert.deepEqual(results.map(call => call.key), ['win/3', 'champion/1'])
    assert(finale.slice(0, -1).every(call => call.end <= finale.at(-1).started), 'Champion call must not overlap')
    console.log('Offline finale', seed, results)
  }
  assert.equal(requests.length, Object.keys(index).length)
  assert.deepEqual(errors, [])
  console.log('Passed offline Grand Prix finale and Golden yellow championship call')
} finally {
  await browser.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
