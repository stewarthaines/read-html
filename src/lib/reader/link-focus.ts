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
