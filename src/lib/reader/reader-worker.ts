// The reader's own service worker (docs/PWA_MANIFEST.md). Where the host
// serves READ.sw.js beside the reader page, the page registers it scoped to
// its own address; the worker opens the reader offline and serves the open
// book under <scope>/__book/ (docs/SERVED_BOOK.md). Where the host serves
// none, the registration is rejected and the reader runs as it always has.

/** The worker script, relative to the reader page. */
const WORKER_SCRIPT = 'READ.sw.js'

// The reader page's path when it started: the worker's scope. The reader
// rewrites only its query string (setAddress in App.svelte), so this holds
// for the life of the page.
const START_SCOPE = typeof location === 'undefined' ? '/' : location.pathname

/** The worker's scope: the reader page's own path. */
export function readerScope(): string {
  return START_SCOPE
}

/**
 * The served-book route under a scope: `/READ.html` → `/READ.html/__book/`.
 * A scope ending in a slash (a reader served at a directory) gains no second
 * one, so `/` → `/__book/`.
 */
export function bookRouteBase(scope: string): string {
  return `${scope.replace(/\/$/, '')}/__book/`
}

/** Whether a worker's script is the READ.sw.js beside the page at `pageUrl`. */
export function isReaderWorkerScript(scriptURL: string, pageUrl: string): boolean {
  return new URL(WORKER_SCRIPT, pageUrl).href === scriptURL
}

/**
 * Register the host's worker for this page, over http(s) only. The explicit
 * scope matters: without it the scope would default to the script's folder,
 * which on a shared origin is the host's own root worker's, and the two
 * registrations would replace each other. A host with no READ.sw.js rejects
 * the registration (a 404, or a page served in its place); that is the
 * contract's "no worker", so the rejection is dropped.
 */
export function registerReaderWorker(): void {
  if (!location.protocol.startsWith('http') || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.register(WORKER_SCRIPT, { scope: START_SCOPE }).catch(() => {})
}
