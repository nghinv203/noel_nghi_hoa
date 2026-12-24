import { describe, expect, it } from 'vitest'
import { countWords, storyConfig } from '../src/config/story.config'

describe('story config', () => {
  it('main letter is 200–300 words', () => {
    const { greeting, paragraphs, closing, signature } = storyConfig.letter
    const words = countWords([greeting, ...paragraphs, closing, signature].join(' '))
    expect(words).toBeGreaterThanOrEqual(200)
    expect(words).toBeLessThanOrEqual(300)
  })

  it('mentions the first confession and uses anh – em', () => {
    const text = storyConfig.letter.paragraphs.join(' ')
    expect(text).toContain('ngày đầu tiên anh lấy hết can đảm')
    expect(text).toMatch(/\bem\b/)
  })

  it('keeps the exact required lines from the brief', () => {
    expect(storyConfig.gift.title).toBe('Anh có một món quà nhỏ dành cho em...')
    expect(storyConfig.gift.action).toBe('Mở món quà của anh')
    expect(storyConfig.finale.title).toBe('Merry Christmas, Hoa ❤️')
    expect(storyConfig.secret.paragraphs.at(-1)).toBe('Cảm ơn em vì đã đến bên anh, Hoa.')
    expect(storyConfig.letter.action).toBe('Anh còn một món quà nữa...')
  })

  it('has no empty strings anywhere', () => {
    const walk = (v: unknown): void => {
      if (typeof v === 'string') expect(v.trim().length).toBeGreaterThan(0)
      else if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object') Object.values(v).forEach(walk)
    }
    walk(storyConfig)
  })
})

describe('recipient', () => {
  it('is fixed to Hoa on the opening page (no name entry)', () => {
    expect(storyConfig.recipient).toBe('Hoa')
    expect(storyConfig.gift.address).toBe('Hoa,')
    expect(storyConfig.gift).not.toHaveProperty('nameLabel')
  })
})
