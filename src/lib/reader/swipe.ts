// Swiping a fixed-layout page (docs/SPEC.md, "Swiping fixed-layout pages").
// Foliate's paginator swipes reflowable sections itself; its fixed-layout
// renderer has no touch handling, and each page is an iframe that keeps its
// touches. So a detector is attached to each page's window as it loads. The
// turn waits until the finger lifts and every event of the gesture has
// finished dispatching, so a claim the book makes through any listener,
// however late its script began listening, is seen.

/** Physical direction the finger moved. */
export type SwipeDirection = 'left' | 'right'

// In screen pixels, so a page scaled to fit asks the same of the finger.
const MIN_DISTANCE = 48
// Mostly horizontal: the sideways travel at least twice the vertical.
const MIN_RATIO = 2
const MAX_DURATION = 800

export interface Stroke {
  start: { x: number; y: number; time: number }
  end: { x: number; y: number; time: number }
  /** A second finger touched at some point. */
  multiTouch: boolean
}

/**
 * The swipe a finished, unclaimed stroke made, or null: one finger
 * throughout, mostly horizontal, far enough (in screen pixels, `scale` being
 * the page's on-screen scale) and quick enough.
 */
export function swipeOf(stroke: Stroke, scale: number): SwipeDirection | null {
  const { start, end } = stroke
  if (stroke.multiTouch || end.time - start.time > MAX_DURATION) return null
  const dx = (end.x - start.x) * scale
  const dy = (end.y - start.y) * scale
  if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < MIN_RATIO * Math.abs(dy)) return null
  return dx < 0 ? 'left' : 'right'
}

// Native controls the browser drags itself: a slider or a media scrubber,
// the caret in a text field.
const NATIVE_CONTROLS =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), audio[controls], video[controls]'

/**
 * True when a gesture starting on `target` is the page's before the reader
 * sees any event cancelled: it starts on a native control the browser drags
 * itself, or inside something that scrolls sideways. A restrictive
 * `touch-action` does not count: a page sets it to stop zoom and scrolling
 * inside itself, and reading systems still turn such a page on a swipe.
 */
export function claimedAtStart(target: EventTarget | null): boolean {
  // Duck-typed: the page's elements belong to the iframe's realm.
  let element =
    target && 'closest' in target && typeof target.closest === 'function'
      ? (target as Element)
      : null
  const view = element?.ownerDocument.defaultView
  if (!element || !view) return false
  if (element.closest(NATIVE_CONTROLS)) return true
  const { documentElement, body } = element.ownerDocument
  while (element && element !== body && element !== documentElement) {
    if (scrollsSideways(element, view.getComputedStyle(element))) return true
    element = element.parentElement
  }
  return false
}

function scrollsSideways(element: Element, style: CSSStyleDeclaration): boolean {
  return (
    (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
    element.scrollWidth > element.clientWidth + 1
  )
}

/**
 * Watches a fixed-layout page's window for swipes and reports each one.
 * `isZoomed` says whether the browser is zoomed in on the reader, when a
 * swipe moves the zoomed view instead.
 */
export function attachSwipe(
  doc: Document,
  onSwipe: (direction: SwipeDirection) => void,
  isZoomed: () => boolean,
): void {
  const win = doc.defaultView
  if (!win) return
  const passive = { passive: true }

  // The gesture's touchstart and touchmove events: cancelling one of those
  // is what takes a gesture from the browser, so it is what claims it from
  // the reader. Cancelling a pointer event or a touchend never stops a
  // browser panning, and a drawing library cancels every pointerup on the
  // document as a matter of course. Read once they have all finished
  // dispatching.
  let events: Event[] = []
  let stroke: (Stroke & { native: boolean }) | null = null

  const reset = (): void => {
    events = []
    stroke = null
  }

  win.addEventListener(
    'touchstart',
    (event) => {
      // A second finger joins the gesture. One finger alone always starts a
      // fresh one, so a touchend that never reached us cannot leave a stale
      // gesture swallowing the next swipe.
      if (event.touches.length > 1) {
        events.push(event)
        if (stroke) stroke.multiTouch = true
        return
      }
      const touch = event.touches[0]
      if (!touch) return
      events = [event]
      const point = { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
      stroke = {
        start: point,
        end: point,
        multiTouch: false,
        native: claimedAtStart(event.target),
      }
    },
    passive,
  )

  win.addEventListener(
    'touchmove',
    (event) => {
      if (!stroke) return
      events.push(event)
      if (event.touches.length > 1) stroke.multiTouch = true
      const touch = event.touches[0]
      if (touch) stroke.end = { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
    },
    passive,
  )

  win.addEventListener(
    'touchend',
    (event) => {
      // Another finger is still down: the gesture is not over.
      if (event.touches.length > 0) return
      const finished = stroke
      const gestureEvents = events
      reset()
      if (!finished) return
      const touch = event.changedTouches[0]
      if (touch) finished.end = { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
      // After this event has reached every listener, so any touchmove
      // listener the book added after ours has had its say.
      win.setTimeout(() => {
        if (finished.native || gestureEvents.some((e) => e.defaultPrevented)) return
        if (isZoomed()) return
        const direction = swipeOf(finished, pageScale(win))
        if (direction) onSwipe(direction)
      })
    },
    passive,
  )

  win.addEventListener('touchcancel', reset, passive)
}

/** The page's on-screen scale: foliate fits it with a CSS transform. */
function pageScale(win: Window): number {
  const frame = win.frameElement
  if (!frame || !win.innerWidth) return 1
  return frame.getBoundingClientRect().width / win.innerWidth || 1
}
