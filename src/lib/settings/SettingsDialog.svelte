<script lang="ts">
  import { REPO_URL, VERSION } from '../about'
  import type { FetchProgress } from '../catalog/fetch-progress'
  import { t } from '../i18n/index.svelte'
  import { listBooks, updateBook } from '../storage/metadata'
  import type { BookRecord } from '../storage/types'
  import { backdropClose } from '../ui/backdrop.svelte'
  import Progress from '../ui/Progress.svelte'
  import { editorUrl } from '../editor'
  import { shareBook, shareUrl } from '../share'
  import { FONT_SIZE_MAX, FONT_SIZE_MIN, FONT_SIZE_STEP, settings } from './index.svelte'

  interface Props {
    /** Reader context. Present only while a book is open: its own trust
     *  toggle stands in for the library's whole trusted-books list. */
    reading?: {
      /** Absent when the open book's consent is not editable — it has no
       *  scripts to trust, or it is an embedded copy trusted for the session. */
      trust?: { consent: boolean; ontoggle: (granted: boolean) => void }
      /** The URL this book was fetched from (`?book=`), if any. */
      sourceUrl?: string | null
      /** Saves the open book's bytes to disk. */
      ondownload: () => void
      /** Present when a catalog offers a newer version of the open book:
       *  replaces it and reopens the book. Rejects with a readable message. */
      onupdate?: () => Promise<void>
      /** How far a running update has got, whether pressed here or
       *  automatic; null when none is running. */
      updating?: FetchProgress | null
    }
  }
  let { reading }: Props = $props()

  // Columns apply only to pages; the paginator ignores the attribute while
  // scrolled, so the choice is disabled rather than hidden — it is kept, and
  // takes effect again on returning to pages.
  const columnsOff = $derived(settings.flow !== 'paginated')

  let dialog: HTMLDialogElement

  function stepFontSize(delta: number): void {
    settings.fontSize = Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, settings.fontSize + delta))
  }
  // §3.4 step 4: books with a recorded consent grant, revocable here.
  let trusted = $state<BookRecord[]>([])

  export function open(): void {
    shareStatus = ''
    dialog.showModal()
    if (!reading) void refreshTrusted()
  }

  export function isOpen(): boolean {
    return dialog?.open ?? false
  }

  async function refreshTrusted(): Promise<void> {
    trusted = (await listBooks()).filter((book) => book.scriptingConsent === true)
  }

  const updating = $derived(reading?.updating ?? null)
  let updateError = $state('')

  async function update(): Promise<void> {
    if (!reading?.onupdate) return
    updateError = ''
    try {
      await reading.onupdate()
    } catch (cause) {
      updateError = cause instanceof Error ? cause.message : String(cause)
    }
  }

  // Said after Share link: only a copy is reported, since the share sheet
  // speaks for itself and dismissing it is not an error.
  let shareStatus = $state('')

  async function share(sourceUrl: string): Promise<void> {
    shareStatus = ''
    try {
      const result = await shareBook(shareUrl(sourceUrl))
      if (result === 'copied') shareStatus = t('Link copied.')
    } catch {
      shareStatus = t('The link could not be copied.')
    }
  }

  async function revoke(book: BookRecord): Promise<void> {
    await updateBook(book.id, { scriptingConsent: false })
    trusted = trusted.filter((entry) => entry.id !== book.id)
  }
</script>

<dialog bind:this={dialog} aria-label={t('Settings')} use:backdropClose>
  <form method="dialog">
    {#if reading?.onupdate}
      <section class="update" class:running={updating !== null} aria-label={t('Update available')}>
        <p>{t('A newer version of this book is available.')}</p>
        <button type="button" class="action" disabled={updating !== null} onclick={update}
          >{updating ? t('Updating…') : t('Update')}</button
        >
        <!-- The reader's own status line is behind this modal dialog. -->
        <span role="status" class="visually-hidden">{updating ? t('Updating the book…') : ''}</span>
        {#if updating}
          <div class="update-progress"><Progress progress={updating} /></div>
        {/if}
        {#if updateError}
          <p role="alert">{updateError}</p>
        {/if}
      </section>
    {/if}
    <!-- A radiogroup rather than fieldset/legend: a legend is laid out by the
         UA outside the box's flow, so it cannot sit in the row beside its
         controls the way every other setting's label does. -->
    <div class="row" role="radiogroup" aria-labelledby="flow-label">
      <span id="flow-label">{t('Reading mode')}</span>
      <span class="choices">
        <label
          ><input type="radio" bind:group={settings.flow} value="paginated" /> {t('Pages')}</label
        >
        <label
          ><input type="radio" bind:group={settings.flow} value="scrolled" /> {t('Scroll')}</label
        >
      </span>
    </div>
    <!-- Without a fieldset to cascade it, each input carries its own disabled. -->
    <div class="row" class:off={columnsOff} role="radiogroup" aria-labelledby="columns-label">
      <span id="columns-label">{t('Columns')}</span>
      <span class="choices">
        <label
          ><input type="radio" bind:group={settings.spread} value="auto" disabled={columnsOff} />
          {t('Auto')}</label
        >
        <label
          ><input type="radio" bind:group={settings.spread} value="single" disabled={columnsOff} />
          {t('Single')}</label
        >
      </span>
    </div>
    <!-- Buttons beside the slider step it exactly, which a thumb on a touch
         screen does not. type="button": the form's method="dialog" would
         otherwise close the dialog on every step. -->
    <div class="row" role="group" aria-labelledby="font-size-label">
      <span id="font-size-label">{t('Font size')}</span>
      <span class="choices stepper">
        <button
          type="button"
          onclick={() => stepFontSize(-FONT_SIZE_STEP)}
          disabled={settings.fontSize <= FONT_SIZE_MIN}
          aria-label={t('Smaller text')}
          title={t('Smaller text')}>−</button
        >
        <input
          type="range"
          min={FONT_SIZE_MIN}
          max={FONT_SIZE_MAX}
          step={FONT_SIZE_STEP}
          aria-labelledby="font-size-label"
          bind:value={settings.fontSize}
        />
        <button
          type="button"
          onclick={() => stepFontSize(FONT_SIZE_STEP)}
          disabled={settings.fontSize >= FONT_SIZE_MAX}
          aria-label={t('Larger text')}
          title={t('Larger text')}>+</button
        >
        <span class="value">{settings.fontSize}%</span>
      </span>
    </div>
    <label>
      {t('Theme')}
      <select bind:value={settings.theme}>
        <option value="auto">{t('Auto')}</option>
        <option value="light">{t('Light')}</option>
        <option value="dark">{t('Dark')}</option>
      </select>
    </label>
    {#if reading?.trust}
      <label>
        {t('Trust this book')}
        <input
          type="checkbox"
          checked={reading.trust.consent}
          onchange={(event) => reading?.trust?.ontoggle(event.currentTarget.checked)}
        />
      </label>
    {/if}
    {#if !reading && trusted.length > 0}
      <section aria-label={t('Trusted books')}>
        <h2>{t('Trusted books')}</h2>
        <p>{t('These books may run their interactive features.')}</p>
        <ul>
          {#each trusted as book (book.id)}
            <li>
              <span>{book.title}</span>
              <button type="button" onclick={() => revoke(book)}>{t('Revoke')}</button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    <!-- Book actions, paired above Close. The editor entry stays an anchor —
         it is a navigation to another app, so it keeps its href, middle-click
         and open-in-new-tab; only its appearance is a button. -->
    {#if reading}
      <div class="actions">
        <!-- Kept rendered, empty, so the announcement is heard when it fills. -->
        <span class="share-status" role="status">{shareStatus}</span>
        {#if reading.sourceUrl}
          <a class="action" href={editorUrl(reading.sourceUrl)} target="_blank" rel="noopener"
            >{t('Edit in SEED.html')}</a
          >
        {/if}
        {#if reading.sourceUrl}
          {@const sourceUrl = reading.sourceUrl}
          <button type="button" class="action" onclick={() => share(sourceUrl)}
            >{t('Share link')}</button
          >
        {/if}
        <button type="button" class="action" onclick={reading.ondownload}>{t('Download')}</button>
      </div>
    {/if}
    <button>{t('Close')}</button>
    <!-- §3.8 about panel: the name and version, one plain sentence, the
         license, the source link. Nothing else. -->
    <footer class="about">
      <p>READ.html {VERSION} — {t('A reader for EPUB books that works in your browser.')}</p>
      <p><a href={REPO_URL}>{t('Source code')}</a> · {t('MIT license')}</p>
    </footer>
  </form>
</dialog>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-inline-size: 14rem;
  }

  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  /* Same shape as a label row: name at the start, controls at the end. */
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .choices {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  /* Overrides the space-between label row: a radio belongs beside its text. */
  .choices label {
    justify-content: start;
    gap: 0.25rem;
  }

  .stepper {
    gap: 0.375rem;
  }

  .stepper button {
    align-self: auto;
    min-inline-size: 2rem;
  }

  /* Wide enough for "100%" with equal-width digits, so the slider and
     buttons stay put as the value changes. */
  .stepper .value {
    inline-size: 4.5ch;
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  .row.off {
    opacity: 0.55;
  }

  button {
    align-self: end;
    font: inherit;
  }

  section h2 {
    margin: 0.5rem 0 0;
    font-size: 1rem;
    font-weight: normal;
  }

  section p {
    margin: 0.25rem 0;
    font-size: 0.85rem;
    color: color-mix(in srgb, CanvasText 70%, Canvas);
  }

  section ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  section li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-block: 0.25rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: end;
    gap: 0.5rem;
  }

  /* The anchor is styled to match its sibling button, not turned into one. */
  a.action {
    display: inline-block;
    border: 1px solid color-mix(in srgb, CanvasText 35%, Canvas);
    padding: 0.15rem 0.6rem;
    color: inherit;
    text-decoration: none;
  }

  button.action {
    font: inherit;
    align-self: auto;
  }

  .share-status {
    align-self: center;
  }

  /* The update offer leads the dialog, set apart like the badge that led here. */
  .update {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.75rem;
    padding: 0.625rem 0.75rem;
    border-radius: 0.375rem;
    border: 1px solid var(--app-notice);
    background: var(--app-notice);
    color: var(--app-notice-fg);
  }

  /* The notice colour says an update is waiting; one that is running is not. */
  .update.running {
    border-color: color-mix(in srgb, CanvasText 20%, Canvas);
    background: Canvas;
    color: CanvasText;
  }

  .update-progress {
    flex-basis: 100%;
    --progress-size: 100%;
  }

  .visually-hidden {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .update p {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: inherit;
  }

  .update button {
    font-weight: 600;
    color: var(--app-notice);
    background: var(--app-notice-fg);
    border: none;
    border-radius: 0.25rem;
    padding: 0.25rem 0.75rem;
  }

  .update button:disabled {
    color: GrayText;
    background: color-mix(in srgb, CanvasText 8%, Canvas);
  }

  .update p[role='alert'] {
    flex-basis: 100%;
    font-size: 0.85rem;
  }

  .about {
    border-block-start: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
    padding-block-start: 0.5rem;
    font-size: 0.85rem;
    color: color-mix(in srgb, CanvasText 70%, Canvas);
  }

  .about p {
    margin: 0.25rem 0;
  }
</style>
