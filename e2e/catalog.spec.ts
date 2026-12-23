import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { startUnpinned } from './helpers'

// These tests open the contents as a drawer (docs/SPEC.md, pinned by default).
startUnpinned(test)

const FIXTURES = 'http://127.0.0.1:4174'
const CATALOG_URL = `${FIXTURES}/catalog.xml`

async function openSources(page: Page) {
  await page.getByRole('button', { name: 'Sources' }).click()
  const drawer = page.getByRole('dialog', { name: 'Sources' })
  await expect(drawer).toBeVisible()
  return drawer
}

async function loadFixtureCatalog(page: Page) {
  await page.goto('/')
  const drawer = await openSources(page)
  await drawer.getByLabel('Add a catalog by URL').fill(CATALOG_URL)
  await drawer.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('heading', { name: 'Fixture Catalog' })).toBeVisible()
}

test('adding a catalog from the sources pane browses it in the main area', async ({ page }) => {
  await page.goto('/')
  const drawer = await openSources(page)
  await drawer.getByLabel('Add a catalog by URL').fill(CATALOG_URL)
  await drawer.getByRole('button', { name: 'Add' }).click()
  // Feed renders in the main area; the drawer closed.
  await expect(page.getByRole('heading', { name: 'Fixture Catalog' })).toBeVisible()
  await expect(drawer).not.toBeVisible()
  await expect(page.getByText('Spaces In Name')).toBeVisible()
  await expect(page.getByText('Clips Book')).toBeVisible()
  await expect(page.locator('img.cover')).toBeVisible()
})

test('the back button returns from a feed to the library collection', async ({ page }) => {
  await loadFixtureCatalog(page)
  // The feed's bar shows a back button (labelled Library, like the reader).
  await page.getByRole('button', { name: 'Library' }).click()
  // Home: the bar reads "Library" and the file picker is the collection's control.
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible()
  await expect(page.getByText('Open a book')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fixture Catalog' })).not.toBeVisible()
})

test('downloads a book with %20 in its URL and reads it end-to-end (§3.7)', async ({ page }) => {
  await loadFixtureCatalog(page)
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Spaces In Name' })
    .getByRole('button', { name: 'Download' })
    .click()
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Spaces In Name' })
    .getByRole('button', { name: 'Open' })
    .click()
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Chapter One' })).toBeVisible()

  // Internal hrefs with %20 resolve too: navigate via the TOC.
  await page.getByRole('button', { name: 'Contents' }).click()
  await page
    .getByRole('dialog', { name: 'Contents' })
    .getByRole('button', { name: 'Chapter Two' })
    .click()
  await expect(section.getByRole('heading', { name: 'Chapter Two' })).toBeVisible()
  await page
    .getByRole('dialog', { name: 'Contents' })
    .getByRole('button', { name: 'Close' })
    .click()

  // The reader's Library button returns to the catalog it was opened from;
  // the catalog's own Library button then shows the book in the collection.
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('heading', { name: 'Fixture Catalog' })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Spaces In Name' })).toBeVisible()
})

test('a non-CORS catalog produces a friendly error naming CORS', async ({ page }) => {
  await page.goto('/')
  const drawer = await openSources(page)
  await drawer.getByLabel('Add a catalog by URL').fill(`${FIXTURES}/no-cors/catalog.xml`)
  await drawer.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('alert')).toContainText('CORS')
})

test('trusted catalog auto-consents downloaded books (§3.4 step 4)', async ({ page }) => {
  await loadFixtureCatalog(page)
  // Trust controls appear on the active catalog, so open the pane while browsing
  // it, check trust, and close back to the same feed.
  const drawer = await openSources(page)
  await drawer.getByRole('checkbox', { name: 'Trust books from this catalog' }).check()
  await drawer.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('heading', { name: 'Fixture Catalog' })).toBeVisible()

  await page
    .getByRole('listitem')
    .filter({ hasText: 'Clips Book' })
    .getByRole('button', { name: 'Download' })
    .click()
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Clips Book' })
    .getByRole('button', { name: 'Open' })
    .click()
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Clips Chapter' })).toBeVisible()
  // No consent prompt, and the book's script runs (it primes the audio element).
  await expect(page.getByRole('dialog', { name: 'Interactive features' })).not.toBeVisible()
  await expect
    .poll(async () => section.locator('audio').evaluate((el) => (el as HTMLAudioElement).src))
    .toMatch(/^blob:/)
})

test('?catalog= deep link browses the feed on load and saves the catalog', async ({ page }) => {
  await page.goto(`/?catalog=${encodeURIComponent(CATALOG_URL)}`)
  await expect(page.getByRole('heading', { name: 'Fixture Catalog' })).toBeVisible()
  await expect(page.getByText('Spaces In Name')).toBeVisible()
  expect(new URL(page.url()).searchParams.get('catalog')).toBe(CATALOG_URL)

  // The deep-linked catalog is persisted: it survives a reload as a saved source.
  await page.reload()
  const drawer = await openSources(page)
  await expect(drawer.getByRole('button', { name: 'Fixture Catalog', exact: true })).toBeVisible()
})

test('?book= deep link fetches and opens an EPUB, %20 included', async ({ page }) => {
  await page.goto(`/?book=${encodeURIComponent(`${FIXTURES}/spaces%20in%20name.epub`)}`)
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Chapter One' })).toBeVisible()
  // The address keeps the link, %20 intact (encoded exactly once).
  expect(new URL(page.url()).searchParams.get('book')).toBe(`${FIXTURES}/spaces%20in%20name.epub`)
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Spaces In Name' })).toBeVisible()
})

test('a ?book= link keeps its URL and offers the book to the editor', async ({ page }) => {
  const bookUrl = `${FIXTURES}/basic-ltr.epub`
  await page.goto(`/?book=${encodeURIComponent(bookUrl)}`)
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Settings' }).click()
  const edit = page.getByRole('dialog', { name: 'Settings' }).getByRole('link', {
    name: 'Edit in SEED.html',
  })
  // The editor link carries the URL as typed (queryValue escapes only & # + %).
  const editorHref = `https://readitinabook.com/SEED.html?book=${bookUrl}`
  await expect(edit).toHaveAttribute('href', editorHref)

  // The source URL is stored on the book, so it survives a library round-trip
  // and a reload — not just the session that downloaded it.
  await page
    .getByRole('dialog', { name: 'Settings' })
    .getByRole('button', { name: 'Close' })
    .click()
  await page.getByRole('button', { name: 'Library' }).click()
  await page.reload()
  await page.getByRole('button', { name: /^Basic LTR/ }).click()
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Settings' }).getByRole('link', { name: 'Edit in SEED.html' }),
  ).toHaveAttribute('href', editorHref)
})

test('a book opened from disk offers no editor link', async ({ page }) => {
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/basic-ltr.epub')
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Settings' }).getByRole('link', { name: 'Edit in SEED.html' }),
  ).toHaveCount(0)
  // No source URL, so no ?book= in the address either.
  expect(new URL(page.url()).search).toBe('')
})

test('the address names the open book only while it is open', async ({ page }) => {
  const bookUrl = `${FIXTURES}/basic-ltr.epub`
  await page.goto(`/?book=${encodeURIComponent(bookUrl)}`)
  const heading = page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' })
  await expect(heading).toBeVisible()
  expect(new URL(page.url()).searchParams.get('book')).toBe(bookUrl)

  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('button', { name: /^Basic LTR/ })).toBeVisible()
  expect(new URL(page.url()).search).toBe('')

  // A library copy with a known source puts its link back in the address.
  await page.getByRole('button', { name: /^Basic LTR/ }).click()
  await expect(heading).toBeVisible()
  expect(new URL(page.url()).searchParams.get('book')).toBe(bookUrl)
})

test('a ?book= link to a stored book opens the stored copy without downloading', async ({
  page,
}) => {
  const bookUrl = `${FIXTURES}/basic-ltr.epub`
  await page.goto(`/?book=${encodeURIComponent(bookUrl)}`)
  const heading = page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' })
  await expect(heading).toBeVisible()

  const fetched: string[] = []
  page.on('request', (request) => {
    if (request.url() === bookUrl) fetched.push(request.url())
  })
  await page.reload()
  await expect(heading).toBeVisible()
  expect(new URL(page.url()).searchParams.get('book')).toBe(bookUrl)
  expect(fetched).toEqual([])
})

test('a ?book= download shows its progress until the reader opens', async ({ page }) => {
  const bookUrl = `${FIXTURES}/basic-ltr.epub`
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(bookUrl, async (route) => {
    await held
    await route.continue()
  })
  await page.goto(`/?book=${encodeURIComponent(bookUrl)}`)
  await expect(page.getByRole('status').filter({ hasText: 'Downloading the book' })).toBeVisible()
  release()
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Downloading the book' })).toHaveCount(0)
})

test('a failed ?book= link leaves the bare address and shows the error', async ({ page }) => {
  await page.goto(`/?book=${encodeURIComponent(`${FIXTURES}/no-such-book.epub`)}`)
  await expect(page.getByRole('alert')).toBeVisible()
  expect(new URL(page.url()).search).toBe('')
})

test('drag-and-drop imports a book on the library', async ({ page }) => {
  await page.goto('/')
  const response = await page.request.get(`${FIXTURES}/basic-ltr.epub`)
  const bytes = Array.from(new Uint8Array(await response.body()))
  const dataTransfer = await page.evaluateHandle((data) => {
    const transfer = new DataTransfer()
    transfer.items.add(
      new File([new Uint8Array(data)], 'basic-ltr.epub', { type: 'application/epub+zip' }),
    )
    return transfer
  }, bytes)
  await page.dispatchEvent('main', 'drop', { dataTransfer })
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
})

test('the sources pane and a loaded feed have no accessibility violations', async ({ page }) => {
  await loadFixtureCatalog(page)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  // The sources pane is reachable while browsing (its menu stays in the bar).
  await openSources(page)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('the sources pane shows trust and removal only on the active catalog', async ({ page }) => {
  await loadFixtureCatalog(page)
  const drawer = await openSources(page)
  const active = drawer.getByRole('listitem').filter({ hasText: 'Fixture Catalog' })
  // The browsed catalog is marked active and carries its trust + remove controls.
  await expect(active).toHaveAttribute('aria-current', 'true')
  await expect(
    active.getByRole('checkbox', { name: 'Trust books from this catalog' }),
  ).toBeVisible()
  await expect(active.getByRole('button', { name: 'Remove Fixture Catalog' })).toBeVisible()

  // Return to the collection: with nothing active, those controls disappear.
  await drawer.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Library' }).click()
  const home = await openSources(page)
  await expect(home.getByRole('checkbox', { name: 'Trust books from this catalog' })).toHaveCount(0)
  await expect(home.getByRole('button', { name: 'Remove Fixture Catalog' })).toHaveCount(0)
  // The catalog is still listed and can be re-opened.
  await expect(home.getByRole('button', { name: 'Fixture Catalog', exact: true })).toBeVisible()
})

test('a download offers Open instead of opening, so several can be fetched', async ({ page }) => {
  await loadFixtureCatalog(page)
  const basic = page.getByRole('listitem').filter({ hasText: 'Basic LTR' })
  const spaces = page.getByRole('listitem').filter({ hasText: 'Spaces In Name' })
  await basic.getByRole('button', { name: 'Download' }).click()
  await expect(basic.getByRole('button', { name: 'Open' })).toBeVisible()
  await spaces.getByRole('button', { name: 'Download' }).click()
  await expect(spaces.getByRole('button', { name: 'Open' })).toBeVisible()
  // Still browsing the catalog; nothing opened by itself.
  await expect(page.getByRole('heading', { name: 'Fixture Catalog' })).toBeVisible()

  // Both landed in the library.
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Basic LTR' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Spaces In Name' })).toBeVisible()
})

test('a book already in the library shows Open instead of Download', async ({ page }) => {
  // Acquire "Basic LTR" from the feed; it lands in the library keyed by its
  // dc:identifier, which the catalog entry also carries.
  await loadFixtureCatalog(page)
  const basic = page.getByRole('listitem').filter({ hasText: 'Basic LTR' })
  await basic.getByRole('button', { name: 'Download' }).click()
  await expect(basic.getByRole('button', { name: 'Open' })).toBeVisible()

  // Re-open the same catalog: the held book now offers Open, not Download.
  await page.getByRole('button', { name: 'Library' }).click()
  await loadFixtureCatalog(page)
  const heldEntry = page.getByRole('listitem').filter({ hasText: 'Basic LTR' })
  await expect(heldEntry.getByRole('button', { name: 'Open' })).toBeVisible()
  await expect(heldEntry.getByRole('button', { name: 'Download' })).not.toBeVisible()

  // Open re-opens the held copy from the library.
  await heldEntry.getByRole('button', { name: 'Open' }).click()
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
})

const RICH_URL = `${FIXTURES}/catalog-rich.xml`

async function loadRichCatalog(page: Page) {
  await page.goto('/')
  const drawer = await openSources(page)
  await drawer.getByLabel('Add a catalog by URL').fill(RICH_URL)
  await drawer.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('heading', { name: 'Rich Catalog' })).toBeVisible()
}

test('a multi-format entry downloads the EPUB, not another format', async ({ page }) => {
  await loadRichCatalog(page)
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Multi Format Book' })
    .getByRole('button', { name: 'Download' })
    .click()
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Multi Format Book' })
    .getByRole('button', { name: 'Open' })
    .click()
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
})

test('entries we cannot acquire in-app are shown disabled with a reason', async ({ page }) => {
  await loadRichCatalog(page)
  const kindle = page
    .getByRole('listitem')
    .filter({ hasText: 'Kindle Only Book' })
    .getByRole('button', { name: 'Kindle' })
  await expect(kindle).toBeVisible()
  await expect(kindle).toBeDisabled()
  const buy = page
    .getByRole('listitem')
    .filter({ hasText: 'For Sale Book' })
    .getByRole('button', { name: 'Buy' })
  await expect(buy).toBeDisabled()
})

test('a teaser entry auto-resolves to its EPUB, which then opens', async ({ page }) => {
  await loadRichCatalog(page)
  const teaser = page.getByRole('listitem').filter({ hasText: 'Teaser Book' })
  await teaser.getByRole('button', { name: 'Download' }).click()
  await teaser.getByRole('button', { name: 'Open' }).click()
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
})

test('a newer catalog version shows Update available and replaces the held copy', async ({
  page,
}) => {
  // Hold version one (imported from disk carries its dcterms:modified).
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/versioned-v1.epub')
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Version One' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()

  // The rich catalog advertises a newer version of the same publication.
  await loadRichCatalog(page)
  const versioned = page.getByRole('listitem').filter({ hasText: 'Versioned Book' })
  await versioned.getByRole('button', { name: 'Update available' }).click()

  // The entry then offers Open; the updated content opens, and the library
  // holds a single (replaced) copy.
  await expect(versioned.getByRole('button', { name: 'Update available' })).toHaveCount(0)
  await versioned.getByRole('button', { name: 'Open' }).click()
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Version Two' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Versioned Book' })).toHaveCount(1)

  // Browsed again later, the entry still offers Open, not the same update.
  await loadRichCatalog(page)
  await expect(versioned.getByRole('button', { name: 'Open' })).toBeVisible()
})

test('the library marks a book a saved catalog has a newer version of, and the reader updates it', async ({
  page,
}) => {
  // Hold version one, imported from disk: no catalog recorded on it.
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/versioned-v1.epub')
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Version One' })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()

  // Saving the rich catalog, which lists version two, checks it automatically.
  await loadRichCatalog(page)
  await page.getByRole('button', { name: 'Library' }).click()
  const card = page.getByRole('button', { name: /^Versioned Book/ })
  await expect(card).toHaveAccessibleName(/Update available/)

  // The reader's settings button carries the mark; the update lives inside.
  await card.click()
  await expect(section.getByRole('heading', { name: 'Version One' })).toBeVisible()
  await page.getByRole('button', { name: 'Settings, update available' }).click()
  await page
    .getByRole('dialog', { name: 'Settings' })
    .getByRole('button', { name: 'Update', exact: true })
    .click()

  // The new version reopens, the mark is gone, and one copy is held.
  await expect(section.getByRole('heading', { name: 'Version Two' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Versioned Book' })).toHaveCount(1)
  await expect(card).not.toHaveAccessibleName(/Update available/)
})

async function followRichCatalog(page: Page) {
  const drawer = await openSources(page)
  await drawer
    .getByRole('checkbox', { name: 'Update books from this catalog automatically' })
    .check()
  await drawer.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('heading', { name: 'Rich Catalog' })).toBeVisible()
}

test('a book from a catalog that updates automatically takes its update on opening', async ({
  page,
}) => {
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/versioned-v1.epub')
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Version One' })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()

  await loadRichCatalog(page)
  await followRichCatalog(page)
  await page.getByRole('button', { name: 'Library' }).click()

  // Opening the book updates it with no press: version two, mark gone, one copy.
  await page.getByRole('button', { name: /^Versioned Book/ }).click()
  await expect(section.getByRole('heading', { name: 'Version Two' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Versioned Book' })).toHaveCount(1)
})

test('coming back to the page checks for updates, and the open book takes one automatically', async ({
  page,
}) => {
  // The catalog first dates the entry before the held copy: no update yet.
  let offering = false
  await page.route(RICH_URL, async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    await route.fulfill({
      response,
      body: offering ? body : body.replace('2026-06-02T00:00:00Z', '2019-01-01T00:00:00Z'),
    })
  })
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/versioned-v1.epub')
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Version One' })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await loadRichCatalog(page)
  await followRichCatalog(page)
  await page.getByRole('button', { name: 'Library' }).click()

  await page.getByRole('button', { name: /^Versioned Book/ }).click()
  await expect(section.getByRole('heading', { name: 'Version One' })).toBeVisible()

  // A new build lands while the reader is away; the page becomes visible again.
  offering = true
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(section.getByRole('heading', { name: 'Version Two' })).toBeVisible()
})

test('an updating book shows a status line until the new version opens', async ({ page }) => {
  // Hold the new version's download back long enough to see the line.
  await page.route('**/versioned-v2.epub', async (route) => {
    const response = await route.fetch()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fulfill({ response })
  })
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/versioned-v1.epub')
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Version One' })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await loadRichCatalog(page)
  await followRichCatalog(page)
  await page.getByRole('button', { name: 'Library' }).click()

  await page.getByRole('button', { name: /^Versioned Book/ }).click()
  const note = page.getByRole('status').filter({ hasText: 'Updating the book…' })
  await expect(note).toBeVisible()
  await expect(section.getByRole('heading', { name: 'Version Two' })).toBeVisible()
  await expect(note).toHaveCount(0)
})

// Hands the page half of each named book, then waits for releaseBook(), so a
// download can be looked at midway. `sized` false leaves out Content-Length.
async function holdBooks(page: Page, names: string[], sized = true) {
  await page.addInitScript(
    ({ names, sized }) => {
      const releases: Record<string, () => void> = {}
      Object.assign(window, { releaseBook: (name: string) => releases[name]?.() })
      const realFetch = window.fetch.bind(window)
      window.fetch = async (input, init) => {
        const response = await realFetch(input, init)
        const url = input instanceof Request ? input.url : String(input)
        const name = names.find((candidate) => url.endsWith(`/${candidate}`))
        if (!name) return response
        const bytes = new Uint8Array(await response.arrayBuffer())
        const half = Math.floor(bytes.length / 2)
        const released = new Promise<void>((resolve) => (releases[name] = resolve))
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            controller.enqueue(bytes.slice(0, half))
            await released
            controller.enqueue(bytes.slice(half))
            controller.close()
          },
        })
        return new Response(body, {
          headers: sized ? { 'Content-Length': String(bytes.length) } : {},
        })
      }
    },
    { names, sized },
  )
}

async function releaseBook(page: Page, name: string) {
  await page.evaluate(
    (name) => (window as unknown as { releaseBook: (name: string) => void }).releaseBook(name),
    name,
  )
}

async function expectHalfway(bar: Locator) {
  await expect
    .poll(() => bar.evaluate((element: HTMLProgressElement) => element.position))
    .toBeCloseTo(0.5, 2)
}

test('catalog downloads running together each show their own bar, and rows keep their height', async ({
  page,
}) => {
  await holdBooks(page, ['basic-ltr.epub', 'scripted-clips.epub'])
  await loadFixtureCatalog(page)
  const basic = page.getByRole('listitem').filter({ hasText: 'Basic LTR' })
  const clips = page.getByRole('listitem').filter({ hasText: 'Clips Book' })
  const before = await basic.boundingBox()

  await basic.getByRole('button', { name: 'Download' }).click()
  await clips.getByRole('button', { name: 'Download' }).click()
  for (const entry of [basic, clips]) {
    // The button says what is happening and carries no number.
    await expect(entry.getByRole('button', { name: 'Downloading…', exact: true })).toBeDisabled()
    await expectHalfway(entry.locator('progress'))
  }
  expect((await basic.boundingBox())?.height).toBe(before?.height)

  // One finishing leaves the other's bar alone.
  await releaseBook(page, 'basic-ltr.epub')
  await expect(basic.getByRole('button', { name: 'Open' })).toBeVisible()
  await expect(basic.locator('progress')).toHaveCount(0)
  await expectHalfway(clips.locator('progress'))
  await releaseBook(page, 'scripted-clips.epub')
  await expect(clips.getByRole('button', { name: 'Open' })).toBeVisible()
})

test('a download of unknown size shows a moving bar and the amount so far', async ({ page }) => {
  await holdBooks(page, ['basic-ltr.epub'], false)
  await page.goto(`/?book=${encodeURIComponent(`${FIXTURES}/basic-ltr.epub`)}`)
  await expect(page.getByRole('status')).toHaveText('Downloading the book…')
  await expect(page.locator('progress')).toHaveJSProperty('position', -1)
  await expect(page.getByText(/^\d+\.\d MB$/)).toBeVisible()
  await releaseBook(page, 'basic-ltr.epub')
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: 'Chapter One' }),
  ).toBeVisible()
})

test('the settings dialog shows an automatic update running and offers no second one', async ({
  page,
}) => {
  await holdBooks(page, ['versioned-v2.epub'])
  await page.goto('/')
  await page.setInputFiles('input[type=file]', 'fixtures/build/versioned-v1.epub')
  const section = page.frameLocator('iframe')
  await expect(section.getByRole('heading', { name: 'Version One' })).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  await loadRichCatalog(page)
  await followRichCatalog(page)
  await page.getByRole('button', { name: 'Library' }).click()
  await page.getByRole('button', { name: /^Versioned Book/ }).click()

  await expectHalfway(page.locator('main progress'))
  await page.getByRole('button', { name: 'Settings, update available' }).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  await expect(dialog.getByRole('button', { name: 'Updating…', exact: true })).toBeDisabled()
  await expectHalfway(dialog.locator('progress'))
  await expect(dialog.getByRole('status').filter({ hasText: 'Updating the book…' })).toHaveCount(1)
  await releaseBook(page, 'versioned-v2.epub')
  await expect(section.getByRole('heading', { name: 'Version Two' })).toBeVisible()
})
