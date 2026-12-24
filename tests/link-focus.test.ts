// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  focusLinkTarget,
  linkAtRange,
  linkFocusTarget,
  trackLinkReturns,
  type TrackableHistory,
} from '../src/lib/reader/link-focus'

function section(html: string): Document {
  const doc = document.implementation.createHTMLDocument('section')
  doc.body.innerHTML = html
  return doc
}

describe('linkFocusTarget', () => {
  it('is the fragment target for a link to a fragment', () => {
    const doc = section('<p id="n2">note</p>')
    expect(linkFocusTarget(doc, (d) => d.getElementById('n2'))?.id).toBe('n2')
  })

  it('is the body for a link to a whole section', () => {
    const doc = section('<p>text</p>')
    expect(linkFocusTarget(doc, () => 0)).toBe(doc.body)
    expect(linkFocusTarget(doc, null)).toBe(doc.body)
  })

  it('is nothing when the fragment names nothing', () => {
    expect(linkFocusTarget(section('<p>text</p>'), (d) => d.getElementById('gone'))).toBeNull()
  })
})

describe('focusLinkTarget', () => {
  it('makes a paragraph programmatically focusable and focuses it', () => {
    document.body.innerHTML = '<p id="n2">note</p>'
    const p = document.getElementById('n2') as HTMLElement
    focusLinkTarget(p)
    expect(p.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(p)
  })

  it('leaves a focusable target in the tab order', () => {
    document.body.innerHTML = '<a id="back" href="#x">back</a>'
    const a = document.getElementById('back') as HTMLElement
    focusLinkTarget(a)
    expect(a.hasAttribute('tabindex')).toBe(false)
    expect(document.activeElement).toBe(a)
  })
})

describe('linkAtRange', () => {
  it('finds the link a range starts in', () => {
    const doc = section('<p>See <a href="#n1" id="ref">1</a>.</p>')
    const range = doc.createRange()
    range.selectNodeContents(doc.getElementById('ref') as HTMLElement)
    expect(linkAtRange(range)?.id).toBe('ref')
  })

  it('is nothing when no link is there', () => {
    const doc = section('<p>plain</p>')
    const range = doc.createRange()
    range.selectNodeContents(doc.querySelector('p') as HTMLElement)
    expect(linkAtRange(range)).toBeNull()
  })
})

// A stand-in with foliate's History behaviour: a list and an index, a push
// that skips the current position, and index-change on every move.
class FakeHistory extends EventTarget implements TrackableHistory {
  states: unknown[] = []
  index = -1
  get canGoBack() {
    return this.index > 0
  }
  get canGoForward() {
    return this.index < this.states.length - 1
  }
  pushState(state: unknown) {
    if (this.states[this.index] === state) return
    this.states[++this.index] = state
    this.states.length = this.index + 1
    this.dispatchEvent(new Event('index-change'))
  }
  back() {
    if (!this.canGoBack) return
    this.index--
    this.dispatchEvent(new Event('index-change'))
  }
  forward() {
    if (!this.canGoForward) return
    this.index++
    this.dispatchEvent(new Event('index-change'))
  }
  clear() {
    this.states = []
    this.index = -1
  }
}

describe('trackLinkReturns', () => {
  function setUp() {
    const history = new FakeHistory()
    const returns: string[] = []
    const tracker = trackLinkReturns(history, (cfi) => returns.push(cfi))
    history.pushState('start')
    return { history, returns, tracker }
  }

  it('reports the link a step was followed from when Back undoes it', () => {
    const { history, returns, tracker } = setUp()
    tracker.followingLink('link-cfi')
    history.pushState('note')
    history.back()
    expect(returns).toEqual(['link-cfi'])
  })

  it('reports nothing for Back over a step that was not a link', () => {
    const { history, returns } = setUp()
    history.pushState('chapter-3')
    history.back()
    expect(returns).toEqual([])
  })

  it('keeps step for step through Back and a new move', () => {
    const { history, returns, tracker } = setUp()
    tracker.followingLink('first-link')
    history.pushState('note-1')
    history.pushState('chapter-3')
    history.back()
    expect(returns).toEqual([])
    history.back()
    expect(returns).toEqual(['first-link'])
    // A new move from here replaces the steps ahead.
    history.pushState('chapter-2')
    history.back()
    expect(returns).toEqual(['first-link'])
  })

  it('does not attach a pending link to a push that adds no step', () => {
    const { history, returns, tracker } = setUp()
    tracker.followingLink('stale')
    history.pushState('start')
    history.pushState('chapter-2')
    history.back()
    expect(returns).toEqual([])
  })
})
