import { expect, test, type Page } from '@playwright/test'

// docs/SPEC.md, "A chapter's sections beside the text".
const FIXTURES = 'http://127.0.0.1:4174'
const BOOK = `${FIXTURES}/sections-book.epub`
// Wide enough for the pinned contents, the outline and a 600px text column.
const ROOMY = { width: 1400, height: 800 }

type ViewElement = Element & { lastLocation?: { cfi: string } }

const outline = (page: Page) => page.getByRole('navigation', { name: 'Sections' })
const contents = (page: Page) => page.getByRole('complementary', { name: 'Contents' })
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true })
const heading = (page: Page, name: string) =>
  page.frameLocator('iframe').getByRole('heading', { name, exact: true })
const cfi = (page: Page) =>
  page.evaluate(
    () => (document.querySelector('foliate-view') as ViewElement | null)?.lastLocation?.cfi,
  )

async function open(page: Page, settings: object = { flow: 'scrolled' }): Promise<void> {
  await page.addInitScript((seed) => {
    if (!localStorage.getItem('readhtml_settings')) {
      localStorage.setItem('readhtml_settings', seed)
    }
  }, JSON.stringify(settings))
  await page.goto(`/?book=${encodeURIComponent(BOOK)}`)
  await expect(heading(page, 'Chapter One')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(ROOMY)
})

test('lists the chapter’s addressable sections in order, subsections indented', async ({
  page,
}) => {
  await open(page)
  const entries = outline(page).getByRole('button')
  await expect(entries).toHaveText([
    'Arrival',
    'The ship',
    'The house',
    'The map',
    'The garden',
    'Last years',
  ])
  await expect(outline(page).locator('li.sub')).toHaveText(['The ship'])
})

test('choosing a section goes there, and Back returns to where the reader was', async ({
  page,
}) => {
  await open(page)
  // Scroll position settles after the opening layout.
  await page.waitForTimeout(300)
  const before = await cfi(page)
  await expect(back(page)).toHaveCount(0)

  await outline(page).getByRole('button', { name: 'The house' }).click()
  const bookTop = (await page.getByRole('main', { name: 'Book' }).boundingBox())!.y
  await expect
    .poll(async () => (await heading(page, 'The house').boundingBox())!.y - bookTop)
    .toBeLessThan(60)
  await expect(heading(page, 'The house').first()).toBeInViewport()

  await back(page).click()
  await expect.poll(() => cfi(page)).toBe(before)
  await expect(back(page)).toHaveCount(0)
})

test('the outline follows the chapter, and goes for a chapter with one section', async ({
  page,
}) => {
  await open(page)
  await expect(outline(page)).toBeVisible()
  await contents(page).getByRole('button', { name: 'Chapter Two' }).click()
  await expect(heading(page, 'Chapter Two')).toBeVisible()
  await expect(outline(page)).toHaveCount(0)
  await back(page).click()
  await expect(heading(page, 'Chapter One')).toBeVisible()
  await expect(outline(page).getByRole('button')).toHaveCount(6)
})

test('not shown in paginated view; switching to scroll shows it without a reload', async ({
  page,
}) => {
  await open(page, { flow: 'paginated' })
  await expect(outline(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  await dialog.getByRole('radio', { name: 'Scroll' }).check()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(outline(page)).toBeVisible()
})

test('not shown while the contents are not pinned', async ({ page }) => {
  await open(page)
  await expect(outline(page)).toBeVisible()
  await contents(page).getByRole('button', { name: 'Close' }).click()
  await expect(outline(page)).toHaveCount(0)
})

test('hidden where the text would fall below its readable width; resizing shows it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1150, height: 800 })
  await open(page)
  await expect(contents(page)).toBeVisible()
  await expect(outline(page)).toHaveCount(0)
  await page.setViewportSize(ROOMY)
  await expect(outline(page)).toBeVisible()
})

test('a heading that opens a section with an id is listed, and goes to that section', async ({
  page,
}) => {
  await open(page)
  await page.waitForTimeout(300)
  await outline(page).getByRole('button', { name: 'The garden' }).click()
  await expect(heading(page, 'The garden')).toBeInViewport()
  await expect(back(page)).toBeVisible()
})

test('every section is reachable by keyboard', async ({ page }) => {
  await open(page)
  // Scroll position settles after the opening layout.
  await page.waitForTimeout(300)
  const last = outline(page).getByRole('button', { name: 'Last years' })
  await last.focus()
  await page.keyboard.press('Enter')
  await expect(heading(page, 'Last years')).toBeInViewport()
  await expect(back(page)).toBeVisible()
})
