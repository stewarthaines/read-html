// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { focusLinkTarget, linkFocusTarget } from '../src/lib/reader/link-focus'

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
