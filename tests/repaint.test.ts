// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { nudgeRepaint } from '../src/lib/ui/repaint'

test('changes the root opacity for one frame, then removes it', () => {
  const queue: Array<() => void> = []
  const root = document.createElement('div')
  nudgeRepaint(root, (callback) => queue.push(callback))
  expect(root.style.opacity).toBe('')
  queue.shift()?.()
  expect(root.style.opacity).toBe('0.999')
  queue.shift()?.()
  expect(root.style.opacity).toBe('')
  expect(root.getAttribute('style') ?? '').toBe('')
})
