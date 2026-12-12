import { afterEach, describe, expect, it, vi } from 'vitest'
import { shareBook, shareUrl } from '../src/lib/share'

describe('shareUrl', () => {
  it("is the reader's own address with only the book's ?book=", () => {
    expect(
      shareUrl(
        'https://example.com/a.epub',
        'https://readitinabook.com/read/READ.html?book=https://old.example/b.epub#epubcfi(/6/4)',
      ),
    ).toBe('https://readitinabook.com/read/READ.html?book=https://example.com/a.epub')
  })

  it('escapes the book URL as the address bar does, and reads back whole', () => {
    const url = new URL(shareUrl('https://example.com/get?id=7&sig=a+b#x', 'https://read.example/'))
    expect(url.searchParams.get('book')).toBe('https://example.com/get?id=7&sig=a+b#x')
    expect(url.hash).toBe('')
  })
})

describe('shareBook', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens the share sheet where there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })
    await expect(shareBook('https://r.example/?book=x')).resolves.toBe('shared')
    expect(share).toHaveBeenCalledWith({ url: 'https://r.example/?book=x' })
  })

  it('treats a dismissed share sheet as nothing to report', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError'))
    vi.stubGlobal('navigator', { share })
    await expect(shareBook('https://r.example/?book=x')).resolves.toBe('dismissed')
  })

  it('copies the link where there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await expect(shareBook('https://r.example/?book=x')).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledWith('https://r.example/?book=x')
  })

  it('fails loudly when the link can be neither shared nor copied', async () => {
    vi.stubGlobal('navigator', {})
    await expect(shareBook('https://r.example/?book=x')).rejects.toThrow()
  })
})
