<script lang="ts">
  import { onMount } from 'svelte'
  import { SvelteMap } from 'svelte/reactivity'
  import { t } from '../i18n/index.svelte'
  import type { BookRecord, BookStorage } from '../storage/types'
  import { updateBook } from '../storage/metadata'
  import { downloadBook } from './download'
  import Progress from '../ui/Progress.svelte'
  import { NOT_YET, type FetchProgress } from './fetch-progress'
  import { fetchCatalog, type CatalogFeed } from './feed'
  import { saveCatalog, savedCatalogs } from './saved.svelte'
  import { offersUpdate } from './updates'

  interface Props {
    /** The saved-catalog root URL for this browse session (governs trust). */
    root: string
    /** Save the root as a catalog on its first successful load. */
    save: boolean
    storage: Promise<BookStorage>
    /** Library books keyed by dc:identifier, to detect books already held. */
    libraryByIdentifier: Map<string, BookRecord>
    onopen: (record: BookRecord) => void
    /** Replaces a held book with a freshly downloaded newer version. */
    onupdate: (previous: BookRecord, updated: BookRecord) => void
    /** A download landed in storage. The entry then offers Open; nothing opens
        by itself, so several books can be fetched before choosing one. */
    onacquire: () => void
    /** Reports the current feed title, for the library's top bar. */
    ontitle: (title: string) => void
  }
  let { root, save, storage, libraryByIdentifier, onopen, onupdate, onacquire, ontitle }: Props =
    $props()

  let feed = $state<CatalogFeed>()
  let loading = $state(false)
  let error = $state('')
  // How far each running download has got, keyed by entry href: several can
  // run at once, and each entry shows its own.
  const running = new SvelteMap<string, FetchProgress>()

  // Download an entry's book and remember the feed it was listed in and the
  // catalog version it answered: the library checks that feed for updates,
  // and the entry stops offering the version once taken.
  async function acquire(
    entryHref: string,
    href: string,
    version: string | null,
    feedUrl: string,
  ): Promise<BookRecord> {
    const record = await downloadBook(await storage, href, trusted, (step) => {
      running.set(entryHref, step)
    })
    const patch: Partial<BookRecord> = {}
    if (version && record.catalogVersion !== version) patch.catalogVersion = version
    if (record.catalogUrl !== feedUrl) patch.catalogUrl = feedUrl
    if (Object.keys(patch).length === 0) return record
    await updateBook(record.id, patch)
    return { ...record, ...patch }
  }

  // Books downloaded in this session, keyed by entry href: an entry whose
  // book has no dc:identifier still turns to Open once it is held.
  const acquired = new SvelteMap<string, BookRecord>()

  // §3.4 step 4: downloads are auto-consented when the saved root is trusted.
  const trusted = $derived(savedCatalogs().find((c) => c.url === root)?.trustBooks === true)

  $effect(() => {
    ontitle(feed?.title || t('Catalog'))
  })

  onMount(() => {
    void load(root, save)
  })

  async function load(url: string, saveIt = false): Promise<void> {
    loading = true
    error = ''
    try {
      const loaded = await fetchCatalog(url)
      if (saveIt) saveCatalog(url, loaded.title)
      feed = loaded
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      loading = false
    }
  }

  // Sub-feeds load in place; the library bar's back button always returns to
  // the collection (no per-catalog breadcrumb trail).
  function browse(url: string): void {
    void load(url)
  }

  async function download(href: string, version: string | null): Promise<void> {
    running.set(href, NOT_YET)
    error = ''
    try {
      acquired.set(href, await acquire(href, href, version, feedUrl()))
      onacquire()
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      running.delete(href)
    }
  }

  // A teaser (partial entry) carries no acquisition link; resolve its detail
  // feed to the EPUB and acquire that. A detail feed with no EPUB is a loud
  // failure, not a silent no-op.
  async function resolve(detailHref: string): Promise<void> {
    running.set(detailHref, NOT_YET)
    error = ''
    try {
      const detail = await fetchCatalog(detailHref)
      const epub = detail.entries.find((entry) => entry.kind === 'epub')
      if (!epub) throw new Error(t('No EPUB found for this book.'))
      acquired.set(detailHref, await acquire(detailHref, epub.href, epub.version, detail.url))
      onacquire()
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      running.delete(detailHref)
    }
  }

  // Re-download a held book's newer version; the parent replaces the old copy.
  async function update(previous: BookRecord, href: string, version: string | null): Promise<void> {
    running.set(href, NOT_YET)
    error = ''
    try {
      const updated = await acquire(href, href, version, feedUrl())
      acquired.set(href, updated)
      onupdate(previous, updated)
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      running.delete(href)
    }
  }

  function heldBook(identifier: string | null, href: string): BookRecord | undefined {
    return (identifier ? libraryByIdentifier.get(identifier) : undefined) ?? acquired.get(href)
  }

  // The feed on screen, which an entry's book is recorded as listed in.
  function feedUrl(): string {
    return feed?.url ?? root
  }
</script>

<div class="feed">
  {#if error}
    <p role="alert">{error}</p>
  {:else if loading && !feed}
    <p>{t('Loading…')}</p>
  {/if}

  {#if feed}
    <ul class="entries">
      <!-- Keyed by position: the list is replaced wholesale on each load, and
           entries need not have unique hrefs (unsupported ones have none). -->
      {#each feed.entries as entry, index (index)}
        {@const held = heldBook(entry.identifier, entry.href)}
        {@const progress = running.get(entry.href)}
        <li>
          {#if entry.coverUrl}
            <img class="cover" src={entry.coverUrl} alt="" />
          {:else}
            <span class="cover" aria-hidden="true"></span>
          {/if}
          <div class="meta">
            <span class="title">{entry.title}</span>
            {#if entry.author}<span class="author">{entry.author}</span>{/if}
            {#if entry.summary || progress}
              <div class="detail" class:busy={progress}>
                {#if entry.summary}<span class="summary">{entry.summary}</span>{/if}
                {#if progress}<Progress {progress} />{/if}
              </div>
            {/if}
          </div>
          {#if entry.kind === 'feed'}
            <button onclick={() => browse(entry.href)}>{t('Browse')}</button>
          {:else if entry.kind === 'unsupported'}
            <button class="badge" disabled title={entry.label ?? ''}>{entry.label}</button>
          {:else if entry.kind === 'teaser' && held}
            <button onclick={() => onopen(held)}>{t('Open')}</button>
          {:else if entry.kind === 'teaser'}
            <button disabled={progress !== undefined} onclick={() => resolve(entry.href)}>
              {progress ? t('Downloading…') : t('Download')}
            </button>
          {:else if held && offersUpdate(entry.version, held)}
            <button
              disabled={progress !== undefined}
              onclick={() => update(held, entry.href, entry.version)}
            >
              {progress ? t('Updating…') : t('Update available')}
            </button>
          {:else if held}
            <button onclick={() => onopen(held)}>{t('Open')}</button>
          {:else}
            <button
              disabled={progress !== undefined}
              onclick={() => download(entry.href, entry.version)}
            >
              {progress ? t('Downloading…') : t('Download')}
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .feed {
    inline-size: 100%;
    max-inline-size: 40rem;
    margin-inline: auto;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0;
    border-block-end: 1px solid color-mix(in srgb, CanvasText 10%, Canvas);
  }

  li button {
    font: inherit;
  }

  /* An unavailable acquisition: greyed, non-interactive, labelled with why. */
  .badge {
    color: color-mix(in srgb, CanvasText 55%, Canvas);
    border: 1px solid color-mix(in srgb, CanvasText 25%, Canvas);
    background: none;
  }

  .cover {
    inline-size: 3rem;
    block-size: 4.5rem;
    object-fit: contain;
    background: color-mix(in srgb, CanvasText 8%, Canvas);
    flex-shrink: 0;
  }

  span.cover {
    display: block;
  }

  .meta {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .author,
  .summary {
    font-size: 0.85rem;
    color: color-mix(in srgb, CanvasText 70%, Canvas);
  }

  /* A download's progress takes the summary's place, and the summary keeps
     its space, so the list does not move. */
  .detail {
    display: grid;
  }

  .detail > :global(*) {
    grid-area: 1 / 1;
    align-self: start;
  }

  .detail.busy .summary {
    visibility: hidden;
  }

  p[role='alert'] {
    margin: 0;
  }
</style>
