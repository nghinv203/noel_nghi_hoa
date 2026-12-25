import { describe, expect, it } from 'vitest'
import { createFrameMonitor, detectTier, parseTier, pickDpr, settingsFor } from '../src/engine/quality'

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
  it('phones render sharp, big screens stay inside the pixel budget', () => {
    const m = settingsFor('medium')
    expect(pickDpr(m, 3, 390, 844)).toBeGreaterThan(2.3)
    expect(pickDpr(m, 2, 2560, 1440)).toBe(1)
    expect(pickDpr(settingsFor('high'), 1, 1440, 900)).toBe(1.5) // màn thường: vẽ dư cho mịn
    expect(pickDpr(m, 3, 390, 844, 0.2)).toBe(1) // không bao giờ dưới 1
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
  it('stops lowering quality when it does not help (30fps power-saving cap)', () => {
    let calls = 0
    const tick = createFrameMonitor(() => (calls++, true))
    for (let i = 0; i < 30 * 60; i++) tick(1 / 30)
    expect(calls).toBe(2)
  })
  it('keeps lowering while each step makes frames faster', () => {
    let calls = 0
    const tick = createFrameMonitor(() => (calls++, true))
    for (let i = 0; i < 6000; i++) tick(0.05 * 0.8 ** Math.min(calls, 4))
    expect(calls).toBe(4) // 50 → 40 → 32 → 25.6 → 20.5 ms, dưới ngưỡng 22 ms
  })
  it('does not degrade at 60fps', () => {
    let calls = 0
    const tick = createFrameMonitor(() => (calls++, true))
    for (let i = 0; i < 60 * 30; i++) tick(1 / 60)
    expect(calls).toBe(0)
  })
})
