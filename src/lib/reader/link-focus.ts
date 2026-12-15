// Where focus goes after a link inside the book is followed (docs/SPEC.md,
// "Following a link moves focus"). A browser moves the focus start point to
// a fragment's target; inside the reader the section is laid out in a frame
// that the link's own document may no longer occupy, so the reader does it.

/** What foliate's resolver gives for an href: a function finding the target
 *  in the section's document, which returns an element for a fragment and a
 *  non-element (0) for a whole section. */
export type LinkAnchor = ((doc: Document) => unknown) | null | undefined

/** The element to focus in `doc` for a followed link: the fragment's target,
 *  or the section's body when the link names the whole section; null when
 *  the fragment names nothing in the document. */
export function linkFocusTarget(doc: Document, anchor: LinkAnchor): HTMLElement | null {
  const found = anchor ? anchor(doc) : null
  if (found === null || found === undefined) return anchor ? null : doc.body
  // An element from the section's own realm, so not instanceof this one's.
  if (typeof found === 'object' && (found as Node).nodeType === 1) {
    return found as HTMLElement
  }
  return doc.body
}

/** Focus `element` without scrolling: the paginator has already shown it,
 *  and aligns the page to whatever takes focus. An element that cannot take
 *  focus is made programmatically focusable (tabindex -1), as browsers treat
 *  a fragment target. */
export function focusLinkTarget(element: HTMLElement): void {
  if (element.tabIndex < 0 && !element.hasAttribute('tabindex')) {
    element.setAttribute('tabindex', '-1')
  }
  element.focus({ preventScroll: true })
}

/** The link at a position restored from a CFI: the range's start lies in or
 *  at the link (docs/SPEC.md, "Back to where you were"). */
export function linkAtRange(range: Range): HTMLElement | null {
  const { startContainer, startOffset } = range
  const start =
    startContainer.nodeType === 1
      ? (startContainer.childNodes[startOffset] ?? startContainer)
      : startContainer
  const element = start.nodeType === 1 ? (start as Element) : start.parentElement
  return (element?.closest('a[href]') ??
    element?.querySelector('a[href]') ??
    null) as HTMLElement | null
}

/** Foliate's view history, as far as the reader drives it. */
export interface TrackableHistory extends EventTarget {
  readonly canGoBack: boolean
  readonly canGoForward: boolean
  pushState(state: unknown): void
  back(): void
  forward(): void
  clear(): void
}

/** Remembers, for each step of the view's history, the link that step was
 *  followed from (as a CFI), so Back can return focus to that link. Foliate's
 *  history holds only positions, and replaces them as the reader pages, so
 *  the record is kept beside it, step for step. Wraps the instance's methods;
 *  call before the view's first navigation. */
export function trackLinkReturns(
  history: TrackableHistory,
  onReturn: (linkCfi: string) => void,
): { followingLink(linkCfi: string): void } {
  let from: (string | null)[] = []
  let index = -1
  let pending: string | null = null
  let changed = false
  history.addEventListener('index-change', () => {
    changed = true
  })
  const push = history.pushState.bind(history)
  const back = history.back.bind(history)
  const forward = history.forward.bind(history)
  const clear = history.clear.bind(history)
  history.pushState = (state) => {
    changed = false
    push(state)
    // An unchanged position adds no step (foliate skips it).
    if (changed) {
      index += 1
      from.length = index
      from[index] = pending
    }
    pending = null
  }
  history.back = () => {
    if (!history.canGoBack) return
    const link = from[index]
    index -= 1
    back()
    if (link) onReturn(link)
  }
  history.forward = () => {
    if (!history.canGoForward) return
    index += 1
    forward()
  }
  history.clear = () => {
    from = []
    index = -1
    clear()
  }
  return {
    followingLink(linkCfi) {
      pending = linkCfi
    },
  }
}
