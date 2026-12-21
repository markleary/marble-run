import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium, devices } from 'playwright'
import { preview } from 'vite'

const server = await preview({ base: '/marble-run/', preview: { host: '127.0.0.1', port: 0 } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/marble-run/'
const browser = await chromium.launch({ executablePath: process.env.MARBLE_CHROME, args: ['--enable-unsafe-swiftshader'] })
const key = 'marble-run:grand-prix:v1'

async function play(mobile) {
  const page = await browser.newPage(mobile
    ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }
    : { viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  // Speed up the clock, leaving every physics step and the production UI intact.
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = callback => frame(time => callback(time * 20))
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = array => {
      random(array)
      if (array instanceof Uint32Array && array.length === 1) array[0] = 17
      return array
    }
  })
  const button = name => page.getByRole('button', { name, exact: true })
  const click = name => button(name).click()
  const save = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  const capture = async name => {
    const path = resolve('test-results', 'grand-prix', (mobile ? 'phone-' : 'desktop-') + name + '.png')
    await page.screenshot({ path, scale: 'css' })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('.side-panel, .race-hud')].every(el => el.scrollWidth <= el.clientWidth + 1)), 'Horizontal overflow at ' + name)
  }
  const checkAwards = async (racers, name) => {
    const awards = page.locator('.race-award')
    const rows = await awards.all()
    assert(rows.length === 1 || rows.length === 2)
    for (const row of rows) {
      assert(await row.isVisible(), 'Awards must be visible without opening round details')
      const livery = await row.getAttribute('data-livery')
      const racer = racers.find(r => String(r.symbol) === livery)
      assert(racer, 'Award must belong to the current field')
      assert.equal(await row.locator('.award-name').textContent(), racer.name)
      assert.equal(await row.locator('.identity-dot').evaluate(dot => dot.style.getPropertyValue('--livery')), racer.color)
      assert((await row.locator('.award-title').innerText()).trim())
      assert((await row.locator('.award-detail').innerText()).trim())
    }
    if (name) {
      await awards.first().evaluate(row => row.scrollIntoView({ block: 'center' }))
      await capture(name + '-awards')
      await page.evaluate(() => document.querySelector('.side-panel').scrollTop = document.documentElement.scrollTop = 0)
    }
  }
  await page.goto(url)
  await click('Grand Prix')
  await page.locator('.start-button:enabled').waitFor()
  await click('6 marbles')
  await page.getByLabel('Player 1 name').fill('Lemon <3')
  await page.getByLabel('Player 1 color').selectOption('1')
  await page.evaluate(() => document.querySelector('.side-panel').scrollTop = document.documentElement.scrollTop = 0)
  await capture('sprint')
  if (mobile) {
    await click('Custom')
    assert(await button('Start Grand Prix').isDisabled())
    await page.getByLabel('Championship name').fill('Cup <4 & Friends')
    for (const course of ['prism','afterglow','wireworks']) {
      await page.getByLabel('Track to add').selectOption(course)
      await click('Add round')
    }
    await page.getByLabel('Round 2 format').selectOption('knockout')
    await click('Move round 2 up')
    await click('Remove round 3')
    assert.equal(await page.getByLabel('Round 1 format').inputValue(), 'knockout')
    await page.locator('.gp-picker').scrollIntoViewIfNeeded()
    await capture('custom')
  } else {
    for (const [name, count] of [['World Championship', 16], ['Midnight Cup', 4], ['Chaos Cup', 4], ['Knockout Masters', 6], ['Sprint Cup', 4]]) {
      await click(name)
      assert.equal(await page.locator('.gp-schedule li').count(), count)
    }
    // Preview a different track. Round one still needs to run on Frostline.
    await page.locator('[data-preview="prism"]').click()
  }
  const courses = mobile ? ['afterglow','prism'] : ['frostline','timber','wireworks','prism']
  await click('Start Grand Prix')
  await click('Restart race')
  assert.deepEqual((await save()).results, [])
  for (let i = 0; i < courses.length; i++) {
    if (i === 1) {
      await click('Back to setup')
      await page.reload()
      await click('Grand Prix')
      await click('Start Grand Prix')
      await click('Cancel')
      await page.getByLabel('Player 1 name').fill('Changed')
      await click('Resume Grand Prix')
    } else if (i) await click('Next race')
    await page.locator('body[data-view=race] .gp-ticker').waitFor()
    const current = await save()
    assert.deepEqual(current.rounds.map(r => r.course), courses)
    assert.equal(current.racers[0].name, 'Lemon <3')
    assert.equal(current.racers[0].symbol, 1)
    assert.equal(await page.locator('.running-order li').count(), 6)
    assert.equal(await page.locator('.gp-ticker b').textContent(), 'Round ' + (i + 1) + '/' + courses.length)
    const final = i === courses.length - 1
    if (final) {
      await page.getByText('Projected champion').waitFor()
      // Read the current marker synchronously. Each pass can replace the HUD
      // between a Playwright locator lookup and its geometry measurement.
      const marker = await page.waitForFunction(() => {
        if (document.querySelector('.race-clock').innerText < '0:08') return
        const dot = document.querySelector('.gp-ticker .identity-dot')
        return [dot.offsetWidth, dot.offsetHeight]
      })
      assert.deepEqual(await marker.jsonValue(), [11, 11])
      await capture('projection')
    }
    await page.locator('.gp-results').waitFor({ timeout: 120000 })
    const gp = await save()
    assert.equal(gp.results.length, i + 1)
    const scores = gp.racers.map(r => {
      const positions = gp.results.map(order => order.indexOf(r.id))
      const points = positions.reduce((sum, place) => sum + Math.max(3 - place, 0), 0)
      return { name: r.name, points, wins: positions.filter(p => p === 0).length, last: positions.at(-1) }
    }).sort((a, b) => b.points - a.points || b.wins - a.wins || a.last - b.last)
    assert.deepEqual(await page.locator('.gp-table li').evaluateAll(rows => rows.map(row => [
      row.children[2].textContent, +row.children[4].textContent, +row.children[5].lastChild.textContent,
    ])), scores.map(s => [s.name, s.wins, s.points]))
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('marble-run:finish:v1:')).length), i + 1)
    await page.waitForTimeout(800)
    await capture(final ? 'champion' : 'round-' + (i + 1))
    await checkAwards(gp.racers, final ? 'final' : i === 0 ? 'round' : undefined)
    if (mobile && !i) {
      await page.locator('.gp-round-result > summary').click()
      await page.getByText('Checkpoint splits').click()
      assert.equal(await page.locator('.split-detail').count(), 4)
      assert.equal(await page.locator('.finish-time').filter({ hasText: 'Out at CP' }).count(), 4)
    }
    if (final) {
      assert.equal(await page.locator('.gp-champion h2').textContent(), scores[0].name)
      assert.deepEqual(await page.locator('.gp-podium span').allTextContents(), scores.slice(0, 3).map(s => s.name))
      if (mobile) {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.setViewportSize({ width: 844, height: 390 })
        await page.waitForFunction(() => document.querySelector('.gp-champion').clientWidth > 500)
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        await capture('landscape')
        assert.equal(await page.locator('.gp-champion').evaluate(el => el.getAnimations({ subtree: true }).length), 0)
        await page.setViewportSize({ width: 390, height: 844 })
      }
    }
    console.log(mobile ? 'Custom' : 'Sprint', courses[i], 'passed')
  }
  if (mobile) {
    await click('Change setup')
    await click('Grand Prix')
    await click('Custom')
    assert.equal(await page.getByLabel('Championship name').inputValue(), 'Cup <4 & Friends')
    assert.equal(await page.getByLabel('Round 1 format').inputValue(), 'knockout')
    await click('Single race')
  } else {
    await click('Race cup again')
    const replay = await save()
    assert.deepEqual(replay.results, [])
    assert.equal(replay.racers[0].name, 'Lemon <3')
    // Simulate another tab advancing the same cup while this grid is in flight.
    replay.results.push(replay.racers.map(r => r.id))
    await page.evaluate(([key, gp]) => localStorage.setItem(key, JSON.stringify(gp)), [key, replay])
    await page.getByText(/Another tab changed/).waitFor()
    assert.equal(await page.locator('.race-award').count(), 0)
    assert.deepEqual(await save(), replay)
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('marble-run:finish:v1:')).length), 4)
    await click('Grand Prix')
    await click('Start Grand Prix')
    await click('Replace')
    await page.locator('body[data-view=countdown]').waitFor()
    assert.notEqual((await save()).id, replay.id)
    await page.reload()
    await page.locator('.track-picker [data-course="orrery"]').click()
  }
  const cup = await save()
  const field = await page.locator('.entrant-row:visible').evaluateAll(rows => rows.map(row => ({
    symbol: +row.querySelector('select').value,
    color: row.style.getPropertyValue('--livery'),
    name: row.querySelector('input').value,
  })))
  await click('Start race')
  await page.locator('body[data-view=race]').waitFor()
  assert(await page.locator('.gp-ticker').isHidden())
  await button('Race again').waitFor({ timeout: 90000 })
  await checkAwards(field, 'single')
  assert.deepEqual(await page.locator('.finish-order li > strong').allTextContents(), ['3', '2', '1', '0', '0', '0'])
  assert.deepEqual(await save(), cup)
  assert.deepEqual(errors, [])
  await page.close()
}

try {
  await play(false)
  await play(true)
  console.log('Grand Prix desktop and phone checks passed')
} finally {
  await browser.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
