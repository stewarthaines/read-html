import { queryValue } from './util/query-value'

// Installed as a home-screen app the reader has no address bar, so the open
// book's `?book=` link (§3.7) is offered from the settings dialog instead.

// The reader's own address naming only the book: no reading place, no other
// query, no fragment, so it opens the book at its start.
export function shareUrl(bookUrl: string, base: string = location.href): string {
  const url = new URL(base)
  url.search = `?book=${queryValue(bookUrl)}`
  url.hash = ''
  return url.href
}

export type ShareResult = 'shared' | 'dismissed' | 'copied'

// The share sheet where the browser has one, else the clipboard. Must be
// called straight from the click: both need the user's gesture. Rejects when
// the link can be neither shared nor copied.
export async function shareBook(url: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ url })
      return 'shared'
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return 'dismissed'
      throw cause
    }
  }
  if (!navigator.clipboard) throw new Error('No share sheet or clipboard')
  await navigator.clipboard.writeText(url)
  return 'copied'
}
