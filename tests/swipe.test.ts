// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { swipeOf, claimedAtStart, type Stroke } from '../src/lib/reader/swipe'

function stroke(dx: number, dy: number, duration = 200, multiTouch = false): Stroke {
  return {
    start: { x: 200, y: 300, time: 1000 },
    end: { x: 200 + dx, y: 300 + dy, time: 1000 + duration },
    multiTouch,
  }
}

describe('swipeOf', () => {
  it('names the direction the finger moved', () => {
    expect(swipeOf(stroke(-120, 10), 1)).toBe('left')
    expect(swipeOf(stroke(120, -10), 1)).toBe('right')
  })

  it('ignores a short, a mostly vertical, a slow or a two-finger stroke', () => {
    expect(swipeOf(stroke(-30, 0), 1)).toBeNull()
    expect(swipeOf(stroke(-120, 80), 1)).toBeNull()
    expect(swipeOf(stroke(-120, 0, 2000), 1)).toBeNull()
    expect(swipeOf(stroke(-120, 0, 200, true), 1)).toBeNull()
  })

  it('measures distance on screen, after the page is scaled to fit', () => {
    expect(swipeOf(stroke(-30, 0), 2)).toBe('left')
    expect(swipeOf(stroke(-60, 0), 0.5)).toBeNull()
  })
})

describe('claimedAtStart', () => {
  function target(html: string): Element {
    document.body.innerHTML = html
    const found = document.body.querySelector('[data-target]')
    if (!found) throw new Error('fixture has no [data-target]')
    return found
  }

  it('is false for touch-action, however restrictive', () => {
    expect(claimedAtStart(target('<div data-target>text</div>'))).toBe(false)
    expect(claimedAtStart(target('<div style="touch-action: none" data-target></div>'))).toBe(false)
    expect(
      claimedAtStart(target('<div style="touch-action: pan-y"><span data-target></span></div>')),
    ).toBe(false)
  })

  it('is true on a native control the browser drags itself', () => {
    expect(claimedAtStart(target('<input type="range" data-target />'))).toBe(true)
    expect(claimedAtStart(target('<label><textarea data-target></textarea></label>'))).toBe(true)
    expect(claimedAtStart(target('<div contenteditable="true"><b data-target>x</b></div>'))).toBe(
      true,
    )
    expect(claimedAtStart(target('<div contenteditable="false"><b data-target>x</b></div>'))).toBe(
      false,
    )
    expect(claimedAtStart(target('<audio controls data-target></audio>'))).toBe(true)
    expect(claimedAtStart(target('<audio data-target></audio>'))).toBe(false)
  })

  it('is false for a target that is not an element', () => {
    expect(claimedAtStart(null)).toBe(false)
  })
})
