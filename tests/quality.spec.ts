import { describe, expect, it } from 'vitest'
import { createFrameMonitor, detectTier, parseTier, settingsFor } from '../src/engine/quality'

const desktop = { width: 1920, height: 1080, touch: false }
const phone = { width: 390, height: 844, touch: true }

describe('quality tiers', () => {
  it('software renderers are always low', () => {
    expect(detectTier({ ...desktop, gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', cores: 16, memory: 8 })).toBe('low')
  })
  it('integrated laptop GPUs are medium', () => {
    expect(detectTier({ ...desktop, gpu: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', cores: 8, memory: 16 })).toBe('medium')
  })
  it('capable desktop is high', () => {
    expect(detectTier({ ...desktop, gpu: 'NVIDIA GeForce RTX 3060', cores: 12, memory: 8 })).toBe('high')
  })
  it('modern phone is medium, weak phone is low', () => {
    expect(detectTier({ ...phone, gpu: 'Apple GPU', cores: 6 })).toBe('medium')
    expect(detectTier({ ...phone, gpu: 'Adreno (TM) 506', cores: 8, memory: 3 })).toBe('low')
    expect(detectTier({ ...phone, cores: 4 })).toBe('low')
  })
  it('budget particle counts shrink with tier', () => {
    expect(settingsFor('high').snow).toBeGreaterThan(settingsFor('medium').snow)
    expect(settingsFor('medium').snow).toBeGreaterThan(settingsFor('low').snow)
    expect(settingsFor('low').bloom).toBe(false)
  })
  it('parses the ?tier override', () => {
    expect(parseTier('medium')).toBe('medium')
    expect(parseTier('ultra')).toBeNull()
    expect(parseTier(null)).toBeNull()
  })
})

describe('frame monitor', () => {
  it('degrades after sustained slow frames and stops when nothing is left', () => {
    let calls = 0
    const tick = createFrameMonitor(() => ++calls < 2)
    for (let i = 0; i < 60 * 30; i++) tick(1 / 20) // 50ms frames for 30s
    expect(calls).toBe(2)
  })
  it('does not degrade at 60fps', () => {
    let calls = 0
    const tick = createFrameMonitor(() => (calls++, true))
    for (let i = 0; i < 60 * 30; i++) tick(1 / 60)
    expect(calls).toBe(0)
  })
})
