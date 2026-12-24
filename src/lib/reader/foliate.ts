// The one module that touches the vendored engine. It registers the
// <foliate-view> custom element and types the exact API surface READ.html
// uses (the engine is untyped JS; changes to the two load-path integration
// points are guarded by scripts/vendor-check.mjs).
import { makeBook } from '../../../vendor/foliate-js/view.js'
import { rewriteDataSrcMarkup } from '../scripting/data-src'
import { STRIPPABLE_TYPES, stripScripts } from '../scripting/strip'
import { isBookServingAvailable, servedSectionUrl, startBookServer } from './book-server'
import { resolvePlace, type PlaceLink } from './place-link'
import {
  focusLinkTarget,
  linkAtRange,
  linkFocusTarget,
  trackLinkReturns,
  type LinkAnchor,
  type TrackableHistory,
} from './link-focus'

export interface TocItem {
  label: string
  href?: string
  subitems?: TocItem[] | null
}

interface ManifestItem {
  href: string
  mediaType?: string
  properties?: string[]
}

interface FoliateBook {
  metadata?: { title?: unknown; author?: unknown; identifier?: unknown; modified?: unknown }
  toc?: TocItem[]
  dir?: string
  transformTarget: EventTarget
  getCover?: () => Promise<Blob | null>
  /** `servedURL` is set by the reader where the book is served (vendored patch 8). */
  sections?: {
    id: string
    /** The spine itemref's `linear`; 'no' for a chapter outside the reading order. */
    linear?: string
    servedURL?: string
    createDocument?: () => Promise<Document>
  }[]
  resources?: {
    spine?: { properties?: string[] }[]
    manifest?: ManifestItem[]
  }
  loadBlob?: (href: string) => Promise<Blob | null>
}

// §3.4 step 1: detect scripted books before rendering. The publisher
// contract (§8) declares `properties="scripted"` on spine itemrefs; the
// EPUB 3 spec puts it on manifest items. Honor both.
export function bookIsScripted(book: FoliateBook): boolean {
  const spine = book.resources?.spine ?? []
  const manifest = book.resources?.manifest ?? []
  return (
    spine.some((item) => item.properties?.includes('scripted')) ||
    manifest.some((item) => item.properties?.includes('scripted'))
  )
}

interface Relocation {
  fraction: number
  cfi: string
  /** The TOC entry the position falls under — one of `book.toc`'s own
   *  objects — or null/undefined where the book has none. */
  tocItem?: TocItem | null
  /** The section shown: `current` is its index in `book.sections`. */
  section?: { current: number }
}

/** The view's own record of moves (links and contents jumps; paging replaces
 *  the current step rather than adding one). */

interface SectionLoadDetail {
  doc: Document
  index: number
}

export interface FoliateViewElement extends HTMLElement {
  book: FoliateBook
  lastLocation?: Relocation
  history: TrackableHistory
  /** True for a `pre-paginated` book, rendered by foliate's fixed-layout
   *  renderer; set by open(). */
  isFixedLayout?: boolean
  /** The paginator (or fixed-layout) element; supports the `flow` attribute
   *  and per-section user-style injection. */
  // render() re-runs the paginator's layout. Attributes that resize the
  // element re-render via its ResizeObserver; ones that only change a CSS
  // custom property (max-column-count) need this called explicitly, exactly
  // as the paginator does internally for max-inline-size.
  renderer: HTMLElement & {
    setStyles?: (css: string) => void
    render?: () => void
    /** The section documents on show, with their spine index. */
    getContents?: () => { index: number; doc: Document }[]
  }
  open(book: FoliateBook): Promise<void>
  init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>
  goTo(target: string | number): Promise<unknown>
  /** Where a CFI or href points, without going there; undefined if nowhere. */
  resolveNavigation(target: string): { index: number } | undefined
  goToFraction(fraction: number): Promise<unknown>
  /** The CFI of a range in a section. */
  getCFI(index: number, range: Range): string
  goLeft(): Promise<unknown>
  goRight(): Promise<unknown>
  prev(distance?: number): Promise<void>
  next(distance?: number): Promise<void>
  close(): void
}

interface LoaderDataDetail {
  data: unknown
  type: string
  /** Resource href, set read-only by the Loader. */
  name?: string
}

// Both markup transforms run in the Loader's 'data' hook, before the
// resource's blob: URL is created — nothing a book script can observe ever
// carries the untransformed markup. Stripping (§3.4, non-consented) and the
// data-src rewrite (§8, consented) are mutually exclusive. Where the
// book is served (book-server.ts) the result is also kept by section href:
// it is what the served URL answers when the section's frame navigates there.
function attachMarkupTransform(
  book: FoliateBook,
  allowScripts: boolean,
  dataSrcUrlCache: Map<string, string>,
  sectionMarkup: Map<string, string> | null,
): void {
  book.transformTarget.addEventListener('data', (event) => {
    const detail = (event as CustomEvent<LoaderDataDetail>).detail
    if (!STRIPPABLE_TYPES.includes(detail.type)) return
    const sectionHref = detail.name ?? ''
    detail.data = Promise.resolve(detail.data).then(async (data) => {
      if (typeof data !== 'string') return data
      const markup = allowScripts
        ? await rewriteDataSrc(book, data, detail.type, sectionHref, dataSrcUrlCache)
        : stripScripts(data, detail.type)
      sectionMarkup?.set(sectionHref, markup)
      return markup
    })
  })
}

// EPUB metadata values may be language maps ({lang: text}) rather than
// strings; contributors are objects with a `name` language map.
export function languageMapText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const first = Object.values(value)[0] as unknown
    if (typeof first === 'string') return first
  }
  return ''
}

export function contributorsText(value: unknown): string {
  const list = Array.isArray(value) ? value : value ? [value] : []
  return list
    .map((entry) => languageMapText((entry as { name?: unknown })?.name ?? entry))
    .filter(Boolean)
    .join(', ')
}

export interface BookInfo {
  title: string
  author: string
  identifier: string
  /** The EPUB's dcterms:modified (Release Identifier version), '' if absent. */
  modified: string
  cover: Blob | null
}

export async function readBookInfo(file: Blob): Promise<BookInfo> {
  const book = (await makeBook(file)) as FoliateBook
  return {
    title: languageMapText(book.metadata?.title),
    author: contributorsText(book.metadata?.author),
    identifier: typeof book.metadata?.identifier === 'string' ? book.metadata.identifier : '',
    modified: typeof book.metadata?.modified === 'string' ? book.metadata.modified : '',
    cover: (await book.getCover?.()) ?? null,
  }
}

// §8: each consented section's book-file `data-src` values become blob: URLs
// (src/lib/scripting/data-src.ts); this supplies the bytes from the book
// itself, one URL per file for the book's lifetime.
function rewriteDataSrc(
  book: FoliateBook,
  markup: string,
  mediaType: string,
  sectionHref: string,
  urlCache: Map<string, string>,
): Promise<string> {
  return rewriteDataSrcMarkup(markup, mediaType, sectionHref, async (href) => {
    const cached = urlCache.get(href)
    if (cached) return cached
    const data = await book.loadBlob?.(href)
    if (!data) return null
    const type = book.resources?.manifest?.find((item) => item.href === href)?.mediaType
    const url = URL.createObjectURL(type ? new Blob([data], { type }) : data)
    urlCache.set(href, url)
    return url
  })
}

export interface OpenBookOptions {
  file: Blob
  container: HTMLElement
  /** EPUB CFI to restore; omit to start from the beginning. */
  lastLocation?: string | null
  /** A place named by the link the book was opened from; it wins over
   *  `lastLocation` when the book has it (docs/SPEC.md, place links). */
  place?: PlaceLink | null
  /** Called when `place` names nowhere in the book; the book then opens as
   *  it would have without it. */
  onPlaceMissing?: () => void
  /** Book-level fraction (0..1) to open at when there is no CFI to restore:
   *  an updated book, whose old CFI may not survive the edits. */
  startFraction?: number
  /** Initial renderer flow ('paginated' | 'scrolled'), applied before first render. */
  flow?: string
  /** Initial paginator column cap ('1' forces a single column), applied
   *  before first render. */
  maxColumnCount?: string
  /** Initial user-settings CSS injected into sections, applied before first render. */
  styles?: string
  /**
   * §3.4: true only for a book whose record carries an explicit consent
   * grant. Skips script-stripping and enables the §8 data-src rewrite.
   */
  allowScripts?: boolean
  /**
   * The id the book is served under while open (docs/SERVED_BOOK.md), where
   * a worker controls the page. Omit and nothing is served.
   */
  bookId?: string
  /** `fixedLayout`: the section is a page of a fixed-layout book; `index`
   *  is the section's place in `book.sections`. */
  onSectionLoad: (doc: Document, fixedLayout: boolean, index: number) => void
  onRelocate: (location: Relocation) => void
}

export async function openBook(options: OpenBookOptions): Promise<FoliateViewElement> {
  const book = (await makeBook(options.file)) as FoliateBook
  const allowScripts = options.allowScripts === true
  const served = options.bookId !== undefined && isBookServingAvailable() ? options.bookId : null
  const sectionMarkup = served === null ? null : new Map<string, string>()
  attachMarkupTransform(book, allowScripts, new Map(), sectionMarkup)
  // Serving starts before the first section renders, since the section's
  // own frame is the first to ask; it stops with the view.
  let stopServing = () => {}
  if (served !== null && sectionMarkup) {
    for (const section of book.sections ?? []) {
      section.servedURL = servedSectionUrl(served, section.id)
    }
    stopServing = startBookServer(served, book, allowScripts, sectionMarkup)
  }
  const view = document.createElement('foliate-view') as FoliateViewElement
  const close = view.close.bind(view)
  view.close = () => {
    stopServing()
    close()
  }
  view.addEventListener('load', (event) => {
    const { doc, index } = (event as CustomEvent<SectionLoadDetail>).detail
    options.onSectionLoad(doc, view.isFixedLayout === true, index)
  })
  // Links inside the book: go to the target, then move focus there, so a
  // keyboard or screen-reader user continues from where the link led; Back
  // returns focus to the link (docs/SPEC.md, "Back to where you were").
  const linkReturns = trackLinkReturns(view.history, (linkCfi) => {
    view.addEventListener('relocate', () => focusLinkAt(view, linkCfi), { once: true })
  })
  view.addEventListener('link', (event) => {
    event.preventDefault()
    const { a, href } = (event as CustomEvent<{ a: HTMLAnchorElement; href: string }>).detail
    const from = view.renderer.getContents?.().find((c) => c.doc === a.ownerDocument)
    if (from) {
      const range = a.ownerDocument.createRange()
      range.selectNodeContents(a)
      linkReturns.followingLink(view.getCFI(from.index, range))
    }
    void goToAndFocus(view, href)
  })
  view.addEventListener('relocate', (event) => {
    const { cfi, fraction, tocItem, section } = (event as CustomEvent<Relocation>).detail
    options.onRelocate({ cfi, fraction, tocItem: unlistedSection(view, section) ? null : tocItem })
  })
  options.container.append(view)
  await view.open(book)
  // Between open (renderer exists) and init (first section renders): settings
  // applied here take effect from the first paint, with no flash or reflow.
  if (options.flow) view.renderer.setAttribute('flow', options.flow)
  if (options.maxColumnCount) view.renderer.setAttribute('max-column-count', options.maxColumnCount)
  if (options.styles) view.renderer.setStyles?.(options.styles)
  const placeTarget = options.place ? await resolvePlace(view, options.place) : null
  if (options.place && placeTarget === null) options.onPlaceMissing?.()
  const start = placeTarget ?? options.lastLocation ?? undefined
  await view.init({ lastLocation: start })
  if (!start && options.startFraction) await view.goToFraction(options.startFraction)
  return view
}

/** Whether the section shown is outside the reading order and has no contents
 *  entry of its own: foliate then reports the entry before it, which the
 *  reader is not in (docs/SPEC.md, "Back to where you were"). */
function unlistedSection(view: FoliateViewElement, section?: { current: number }): boolean {
  if (section === undefined) return false
  const index = section.current
  if (view.book.sections?.[index]?.linear !== 'no') return false
  const listed = (items: TocItem[]): boolean =>
    items.some(
      (item) =>
        (item.href !== undefined && view.resolveNavigation(item.href)?.index === index) ||
        listed(item.subitems ?? []),
    )
  return !listed(view.book.toc ?? [])
}

/** Go to an href in the book and move focus to where it leads: the
 *  fragment's element, or the section's body (docs/SPEC.md). */
export async function goToAndFocus(view: FoliateViewElement, href: string): Promise<void> {
  const resolved = await view.goTo(href)
  const { index, anchor } = (resolved ?? {}) as { index?: number; anchor?: LinkAnchor }
  const doc = view.renderer.getContents?.().find((c) => c.index === index)?.doc
  const target = doc ? linkFocusTarget(doc, anchor) : null
  if (target) focusLinkTarget(target)
}

/** Focus the link at a CFI in the shown section, as Back returns to it. */
function focusLinkAt(view: FoliateViewElement, linkCfi: string): void {
  const resolved = view.resolveNavigation(linkCfi) as
    { index: number; anchor?: (doc: Document) => unknown } | undefined
  const doc = view.renderer.getContents?.().find((c) => c.index === resolved?.index)?.doc
  const range = doc ? resolved?.anchor?.(doc) : null
  const link =
    typeof range === 'object' && range !== null && 'startContainer' in range
      ? linkAtRange(range as Range)
      : null
  if (link) focusLinkTarget(link)
}

/** Go to a place in the open book; false when the book has no such place. */
export async function goToPlace(view: FoliateViewElement, place: PlaceLink): Promise<boolean> {
  const target = await resolvePlace(view, place)
  if (target === null) return false
  await view.goTo(target)
  return true
}

/** Widths in CSS pixels of the blank space the book leaves at each side of
 *  the renderer, with the renderer's own box (docs/SPEC.md, page edges). */
export interface BlankBands {
  box: DOMRect
  left: number
  right: number
}

/**
 * Makes the scrolled flow's scroller take touch scrolling again. On iPhone
 * Safari (seen on iOS 16.7) the book stops scrolling after the contents
 * drawer, a modal dialog, is closed by a tap on its backdrop, until the
 * section is rendered again; switching the scroller's overflow off and back
 * on is meant to make WebKit set its scrolling up afresh. Does nothing in
 * paginated flow or for fixed layout.
 */
export function reviveScroller(view: FoliateViewElement): void {
  const renderer = view.renderer
  if (renderer.localName !== 'foliate-paginator') return
  if (renderer.getAttribute('flow') !== 'scrolled') return
  const scroller = renderer.shadowRoot?.getElementById('container')
  if (!scroller) return
  const top = scroller.scrollTop
  scroller.style.overflow = 'hidden'
  void scroller.offsetHeight
  requestAnimationFrame(() => {
    scroller.style.overflow = ''
    scroller.scrollTop = top
  })
}

/**
 * The blank band either side of what the book shows. A paginated book's runs
 * from the renderer's edge to the text column: the paginator's outer margin
 * (outside the scroller) plus the section's own side padding (inside it). A
 * fixed-layout book's is the letterbox beside the page or spread, with a
 * spread's blank side. Null where
 * there is nothing to measure (scrolled flow, no page yet). Reads the
 * renderers' shadow roots, which the vendored copies open (VENDORED.md).
 */
export function blankBands(view: FoliateViewElement): BlankBands | null {
  const renderer = view.renderer
  const root = renderer.shadowRoot
  if (!root) return null
  const box = renderer.getBoundingClientRect()
  if (renderer.localName === 'foliate-paginator') {
    if (renderer.getAttribute('flow') === 'scrolled') return null
    const scroller = root.getElementById('container')
    const doc = scroller?.querySelector('iframe')?.contentDocument
    if (!scroller || !doc?.defaultView) return null
    const padding = doc.defaultView.getComputedStyle(doc.documentElement)
    const shown = scroller.getBoundingClientRect()
    return {
      box,
      left: shown.left - box.left + parseFloat(padding.paddingLeft),
      right: box.right - shown.right + parseFloat(padding.paddingRight),
    }
  }
  // A spread's blank side keeps its frame but hides the frame's iframe, so
  // the pages are the shown iframes inside shown frames.
  const pages = Array.from(root.querySelectorAll('iframe')).filter(
    (page) => page.style.display !== 'none' && page.parentElement?.style.display !== 'none',
  )
  if (pages.length === 0) return null
  const rects = pages.map((page) => page.getBoundingClientRect())
  return {
    box,
    left: Math.min(...rects.map((rect) => rect.left)) - box.left,
    right: box.right - Math.max(...rects.map((rect) => rect.right)),
  }
}
