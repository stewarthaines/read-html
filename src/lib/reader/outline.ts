/** One section of a chapter, listed beside the text (docs/SPEC.md, "A
 *  chapter's sections beside the text"). */
export interface OutlineEntry {
  id: string
  level: 2 | 3
  label: string
}

const EPUB_NS = 'http://www.idpf.org/2007/ops'

/**
 * The chapter's addressable h2 and h3 headings, in document order: those
 * with an id, and those that open a section with an id (djot's and pandoc's
 * section output), which take the section's. Left out: hidden headings, a
 * heading whose id an earlier one already has (the id reaches only the
 * first), and a heading with no label.
 */
export function chapterOutline(doc: Document): OutlineEntry[] {
  const entries: OutlineEntry[] = []
  const seen = new Set<string>()
  for (const heading of doc.querySelectorAll('h2, h3')) {
    const id = headingId(heading)
    if (!id || seen.has(id)) continue
    seen.add(id)
    if (isHidden(heading)) continue
    const label = headingLabel(heading)
    if (!label) continue
    entries.push({ id, level: heading.localName === 'h3' ? 3 : 2, label })
  }
  return entries
}

/** The heading's own id, or the id of the section it opens: the section's
 *  first element, so going to the section lands on the heading. */
function headingId(heading: Element): string {
  if (heading.id) return heading.id
  const parent = heading.parentElement
  if (parent?.localName === 'section' && parent.firstElementChild === heading) return parent.id
  return ''
}

// By markup, not layout: the chapter is collected as it loads, before
// foliate has laid it out, when every element would measure as unrendered.
function isHidden(heading: Element): boolean {
  return heading.closest('[hidden], [aria-hidden="true"]') !== null
}

/** The heading's text without its footnote reference marks, whitespace
 *  collapsed; its aria-label when it has no text. */
function headingLabel(heading: Element): string {
  const copy = heading.cloneNode(true) as Element
  for (const link of copy.querySelectorAll('a')) {
    if (isNoteref(link)) link.remove()
  }
  const text = collapse(copy.textContent ?? '')
  return text || collapse(heading.getAttribute('aria-label') ?? '')
}

function isNoteref(link: Element): boolean {
  if (link.getAttribute('role') === 'doc-noteref') return true
  const type = link.getAttributeNS(EPUB_NS, 'type') ?? link.getAttribute('epub:type') ?? ''
  return type.split(/\s+/).includes('noteref')
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}
