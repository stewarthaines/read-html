import { expect, test } from 'vitest'
import { bookRouteBase, isReaderWorkerScript } from '../src/lib/reader/reader-worker'

test('the book route sits under the reader page’s own address', () => {
  expect(bookRouteBase('/READ.html')).toBe('/READ.html/__book/')
  expect(bookRouteBase('/shelf/My%20Book.html')).toBe('/shelf/My%20Book.html/__book/')
})

test('a reader served at a directory gains no doubled slash', () => {
  expect(bookRouteBase('/')).toBe('/__book/')
  expect(bookRouteBase('/reader/')).toBe('/reader/__book/')
})

test('only the READ.sw.js beside the page counts as the reader’s worker', () => {
  const page = 'https://example.org/READ.html?book=https%3A%2F%2Fx%2Fb.epub'
  expect(isReaderWorkerScript('https://example.org/READ.sw.js', page)).toBe(true)
  // The host's own root worker (SEED.html's at readitinabook.com).
  expect(isReaderWorkerScript('https://example.org/sw.js', page)).toBe(false)
  // A READ.sw.js elsewhere on the origin is not this page's.
  expect(isReaderWorkerScript('https://example.org/other/READ.sw.js', page)).toBe(false)
  expect(
    isReaderWorkerScript(
      'https://example.org/shelf/READ.sw.js',
      'https://example.org/shelf/a.html',
    ),
  ).toBe(true)
})
