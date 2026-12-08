// WebKit (iOS Safari, home-screen apps) can leave the screen blank after the
// reader's book frames are removed: the library is mounted and laid out but
// not painted until the next touch or scroll. A one-frame opacity change on
// the root makes WebKit recomposite the page. Invisible elsewhere.
export function nudgeRepaint(
  root: HTMLElement = document.documentElement,
  frame: (callback: () => void) => unknown = requestAnimationFrame,
): void {
  frame(() => {
    root.style.opacity = '0.999'
    frame(() => {
      root.style.removeProperty('opacity')
    })
  })
}
