import { expect, test, type FrameLocator, type Page } from '@playwright/test'

// docs/SPEC.md, "Swiping fixed-layout pages".
const SWIPE_BOOK = 'fixtures/build/fxl-swipe.epub'
const SWIPE_BOOK_RTL = 'fixtures/build/fxl-swipe-rtl.epub'

// A portrait touch screen: one fixed-layout page at a time, no letterbox bands.
test.use({ hasTouch: true, viewport: { width: 600, height: 900 } })

// In portrait foliate keeps both pages of a spread and shows one.
const book = (page: Page): FrameLocator =>
  page.locator('iframe[title="Book content"]:visible').contentFrame()

const showing = (page: Page, title: string) =>
  expect(book(page).getByRole('heading', { name: title })).toBeVisible()

/** Opens a swipe fixture; the scripted one asks for consent, answered here. */
async function open(page: Page, fixture: string, consent?: 'Enable them' | 'Keep them off') {
  await page.goto('/')
  await page.setInputFiles('input[type=file]', fixture)
  await showing(page, 'Page One')
  if (consent) {
    await page
      .getByRole('dialog', { name: 'Interactive features' })
      .getByRole('button', { name: consent })
      .click()
    await showing(page, 'Page One')
  }
}

type Point = { x: number; y: number }

/**
 * A touch gesture on an element of the page showing, as a touch screen sends
 * it: pointer events and touch events interleaved, with coordinates in the
 * page's own CSS pixels. With `fingers: 2` a second finger joins on the move.
 */
async function gesture(
  page: Page,
  selector: string,
  from: Point,
  to: Point,
  { fingers = 1 }: { fingers?: 1 | 2 } = {},
) {
  const target = book(page).locator(selector)
  const touch = (point: Point, identifier = 0) => ({
    identifier,
    clientX: point.x,
    clientY: point.y,
  })
  const pointer = (point: Point) => ({
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: point.x,
    clientY: point.y,
  })
  const steps = [0.25, 0.5, 0.75, 1].map((t) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  }))

  await target.dispatchEvent('pointerdown', pointer(from))
  await target.dispatchEvent('touchstart', {
    touches: [touch(from)],
    changedTouches: [touch(from)],
    targetTouches: [touch(from)],
  })
  for (const point of steps) {
    const touches =
      fingers === 2 ? [touch(point), touch({ x: point.x, y: point.y + 80 }, 1)] : [touch(point)]
    await target.dispatchEvent('pointermove', pointer(point))
    await target.dispatchEvent('touchmove', {
      touches,
      changedTouches: touches,
      targetTouches: touches,
    })
  }
  await target.dispatchEvent('pointerup', pointer(to))
  await target.dispatchEvent('touchend', {
    touches: [],
    changedTouches: [touch(to)],
    targetTouches: [],
  })
}

// Swipes across the page at a given height, in the page's CSS pixels (400×600).
const towardsLeft = (y: number) =>
  [
    { x: 340, y },
    { x: 60, y },
  ] as const
const towardsRight = (y: number) =>
  [
    { x: 60, y },
    { x: 340, y },
  ] as const

/** Long enough for a turn the gesture should not have caused to show. */
async function expectNoTurn(page: Page, title: string) {
  await page.waitForTimeout(500)
  await showing(page, title)
}

test('a swipe turns a fixed-layout page: towards the left goes on, towards the right goes back', async ({
  page,
}) => {
  await open(page, SWIPE_BOOK, 'Keep them off')
  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page Two')
  // A swipe while a turn is still settling is dropped; let it settle.
  await page.waitForTimeout(300)
  await gesture(page, 'body', ...towardsRight(100))
  await showing(page, 'Page One')
})

test('a right-to-left book turns the other way', async ({ page }) => {
  await open(page, SWIPE_BOOK_RTL)
  // In a right-to-left book the next page is to the left, so a swipe towards
  // the right reveals it.
  await gesture(page, 'body', ...towardsRight(100))
  await showing(page, 'Page Two')
  await page.waitForTimeout(300)
  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page One')
})

test('a vertical drag, a short drag and a pinch do not turn the page', async ({ page }) => {
  await open(page, SWIPE_BOOK, 'Keep them off')
  await gesture(page, 'body', { x: 200, y: 80 }, { x: 220, y: 520 })
  await expectNoTurn(page, 'Page One')
  await gesture(page, 'body', { x: 200, y: 100 }, { x: 190, y: 100 })
  await expectNoTurn(page, 'Page One')
  await gesture(page, 'body', ...towardsLeft(100), { fingers: 2 })
  await expectNoTurn(page, 'Page One')
})

test('a gesture the book claims through its script is the book’s', async ({ page }) => {
  await open(page, SWIPE_BOOK, 'Enable them')
  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page Two')
  // The book listens only after a delay, as a fetched engine does.
  await expect(book(page).locator('body')).toHaveAttribute('data-book-listening', 'true')

  // Its touchmove cancelled.
  await gesture(page, '#drawn', ...towardsLeft(370))
  await expectNoTurn(page, 'Page Two')

  // Pointer events cancelled (pointermove here, pointerup everywhere) claim
  // nothing, so this area and the rest of the page swipe.
  await gesture(page, '#pointer-drawn', ...towardsLeft(490))
  await showing(page, 'Page Three')
})

test('touch-action claims nothing, and with scripts off the scripted areas swipe', async ({
  page,
}) => {
  await open(page, SWIPE_BOOK, 'Keep them off')
  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page Two')
  // touch-action: none on the pad: a reading system still turns the page.
  await gesture(page, '#pad-label', ...towardsLeft(210))
  await showing(page, 'Page Three')
  await page.waitForTimeout(300)
  await gesture(page, 'body', ...towardsRight(100))
  await showing(page, 'Page Two')
  await page.waitForTimeout(300)
  // With scripts off nothing cancels touches.
  await gesture(page, '#drawn', ...towardsLeft(370))
  await showing(page, 'Page Three')
})

test('no page turn while the browser is zoomed in on the reader', async ({ page, browserName }) => {
  test.skip(
    browserName !== 'chromium',
    'page zoom is emulated through the Chrome DevTools Protocol',
  )
  await open(page, SWIPE_BOOK, 'Keep them off')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
  await expect.poll(() => page.evaluate(() => window.visualViewport?.scale)).toBe(2)
  await gesture(page, 'body', ...towardsLeft(100))
  await expectNoTurn(page, 'Page One')

  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
  await expect.poll(() => page.evaluate(() => window.visualViewport?.scale)).toBe(1)
  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page Two')
})

test('no tap regions turn a fixed-layout page on a touch screen', async ({ page }) => {
  await open(page, SWIPE_BOOK, 'Keep them off')
  await expect(page.locator('.edge')).toHaveCount(0)
  const frame = await page.locator('iframe[title="Book content"]:visible').boundingBox()
  if (!frame) throw new Error('no page')
  await page.touchscreen.tap(frame.x + 8, frame.y + frame.height / 2)
  await page.touchscreen.tap(frame.x + frame.width - 8, frame.y + frame.height / 2)
  await expectNoTurn(page, 'Page One')
})

/** Swipes from Page One to Page Three, through Page Two. */
async function toPageThree(page: Page) {
  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page Two')
  await page.waitForTimeout(300)
  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page Three')
}

test('a gesture on a native control or a sideways scroller is the book’s', async ({ page }) => {
  await open(page, SWIPE_BOOK, 'Keep them off')
  await toPageThree(page)
  for (const control of ['#slider', '#field', '#strip-item']) {
    await gesture(page, control, ...towardsRight(220))
    await expectNoTurn(page, 'Page Three')
  }
  // The rest of the page still swipes.
  await gesture(page, 'body', ...towardsRight(100))
  await showing(page, 'Page Two')
})

test('two swipes at once leave one whole page showing', async ({ page }) => {
  await open(page, SWIPE_BOOK, 'Keep them off')
  // Two whole swipes in one go, inside the page, so the second ends while
  // the first turn is still loading.
  await book(page)
    .locator('body')
    .evaluate((body) => {
      const touch = (x: number) =>
        new Touch({ identifier: 0, target: body, clientX: x, clientY: 100 })
      const send = (type: string, x: number, down: boolean) =>
        body.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches: down ? [touch(x)] : [],
            changedTouches: [touch(x)],
          }),
        )
      for (let i = 0; i < 2; i++) {
        send('touchstart', 340, true)
        send('touchmove', 200, true)
        send('touchmove', 60, true)
        send('touchend', 60, false)
      }
    })
  await page.waitForTimeout(800)
  await expect(page.locator('iframe[title="Book content"]:visible')).toHaveCount(1)
  await showing(page, 'Page Two')
})

test('a cancelled or unfinished gesture does not hold up the next swipe', async ({ page }) => {
  await open(page, SWIPE_BOOK, 'Keep them off')
  const body = book(page).locator('body')
  const at = (x: number) => ({ identifier: 0, clientX: x, clientY: 100 })
  // Cancelled by the browser midway.
  await body.dispatchEvent('touchstart', { touches: [at(340)], changedTouches: [at(340)] })
  await body.dispatchEvent('touchmove', { touches: [at(200)], changedTouches: [at(200)] })
  await body.dispatchEvent('touchcancel', { touches: [], changedTouches: [at(200)] })
  // Started and never finished, as when the book stops its touchend.
  await body.dispatchEvent('touchstart', { touches: [at(340)], changedTouches: [at(340)] })
  await body.dispatchEvent('touchmove', { touches: [at(200)], changedTouches: [at(200)] })
  await expectNoTurn(page, 'Page One')

  await gesture(page, 'body', ...towardsLeft(100))
  await showing(page, 'Page Two')
})

test('a two-page spread turns as a whole', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 })
  await open(page, SWIPE_BOOK_RTL)
  const titles = () =>
    page
      .locator('iframe[title="Book content"]:visible')
      .evaluateAll((frames) =>
        frames.map((frame) => (frame as HTMLIFrameElement).contentDocument?.title ?? ''),
      )
  const before = await titles()
  await gesture(page, 'body', ...towardsRight(100))
  expect(before).not.toContain('Page Two')
  await expect.poll(async () => (await titles()).sort()).toEqual(['Page Three', 'Page Two'])
})

test('a real touch swipe turns the page, and a claimed one does not', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'real touch input is sent through the Chrome DevTools Protocol',
  )
  await open(page, SWIPE_BOOK, 'Enable them')
  const cdp = await page.context().newCDPSession(page)
  const frame = page.locator('iframe[title="Book content"]:visible')

  // Page coordinates (400x600) to screen coordinates through the page's fit.
  async function realSwipe(from: Point, to: Point) {
    const box = await frame.boundingBox()
    if (!box) throw new Error('no page')
    const scale = box.width / 400
    const screen = (p: Point) => ({ x: box.x + p.x * scale, y: box.y + p.y * scale })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [screen(from)] })
    for (const t of [0.25, 0.5, 0.75, 1]) {
      const point = screen({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }

  await realSwipe(...towardsLeft(100))
  await showing(page, 'Page Two')
  await page.waitForTimeout(300)
  await expect(book(page).locator('body')).toHaveAttribute('data-book-listening', 'true')
  // The area whose touchmove the book cancels.
  await realSwipe(...towardsLeft(370))
  await expectNoTurn(page, 'Page Two')
  await realSwipe(...towardsLeft(100))
  await showing(page, 'Page Three')
})
