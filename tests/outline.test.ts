// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { chapterOutline } from '../src/lib/reader/outline'

function xhtml(body: string): Document {
  return new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>${body}</body></html>`,
    'application/xhtml+xml',
  )
}

describe('chapterOutline', () => {
  it('lists h2 and h3 headings with ids in document order, leaving out h1 and headings without ids', () => {
    const doc = xhtml(`
      <h1 id="top">Chapter</h1>
      <h2 id="a">First</h2>
      <h3 id="a1">First, part</h3>
      <h2>No id</h2>
      <h4 id="deep">Too deep</h4>
      <h2 id="b">Second</h2>`)
    expect(chapterOutline(doc)).toEqual([
      { id: 'a', level: 2, label: 'First' },
      { id: 'a1', level: 3, label: 'First, part' },
      { id: 'b', level: 2, label: 'Second' },
    ])
  })

  it('collapses whitespace and drops footnote reference marks from labels', () => {
    const doc = xhtml(`
      <h2 id="a">The   house
        at <em>Portsea</em><sup><a epub:type="noteref" href="#n1">1</a></sup></h2>
      <h2 id="b">Letters<a role="doc-noteref" href="#n2">2</a></h2>
      <h2 id="c">Kept <a href="#elsewhere">link</a></h2>`)
    expect(chapterOutline(doc).map((entry) => entry.label)).toEqual([
      'The house at Portsea',
      'Letters',
      'Kept link',
    ])
  })

  it('uses the aria-label of a heading with no text, and leaves out one with neither', () => {
    const doc = xhtml(`
      <h2 id="a" aria-label="Map of the run"><img src="map.png" alt=""/></h2>
      <h2 id="b"><img src="rule.png" alt=""/></h2>`)
    expect(chapterOutline(doc)).toEqual([{ id: 'a', level: 2, label: 'Map of the run' }])
  })

  it('leaves out hidden headings', () => {
    const doc = xhtml(`
      <h2 id="a" hidden="hidden">Hidden</h2>
      <div aria-hidden="true"><h2 id="b">Inside hidden</h2></div>
      <h2 id="c">Shown</h2>`)
    expect(chapterOutline(doc).map((entry) => entry.id)).toEqual(['c'])
  })

  it('gives a heading that opens a section with an id the section’s id', () => {
    const doc = xhtml(`
      <section id="Title">
        <h1>Title</h1>
        <section id="The-house">
          <h2>The house</h2>
          <p>Text.</p>
          <section id="The-garden"><h3>The garden</h3></section>
        </section>
        <section id="Own"><h2 id="own-id">Own id wins</h2></section>
        <section id="Late"><p>First.</p><h2>Not the section’s opening heading</h2></section>
        <section><h2>Section without an id</h2></section>
      </section>`)
    expect(chapterOutline(doc)).toEqual([
      { id: 'The-house', level: 2, label: 'The house' },
      { id: 'The-garden', level: 3, label: 'The garden' },
      { id: 'own-id', level: 2, label: 'Own id wins' },
    ])
  })

  it('lists only the first of two headings sharing an id', () => {
    const doc = xhtml(`
      <h2 id="a">First</h2>
      <h2 id="a">Second with the same id</h2>`)
    expect(chapterOutline(doc)).toEqual([{ id: 'a', level: 2, label: 'First' }])
  })
})
