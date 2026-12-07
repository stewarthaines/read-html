import { describe, expect, it } from 'vitest'
import { queryValue } from '../src/lib/util/query-value'

const readBack = (value: string) => new URLSearchParams(`?book=${queryValue(value)}`).get('book')

describe('queryValue', () => {
  it('leaves a plain book URL readable', () => {
    expect(queryValue('https://sample.example.com/a-book-2026.epub')).toBe(
      'https://sample.example.com/a-book-2026.epub',
    )
  })

  it('keeps a query of its own readable but escapes the & that would end the value', () => {
    expect(queryValue('https://example.com/get?id=7&sig=a+b')).toBe(
      'https://example.com/get?id=7%26sig=a%2Bb',
    )
  })

  it('escapes a fragment, a percent sign and spaces', () => {
    expect(queryValue('https://example.com/a b%20c.epub#x')).toBe(
      'https://example.com/a%20b%2520c.epub%23x',
    )
  })

  it.each([
    'https://example.com/a.epub',
    'https://example.com/get?id=7&sig=a+b==',
    'https://example.com/spaces in name.epub?v=2#frag',
    'https://example.com/ქართული/κείμενο.epub',
    'https://user@example.com:8443/a;b,c$d.epub',
    'blob:https://readitinabook.com/0b6c3c6e-2f0e-4b0e-9c1d-4c3e8f0a1b2c',
  ])('reads back unchanged: %s', (value) => {
    expect(readBack(value)).toBe(value)
  })
})
