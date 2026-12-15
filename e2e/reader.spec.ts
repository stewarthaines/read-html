import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openFixture, readingFraction, startUnpinned } from './helpers'

// These tests open the contents as a drawer (docs/SPEC.md, pinned by default).
startUnpinned(test)

test('opening an EPUB from the file picker renders the first page paginated', async ({ page }) => {
  const section = await openFixture(page)
  await expect(section.getByText('Paragraph 1 of Chapter One', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Basic LTR' })).toBeVisible()
})

// The paginator ignores navigation while its page-turn animation runs
// (paginator.js #locked), so paging inputs are repeated inside the poll until
// the position settles. Backward paging floors at the start of the book, so
// repetition cannot overshoot these assertions.
test('next and previous toolbar buttons move the reading position', async ({ page }) => {
  await openFixture(page)
  const start = (await readingFraction(page)) ?? 0
  const click = (name: string) => async () => {
    await page.getByRole('button', { name }).click()
    return readingFraction(page)
  }
  await expect.poll(click('Next page')).toBeGreaterThan(start)
  await expect.poll(click('Previous page')).toBe(start)
})

test('keyboard paging: arrows, PageDown/PageUp, and Space', async ({ page }) => {
  await openFixture(page)
  const start = (await readingFraction(page)) ?? 0
  const press = (key: string) => async () => {
    await page.keyboard.press(key)
    return readingFraction(page)
  }
  await expect.poll(press('ArrowRight')).toBeGreaterThan(start)
  await expect.poll(press('ArrowLeft')).toBe(start)
  await expect.poll(press('PageDown')).toBeGreaterThan(start)
  await expect.poll(press('PageUp')).toBe(start)
  await expect.poll(press('Space')).toBeGreaterThan(start)
})

// The window title names the open book, so a screen reader announces it on
// switching windows or tabs; the library restores the app's name.
test('the window title names the open book while it is read', async ({ page }) => {
  await openFixture(page)
  await expect(page).toHaveTitle('Basic LTR — READ.html')
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page).toHaveTitle('READ.html')
})

// A book's own audio or video player uses Space and the arrows (play, seek,
// volume); with it focused they must not also turn the page.
test('keys pressed on an audio player in the book stay with the player', async ({ page }) => {
  await openFixture(page)
  const frame = page.frames().find((f) => f !== page.mainFrame())
  if (!frame) throw new Error('no section frame')
  // A real, loadable recording: a player whose source fails behaves differently.
  const wav = (() => {
    const samples = 4000
    const b = Buffer.alloc(44 + samples)
    b.write('RIFF', 0)
    b.writeUInt32LE(36 + samples, 4)
    b.write('WAVEfmt ', 8)
    b.writeUInt32LE(16, 16)
    b.writeUInt16LE(1, 20)
    b.writeUInt16LE(1, 22)
    b.writeUInt32LE(8000, 24)
    b.writeUInt32LE(8000, 28)
    b.writeUInt16LE(1, 32)
    b.writeUInt16LE(8, 34)
    b.write('data', 36)
    b.writeUInt32LE(samples, 40)
    b.fill(128, 44)
    return 'data:audio/wav;base64,' + b.toString('base64')
  })()
  await frame.evaluate(async (src) => {
    const audio = document.createElement('audio')
    audio.controls = true
    audio.id = 'player'
    document.querySelector('p')?.prepend(audio)
    await new Promise((resolve) => {
      audio.addEventListener('loadedmetadata', resolve, { once: true })
      audio.src = src
    })
  }, wav)
  await frame.focus('#player')
  const start = await readingFraction(page)
  for (const key of ['ArrowRight', 'Space', 'PageDown']) {
    await page.keyboard.press(key)
    await page.waitForTimeout(400)
    expect(await readingFraction(page)).toBe(start)
  }
})

// As a drawer the contents close on a choice and reading carries on in the
// book: focus moves to where the entry leads (docs/SPEC.md).
test('choosing a chapter in the TOC drawer closes it and moves focus into the book', async ({
  page,
}) => {
  const section = await openFixture(page)
  const drawer = page.getByRole('dialog')
  for (const chapter of ['Chapter Three', 'Chapter Two']) {
    await page.getByRole('button', { name: 'Contents' }).click()
    await expect(drawer).toBeVisible()
    await drawer.getByRole('button', { name: chapter }).click()
    await expect(section.getByRole('heading', { name: chapter })).toBeVisible()
    await expect(drawer).not.toBeVisible()
    await expect
      .poll(() =>
        page
          .frames()
          .find((frame) => frame !== page.mainFrame())
          ?.evaluate(() => document.hasFocus() && document.activeElement?.tagName)
          .catch(() => null),
      )
      .toBe('BODY')
  }
})

test('start screen and reader have no accessibility violations', async ({ page }) => {
  await page.goto('/')
  const startScan = await new AxeBuilder({ page }).analyze()
  expect(startScan.violations).toEqual([])

  await openFixture(page)
  const readerScan = await new AxeBuilder({ page }).analyze()
  expect(readerScan.violations).toEqual([])
})

// Paging on past either end of the book used to throw inside foliate's page
// turn and leave its navigation lock held, so every later page turn and
// contents choice did nothing (vendored foliate patch 10).
for (const flow of ['Pages', 'Scroll'] as const) {
  test(`paging past the end of the book in ${flow} mode leaves navigation working`, async ({
    page,
  }) => {
    const section = await openFixture(page)
    if (flow === 'Scroll') {
      await page.getByRole('button', { name: 'Settings' }).click()
      const settings = page.getByRole('dialog', { name: 'Settings' })
      await settings.getByRole('radio', { name: 'Scroll' }).check()
      await settings.getByRole('button', { name: 'Close' }).click()
    }
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.getByRole('button', { name: 'Contents' }).click()
    const drawer = page.getByRole('dialog', { name: 'Contents' })
    await drawer.getByRole('button', { name: 'Chapter Three' }).click()
    await expect(section.getByRole('heading', { name: 'Chapter Three' })).toBeVisible()

    // Well past the last page, then back at the start and past the first.
    const next = page.getByRole('button', { name: 'Next page' })
    for (let turn = 0; turn < 12; turn++) {
      await next.click()
      await page.waitForTimeout(150)
    }

    await page.getByRole('button', { name: 'Contents' }).click()
    await drawer.getByRole('button', { name: 'Chapter One' }).click()
    await expect(section.getByRole('heading', { name: 'Chapter One' })).toBeVisible()
    const prev = page.getByRole('button', { name: 'Previous page' })
    for (let turn = 0; turn < 4; turn++) {
      await prev.click()
      await page.waitForTimeout(150)
    }
    await page.getByRole('button', { name: 'Contents' }).click()
    await drawer.getByRole('button', { name: 'Chapter Two' }).click()
    await expect(section.getByRole('heading', { name: 'Chapter Two' })).toBeVisible()
    expect(errors).toEqual([])
  })
}
