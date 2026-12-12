import { expect, test } from '@playwright/test'

const FIXTURES = 'http://127.0.0.1:4174'

test('a book opened from a URL shares its link from the settings dialog', async ({
  page,
  context,
  browserName,
}) => {
  const bookUrl = `${FIXTURES}/basic-ltr.epub`
  // No share sheet in the test browsers' desktop builds: the link is copied.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  })
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
  await page.goto(`/?book=${encodeURIComponent(bookUrl)}`)
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  await dialog.getByRole('button', { name: 'Share link' }).click()
  await expect(dialog.getByText('Link copied.')).toBeVisible()

  if (browserName === 'chromium') {
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    const origin = new URL(page.url()).origin
    expect(copied).toBe(`${origin}/?book=${bookUrl}`)
  }
})

test('a book opened from disk offers no link to share', async ({ page }) => {
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/basic-ltr.epub')
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Share link' }),
  ).toHaveCount(0)
})
