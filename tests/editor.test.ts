import { describe, expect, it } from 'vitest'
import { editorUrl } from '../src/lib/editor'

describe('editorUrl', () => {
  it('hands the book URL to the editor as its own ?book= deep link', () => {
    expect(editorUrl('https://example.com/a.epub')).toBe(
      'https://readitinabook.com/SEED.html?book=https://example.com/a.epub',
    )
  })

  it('escapes what would otherwise break the deep link, and reads back whole', () => {
    const url = new URL(editorUrl('https://example.com/spaces in name.epub?v=2&w=a+b#frag'))
    expect(url.searchParams.get('book')).toBe(
      'https://example.com/spaces in name.epub?v=2&w=a+b#frag',
    )
  })
})
