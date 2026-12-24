<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte'
  import { MediaQuery } from 'svelte/reactivity'
  import { t } from '../i18n/index.svelte'
  import SettingsDialog from '../settings/SettingsDialog.svelte'
  import PictureViewer from './PictureViewer.svelte'
  import type { FetchProgress } from '../catalog/fetch-progress'
  import Progress from '../ui/Progress.svelte'
  import PageEdges from './PageEdges.svelte'
  import { attachSwipe, type SwipeDirection } from './swipe'
  import { settings, type Spread } from '../settings/index.svelte'
  import { bookContentCss } from '../theme/book'
  import { decideScripting } from '../scripting/consent'
  import { backdropClose } from '../ui/backdrop.svelte'
  import {
    bookIsScripted,
    contributorsText,
    goToAndFocus,
    goToPlace,
    languageMapText,
    openBook,
    reviveScroller,
    type FoliateViewElement,
    type TocItem,
  } from './foliate'
  import { keyIsClaimed } from './keys'
  import { chapterOutline, type OutlineEntry } from './outline'
  import type { PlaceLink } from './place-link'

  interface Props {
    file: Blob
    /** The book's library id, which it is served under while open (docs/SERVED_BOOK.md). */
    bookId: string
    initialPosition?: string | null
    /** Book-level fraction to open at when there is no position: an updated
     *  book reopens about where it was. */
    startFraction?: number
    /** The place the opening link names; wins over `initialPosition` when
     *  the book has it (docs/SPEC.md, place links). */
    place?: PlaceLink | null
    /** A place named while the book is open (a new link's fragment): go there. */
    jump?: PlaceLink | null
    /** Recorded scripting consent from the book's metadata record (§3.4). */
    scriptingConsent?: boolean | undefined
    /** The URL this book was fetched from (`?book=`), offered to the editor. */
    sourceUrl?: string | null
    /** False for an embedded copy, whose session trust is not a stored answer. */
    trustEditable?: boolean
    onrelocate: (location: { cfi: string; fraction: number }) => void
    onconsent: (granted: boolean) => void
    ondownload: () => void
    /** Present when a catalog offers a newer version of this book. */
    onupdate?: () => Promise<void>
    /** How far an update of this book has got: null when none is running. */
    updating?: FetchProgress | null
    onclose: () => void
  }
  let {
    file,
    bookId,
    initialPosition = null,
    startFraction = undefined,
    place = null,
    jump = null,
    scriptingConsent = undefined,
    sourceUrl = null,
    trustEditable = true,
    onrelocate,
    onconsent,
    ondownload,
    onupdate = undefined,
    updating = null,
    onclose,
  }: Props = $props()

  let container: HTMLDivElement
  let tocDialog: HTMLDialogElement
  let consentDialog: HTMLDialogElement
  let settingsDialog: SettingsDialog
  let pictureViewer: PictureViewer
  let view = $state<FoliateViewElement>()
  let error = $state('')
  // Only a scripted book has anything to trust, so only it gets the toggle.
  let scripted = $state(false)
  // The TOC entry the reading position falls under, marked in the drawer.
  let currentTocItem = $state.raw<TocItem | null>(null)
  // The book's own cover, shown at the head of the contents drawer.
  let coverUrl = $state('')
  // A link named a place the book does not have; said once, until dismissed.
  let placeMissing = $state(false)
  // Whether a link or contents jump can be undone (docs/SPEC.md, "Back to
  // where you were"): the view's own history, not the browser's.
  let canGoBack = $state(false)
  // While a picture is shown fullscreen, the reader behind it is inert.
  let viewingPicture = $state(false)
  // The shown chapter's sections, and its index in the book's sections
  // (docs/SPEC.md, "A chapter's sections beside the text"). The scrolled
  // flow holds one chapter at a time, so the latest load is the one shown.
  let outline = $state.raw<{ index: number; entries: OutlineEntry[] }>({ index: -1, entries: [] })
  // The width of the book and its side columns, which decides whether the
  // outline fits beside the text.
  let bodyWidth = $state(0)
  let paneWidth = $state(0)

  // A place named while the book is open moves there without reopening.
  $effect(() => {
    const target = jump
    const opened = view
    if (!target || !opened) return
    untrack(() => {
      placeMissing = false
      void goToPlace(opened, target).then((found) => {
        placeMissing = !found
      })
    })
  })

  // Reading-comfort settings apply live (§3.5): flow via the renderer's
  // observed attribute, font size and theme via injected section CSS.
  $effect(() => {
    view?.renderer.setAttribute('flow', settings.flow)
  })
  // The paginator fits up to max-column-count columns to the viewport; 1
  // clamps it to a single column at any width. Ignored while scrolled.
  // Changing it resizes nothing, so the paginator's ResizeObserver never fires
  // — re-render explicitly, or the new count waits for the next resize. The
  // opening value is applied in openBook, so this only fires on a real change
  // and never re-renders a view that has not painted yet.
  $effect(() => {
    const renderer = view?.renderer
    if (!renderer) return
    const value = columnCap(settings.spread)
    if (renderer.getAttribute('max-column-count') === value) return
    renderer.setAttribute('max-column-count', value)
    renderer.render?.()
  })
  $effect(() => {
    view?.renderer.setStyles?.(bookContentCss(settings))
  })

  // 2 is the paginator's own default cap: up to two columns where they fit.
  function columnCap(spread: Spread): string {
    return spread === 'single' ? '1' : '2'
  }

  const toc = $derived(view?.book.toc ?? [])
  const title = $derived(languageMapText(view?.book.metadata?.title))

  // The window title names the open book (docs/SPEC.md, the reader view), so
  // assistive technology announces which book a window or tab holds; the
  // app's own title comes back when the book closes.
  $effect(() => {
    if (!title) return
    const appTitle = document.title
    document.title = `${title} — ${appTitle}`
    return () => {
      document.title = appTitle
    }
  })
  const author = $derived(contributorsText(view?.book.metadata?.author))
  // Pinning needs room for a readable book beside the column; on a narrower
  // window a pinned setting waits, and the contents open as the drawer.
  const wide = new MediaQuery('min-width: 50rem')
  const pinned = $derived(settings.tocPinned && wide.current)
  // The outline shows only where the text beside it keeps a readable width.
  // In the scrolled flow foliate pads the text on each side by a share of
  // the book's width (paginator.js, --_gap 7%, turned into g / (1 - g)), so
  // the text is that width less two gutters, up to foliate's 720px measure.
  const OUTLINE_REM = 14
  const SMALLEST_TEXT = 600
  const FOLIATE_GAP = 0.07
  const outlineFits = $derived.by(() => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const book = bodyWidth - paneWidth - OUTLINE_REM * rem
    const gutter = FOLIATE_GAP / (1 - FOLIATE_GAP)
    return book * (1 - 2 * gutter) >= SMALLEST_TEXT
  })
  const showOutline = $derived(
    pinned && settings.flow === 'scrolled' && outline.entries.length >= 2 && outlineFits,
  )
  // Toolbar paging is logical (§3.3: "next" advances in reading order); only
  // the arrow glyphs are physical, following the book's progression direction.
  const bookIsRtl = $derived(view?.book.dir === 'rtl')

  // Closing any modal dialog over the book (contents, settings, consent),
  // by any means, revives the scrolled flow's scroller: a backdrop tap left
  // it unscrollable on iPhone Safari (reviveScroller). A dialog's close
  // event does not bubble, so it is caught on the way down.
  $effect(() => {
    const onClose = (event: Event) => {
      if (view && event.target instanceof HTMLDialogElement) reviveScroller(view)
    }
    document.addEventListener('close', onClose, true)
    return () => document.removeEventListener('close', onClose, true)
  })

  onMount(() => {
    let disposed: FoliateViewElement | undefined
    openBook({
      file,
      bookId,
      container,
      lastLocation: initialPosition,
      place,
      onPlaceMissing: () => (placeMissing = true),
      startFraction,
      flow: settings.flow,
      maxColumnCount: columnCap(settings.spread),
      styles: bookContentCss(settings),
      allowScripts: scriptingConsent === true,
      onSectionLoad: handleSectionLoad,
      onRelocate: (location) => {
        currentTocItem = location.tocItem ?? null
        onrelocate({ cfi: location.cfi, fraction: location.fraction })
      },
    })
      .then((opened) => {
        view = opened
        disposed = opened
        opened.history.addEventListener('index-change', () => {
          canGoBack = opened.history.canGoBack
        })
        canGoBack = opened.history.canGoBack
        void opened.book.getCover?.().then((cover) => {
          if (cover && disposed === opened) coverUrl = URL.createObjectURL(cover)
        })
        // §3.4 step 3: a scripted book with no recorded answer renders
        // stripped (that already happened) and asks once.
        scripted = bookIsScripted(opened.book)
        if (decideScripting(scripted, scriptingConsent) === 'ask') {
          consentDialog.showModal()
        }
      })
      .catch((cause: unknown) => {
        error = t('This book could not be opened.') + ' ' + String(cause)
      })
    return () => {
      disposed?.close()
      disposed?.remove()
      disposed = undefined
      if (coverUrl) URL.revokeObjectURL(coverUrl)
    }
  })

  // Book sections live in same-origin iframes that swallow keyboard events,
  // so paging keys are attached to each section as it loads: on its window,
  // so they run after the book's own key listeners (on its elements and
  // document, however late its script added them) and see their
  // preventDefault. The iframe also needs an accessible name, which foliate
  // does not set.
  function handleSectionLoad(doc: Document, fixedLayout: boolean, index: number): void {
    // The first chapter loads before openBook resolves, so `view` is not set
    // yet: the index is kept and the chapter's href looked up on a jump.
    outline = { index, entries: fixedLayout ? [] : chapterOutline(doc) }
    doc.defaultView?.addEventListener('keydown', handleKeydown)
    // Foliate swipes reflowable sections itself; a fixed-layout page is
    // swiped here (docs/SPEC.md, "Swiping fixed-layout pages").
    if (fixedLayout) attachSwipe(doc, handleSwipe, browserIsZoomed)
    // On the section's window, so it runs after the book's own click
    // listeners (on its elements and document) and sees their preventDefault.
    doc.defaultView?.addEventListener('click', handlePictureClick)
    doc.defaultView?.frameElement?.setAttribute('title', t('Book content'))
  }

  // A tapped picture opens fullscreen (docs/SPEC.md, "A picture fullscreen"),
  // except a small ornament, one inside something the book makes tappable
  // (a §8 clip span among them), or one whose tap the book's script cancelled.
  const SMALLEST_PICTURE = 64
  const TAPPABLE = 'a[href], button, label, [role="button"], [onclick], span.clip'

  function handlePictureClick(event: MouseEvent): void {
    if (event.defaultPrevented) return
    const target = event.target as Element | null
    const picture = target?.closest?.('img, image')
    if (!picture || picture.closest(TAPPABLE)) return
    const { width, height } = picture.getBoundingClientRect()
    if (width < SMALLEST_PICTURE && height < SMALLEST_PICTURE) return
    const url = pictureUrl(picture)
    if (!url) return
    event.preventDefault()
    pictureViewer.open(url, picture.getAttribute('alt') ?? '')
  }

  function pictureUrl(picture: Element): string | null {
    if (picture.localName === 'img') {
      const img = picture as HTMLImageElement
      return img.currentSrc || img.src || null
    }
    const href = picture.getAttribute('href') ?? picture.getAttributeNS(XLINK, 'href')
    if (!href) return null
    try {
      return new URL(href, picture.ownerDocument.baseURI).href
    } catch {
      return null
    }
  }
  const XLINK = 'http://www.w3.org/1999/xlink'

  // The finger's physical direction: moving left reveals what is to the
  // right, and goLeft/goRight map that to reading order (§3.3).
  // One turn at a time: foliate's fixed-layout renderer does not guard
  // against a turn starting while the last is still loading, and a quick
  // double flick would garble the spread. A turn whose page was torn down
  // never settles, so the guard lifts after a while regardless.
  let swipeTurning = false
  const SWIPE_TURN_LIMIT = 1500

  function handleSwipe(direction: SwipeDirection): void {
    if (swipeTurning || !view) return
    if (tocDialog?.open || consentDialog?.open || settingsDialog?.isOpen()) return
    if (pictureViewer?.isOpen()) return
    swipeTurning = true
    const turn = direction === 'left' ? view.goRight() : view.goLeft()
    const limit = new Promise((resolve) => setTimeout(resolve, SWIPE_TURN_LIMIT))
    void Promise.race([turn, limit]).finally(() => (swipeTurning = false))
  }

  // A pinch on the reader zooms the browser's view of it; a swipe then moves
  // that view rather than turning the page.
  function browserIsZoomed(): boolean {
    return (window.visualViewport?.scale ?? 1) > 1.01
  }

  function handleConsentAnswer(granted: boolean): void {
    consentDialog.close()
    onconsent(granted)
  }

  function handleKeydown(event: KeyboardEvent): void {
    // A key the book's own script handled is the book's (a game's arrows).
    if (event.defaultPrevented) return
    if (tocDialog?.open || consentDialog?.open || settingsDialog?.isOpen()) return
    if (pictureViewer?.isOpen()) return
    // A key the focused control acts on itself (a select's arrows, a
    // button's Space) is left to it; every other paging key pages.
    if (keyIsClaimed(event.target, event.key)) return
    switch (event.key) {
      // Arrows are physical; goLeft/goRight map them to logical prev/next
      // from the book's page-progression direction (§3.3).
      case 'ArrowLeft':
        view?.goLeft()
        break
      case 'ArrowRight':
        view?.goRight()
        break
      case 'PageUp':
        view?.prev()
        break
      case 'PageDown':
      case ' ':
        view?.next()
        break
      default:
        return
    }
    event.preventDefault()
  }

  // Opens the drawer with the current chapter's entry in view, so a long
  // contents list starts where the reader is.
  function openToc(): void {
    tocDialog.showModal()
    tocDialog.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' })
  }

  // Pinned beside the book, the contents stay, so a reader can skip between
  // chapters. As a drawer they close and focus moves into the book where the
  // entry leads (docs/SPEC.md), so reading carries on from there.
  function goToEntry(item: TocItem): void {
    if (!item.href || !view) return
    if (pinned) {
      void view.goTo(item.href)
      return
    }
    tocDialog.close()
    void goToAndFocus(view, item.href)
  }

  // Pinning moves the contents from the drawer into a column beside the book;
  // the book re-lays out to the narrower width as on any resize.
  function pinToc(): void {
    tocDialog.close()
    settings.tocPinned = true
  }

  // A section of the chapter, by its id as written: foliate splits the href
  // on '#' and decodes only the path. A move like a link, so Back returns.
  function goToSection(entry: OutlineEntry): void {
    const href = view?.book.sections?.[outline.index]?.id
    if (href) void view?.goTo(`${href}#${entry.id}`)
  }

  // Keeps bodyWidth and paneWidth current as the window and the pinned
  // contents change. The book's own column is not measured: it narrows when
  // the outline shows, which would feed back into whether it shows.
  function measureBody(body: HTMLElement): () => void {
    return observeWidth(body, (width) => (bodyWidth = width))
  }
  function measurePane(pane: HTMLElement): () => void {
    const stop = observeWidth(pane, (width) => (paneWidth = width))
    return () => {
      stop()
      paneWidth = 0
    }
  }
  function observeWidth(element: HTMLElement, onwidth: (width: number) => void): () => void {
    const observer = new ResizeObserver(() => onwidth(element.getBoundingClientRect().width))
    observer.observe(element)
    return () => observer.disconnect()
  }

  // Brings the current entry into view once, when the pinned column appears.
  function showCurrent(pane: HTMLElement): void {
    pane.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' })
  }
</script>

{#snippet tocEntries(items: TocItem[])}
  <ul>
    {#each items as item (item)}
      <li>
        {#if item.href}
          <button
            onclick={() => goToEntry(item)}
            aria-current={item === currentTocItem ? 'true' : undefined}>{item.label}</button
          >
        {:else}
          <span>{item.label}</span>
        {/if}
        {#if item.subitems?.length}
          {@render tocEntries(item.subitems)}
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet tocPanel(controls: Snippet)}
  <header class="toc-head">
    {#if coverUrl}
      <img class="toc-cover" src={coverUrl} alt="" />
    {/if}
    <div class="toc-book">
      <p class="toc-title">{title}</p>
      {#if author}
        <p class="toc-author">{author}</p>
      {/if}
    </div>
    {@render controls()}
  </header>
  {#if toc.length > 0}
    <nav>
      {@render tocEntries(toc)}
    </nav>
  {:else}
    <p>{t('This book has no table of contents.')}</p>
  {/if}
{/snippet}

{#snippet pinIcon()}
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path
      d="M5.5 1.5h5M6.5 1.5v4.5L4 9h8L9.5 6V1.5M8 9v5.5"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
{/snippet}

<!-- An icon, not the ↶ glyph: that glyph comes from a fallback font whose
     taller line made the button taller than its neighbours. Inline at 1em,
     it sits in the button's own line, so the height matches. -->
{#snippet backIcon()}
  <svg class="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path
      d="M5.5 3.5 2.5 6.5l3 3M2.5 6.5h7a3.5 3.5 0 0 1 0 7H8"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
{/snippet}

<svelte:window onkeydown={handleKeydown} />

<div class="reader">
  <header class="toolbar" inert={viewingPicture}>
    <button onclick={onclose} aria-label={t('Library')} title={t('Library')}>←</button>
    {#if !pinned}
      <button onclick={openToc} aria-label={t('Contents')} title={t('Contents')}>☰</button>
    {/if}
    {#if canGoBack}
      <button onclick={() => view?.history.back()} aria-label={t('Back')} title={t('Back')}
        >{@render backIcon()}</button
      >
    {/if}
    <h1>{title}</h1>
    <button
      class:has-update={onupdate !== undefined}
      onclick={() => settingsDialog.open()}
      aria-label={onupdate ? t('Settings, update available') : t('Settings')}
      title={onupdate ? t('Settings, update available') : t('Settings')}>⚙</button
    >
    <button onclick={() => view?.prev()} aria-label={t('Previous page')} title={t('Previous page')}
      >{bookIsRtl ? '›' : '‹'}</button
    >
    <button onclick={() => view?.next()} aria-label={t('Next page')} title={t('Next page')}
      >{bookIsRtl ? '‹' : '›'}</button
    >
  </header>
  <div class="body" inert={viewingPicture} {@attach measureBody}>
    {#if pinned}
      <aside
        class="toc toc-pane"
        aria-label={t('Contents')}
        {@attach showCurrent}
        {@attach measurePane}
      >
        {#snippet paneControls()}
          <button
            onclick={() => (settings.tocPinned = false)}
            aria-label={t('Close')}
            title={t('Close')}>✕</button
          >
        {/snippet}
        {@render tocPanel(paneControls)}
      </aside>
    {/if}
    <main aria-label={t('Book')}>
      {#if error}
        <p role="alert">{error}</p>
      {/if}
      {#if updating !== null}
        <div class="update-note">
          <span role="status">{t('Updating the book…')}</span>
          <Progress progress={updating} />
        </div>
      {/if}
      {#if placeMissing}
        <p role="status" class="place-note">
          {t('The place this link points to was not found in this book.')}
          <button onclick={() => (placeMissing = false)} aria-label={t('Close')} title={t('Close')}
            >✕</button
          >
        </p>
      {/if}
      <div class="stage">
        <div class="view" bind:this={container}></div>
        {#if view}
          <PageEdges {view} />
        {/if}
      </div>
    </main>
    {#if showOutline}
      <nav class="outline" aria-label={t('Sections')}>
        <ul>
          {#each outline.entries as entry (entry.id)}
            <li class:sub={entry.level === 3}>
              <button onclick={() => goToSection(entry)} dir="auto">{entry.label}</button>
            </li>
          {/each}
        </ul>
      </nav>
    {/if}
  </div>
  <PictureViewer bind:this={pictureViewer} onopenchange={(open) => (viewingPicture = open)} />
</div>

<SettingsDialog
  bind:this={settingsDialog}
  reading={{
    trust:
      scripted && trustEditable
        ? { consent: scriptingConsent === true, ontoggle: onconsent }
        : undefined,
    sourceUrl,
    ondownload,
    onupdate,
    updating,
  }}
/>

<!-- §3.4 one-time consent prompt. Enable and Keep-off both persist via
     onconsent; dismissing (Esc) records nothing and re-asks next open. -->
<dialog
  bind:this={consentDialog}
  class="consent"
  aria-label={t('Interactive features')}
  use:backdropClose
>
  <p>{t('This book has interactive features (audio, and similar). Enable them?')}</p>
  <div class="consent-actions">
    <button onclick={() => handleConsentAnswer(true)}>{t('Enable them')}</button>
    <button onclick={() => handleConsentAnswer(false)}>{t('Keep them off')}</button>
  </div>
</dialog>

<dialog bind:this={tocDialog} class="toc" aria-label={t('Contents')} use:backdropClose>
  {#snippet drawerControls()}
    {#if wide.current}
      <button
        onclick={pinToc}
        aria-label={t('Pin beside the book')}
        title={t('Pin beside the book')}>{@render pinIcon()}</button
      >
    {/if}
    <button onclick={() => tocDialog.close()} aria-label={t('Close')} title={t('Close')}>✕</button>
  {/snippet}
  {@render tocPanel(drawerControls)}
</dialog>

<style>
  /* Positioned: the picture view fills it (see PictureViewer). */
  .reader {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100svh;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.5rem;
    border-block-end: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
  }

  .place-note {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin: 0;
    padding: 0.25rem 1rem;
    border-block-end: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
  }

  .toolbar h1 {
    flex: 1;
    margin: 0;
    font-size: 1rem;
    font-weight: normal;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .toolbar button {
    font-size: 1rem;
    min-inline-size: 2rem;
  }

  .toolbar .icon {
    inline-size: 1em;
    block-size: 1em;
    vertical-align: -0.125em;
  }

  /* A dot on the settings button, matching the library cover's update badge. */
  .toolbar button.has-update {
    position: relative;
  }

  .toolbar button.has-update::after {
    content: '';
    position: absolute;
    inset-block-start: -0.2rem;
    inset-inline-end: -0.2rem;
    inline-size: 0.75rem;
    block-size: 0.75rem;
    border-radius: 50%;
    background: var(--app-notice);
    border: 2px solid Canvas;
  }

  /* The book, with the pinned contents column beside it when there is one. */
  .body {
    flex: 1;
    min-block-size: 0;
    display: flex;
  }

  .toc-pane {
    flex: none;
    box-sizing: border-box;
    inline-size: 20rem;
    overflow-y: auto;
    padding-inline: 1rem;
    border-inline-end: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
  }

  /* The chapter's sections, at the inline end opposite the contents; outside
     the book's scroller, so it stays put while the text scrolls. */
  .outline {
    flex: none;
    box-sizing: border-box;
    inline-size: 14rem;
    overflow-y: auto;
    padding: 1rem;
    border-inline-start: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
    font-size: 0.875rem;
  }

  .outline ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .outline li.sub {
    padding-inline-start: 1rem;
  }

  .outline button {
    display: block;
    inline-size: 100%;
    padding: 0.375rem 0.5rem;
    background: none;
    border: none;
    color: CanvasText;
    cursor: pointer;
    font: inherit;
    text-align: start;
    overflow-wrap: anywhere;
  }

  @media (hover: hover) {
    .outline button:hover {
      background: color-mix(in srgb, CanvasText 6%, Canvas);
    }
  }

  .toc-head button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  main {
    position: relative;
    flex: 1;
    min-inline-size: 0;
    min-block-size: 0;
    display: flex;
    flex-direction: column;
  }

  /* Over the page rather than above it, so the old copy does not reflow
     while the new one downloads. */
  .update-note {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.6rem;
    padding: 0.25rem 1rem;
    background: Canvas;
    border-block-end: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
  }

  /* Positioned: the page edges sit over the book (see PageEdges). */
  .stage {
    position: relative;
    flex: 1;
    min-block-size: 0;
    display: flex;
    flex-direction: column;
  }

  .view {
    flex: 1;
    min-block-size: 0;
    display: flex;
    flex-direction: column;
  }

  /* While a book is open, a drag on the page never starts the browser's pull
     to refresh, which would reload the reader in the middle of a swipe. */
  :global(html:has(.reader)) {
    overscroll-behavior-y: none;
  }

  .view :global(foliate-view) {
    flex: 1;
    min-block-size: 0;
  }

  dialog.consent {
    max-inline-size: 24rem;
  }

  .consent-actions {
    display: flex;
    gap: 0.5rem;
    justify-content: end;
  }

  .consent-actions button {
    font: inherit;
  }

  dialog.toc {
    margin: 0;
    inset-block-start: 0;
    inset-inline-start: 0;
    /* border-box so the 100svh height includes the padding — with the default
       content-box, padding pushed the drawer past the viewport and the tail
       of a long TOC scrolled off-screen and clipped. */
    box-sizing: border-box;
    block-size: 100svh;
    /* Override the UA modal cap (max-height: calc(100% - 6px - 2em)), which
       otherwise leaves a backdrop gap below the drawer. */
    max-block-size: 100svh;
    border: none;
    border-inline-end: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
    /* Fixed-width drawer (capped on narrow screens) so long titles wrap
       instead of stretching it to the longest entry. */
    inline-size: 22rem;
    max-inline-size: 85vw;
    overflow-y: auto;
    /* No top padding: the sticky header carries it, or entries scrolling
       up show through the padding strip above the header. */
    padding-block-start: 0;
  }

  .toc ul {
    list-style: none;
    padding-inline-start: 1rem;
    margin: 0.25rem 0;
  }

  .toc nav > ul {
    padding-inline-start: 0;
  }

  /* Sticky book header (cover, title, close) so the close button stays
     reachable while the list scrolls. */
  .toc-head {
    display: flex;
    align-items: start;
    gap: 0.75rem;
    position: sticky;
    inset-block-start: 0;
    background: Canvas;
    padding-block: 1rem 0.75rem;
    border-block-end: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
  }

  .toc-cover {
    inline-size: 3rem;
    block-size: auto;
    max-block-size: 4.5rem;
    object-fit: contain;
    box-shadow: 0 1px 3px color-mix(in srgb, CanvasText 30%, transparent);
  }

  .toc-book {
    flex: 1;
    min-inline-size: 0;
    align-self: center;
  }

  .toc-book p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .toc-title {
    font-weight: 600;
  }

  .toc-author {
    font-size: 0.875rem;
    color: color-mix(in srgb, CanvasText 65%, Canvas);
  }

  .toc-head button {
    font: inherit;
    min-inline-size: 2rem;
  }

  .toc nav button,
  .toc li > span {
    display: block;
    inline-size: 100%;
    text-align: start;
    /* Break even long unbroken tokens (slugs, filenames) rather than overflow. */
    overflow-wrap: anywhere;
  }

  /* Each entry is a roomy row with a hairline rule beneath it. */
  .toc nav button,
  .toc li > span {
    padding: 0.75rem 0.5rem;
    border-block-end: 1px solid color-mix(in srgb, CanvasText 12%, Canvas);
  }

  .toc nav button {
    background: none;
    border-inline: none;
    border-block-start: none;
    color: CanvasText;
    cursor: pointer;
    font: inherit;
  }

  /* Only where the pointer really hovers: a touch screen leaves :hover on the
     last thing touched, which then looks half-current. */
  @media (hover: hover) {
    .toc nav button:hover {
      background: color-mix(in srgb, CanvasText 6%, Canvas);
    }
  }

  /* The chapter being read: tinted and bolder, so it reads without colour. */
  .toc nav button[aria-current='true'] {
    background: color-mix(in srgb, CanvasText 10%, Canvas);
    font-weight: 600;
  }
</style>
