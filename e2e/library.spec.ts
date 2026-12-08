import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { importFixture, openFixture, readingFraction } from './helpers'

test('an imported book appears in the library with cover, title, author, progress', async ({
  page,
}) => {
  await openFixture(page)
  await page.getByRole('button', { name: 'Library' }).click()
  const item = page.getByRole('listitem').filter({ hasText: 'Basic LTR' })
  await expect(item).toBeVisible()
  await expect(item).toContainText('Fixture Author')
  await expect(item).toContainText('%')
  await expect(item.locator('img.cover')).toBeVisible()
})

test('reading position persists across close, reopen, and reload', async ({ page }) => {
  await openFixture(page)
  const start = (await readingFraction(page)) ?? 0
  // Retry only a dropped click (paginator ignores input while mid-animation),
  // never re-clicking once it has moved; then settle past the debounce so the
  // final relocate's CFI is persisted before we leave.
  await expect(async () => {
    await page.getByRole('button', { name: 'Next page' }).click()
    expect((await readingFraction(page)) ?? 0).toBeGreaterThan(start)
  }).toPass({ timeout: 10000 })
  await page.waitForTimeout(700)
  const advanced = (await readingFraction(page)) ?? 0

  await page.getByRole('button', { name: 'Library' }).click()
  await page.reload()
  const item = page.getByRole('button', { name: /^Basic LTR/ })
  await expect(item).toBeVisible()
  await item.click()
  await expect(page.frameLocator('iframe').getByText('Paragraph 1 of Chapter One')).toBeAttached()
  // Exact page: a single settled advance restores to the same fraction.
  await expect.poll(() => readingFraction(page)).toBeCloseTo(advanced, 5)
})

test('re-importing the same file does not create a duplicate', async ({ page }) => {
  await openFixture(page)
  await page.getByRole('button', { name: 'Library' }).click()
  await importFixture(page)
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Basic LTR' })).toHaveCount(1)
})

test('deleting a book removes it from the library, surviving reload', async ({ page }) => {
  await openFixture(page)
  await page.getByRole('button', { name: 'Library' }).click()
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete Basic LTR' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Open a book')).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(0)
})

test('library with a book has no accessibility violations', async ({ page }) => {
  await openFixture(page)
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Basic LTR' })).toBeVisible()
  const scan = await new AxeBuilder({ page }).analyze()
  expect(scan.violations).toEqual([])
})

test('the library bar stays at the top while the collection scrolls', async ({ page }) => {
  // A short window, so one book and the picker already overflow it.
  await page.setViewportSize({ width: 400, height: 260 })
  await openFixture(page)
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Basic LTR' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  const bar = await page.getByRole('banner').first().boundingBox()
  expect(bar?.y).toBe(0)
  await expect(page.getByRole('button', { name: 'Sources' })).toBeInViewport()
})
