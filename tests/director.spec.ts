import { describe, expect, it } from 'vitest'
import { BEATS, createDirector } from '../src/state/director'

describe('director', () => {
  it('walks every beat in order and stops at the finale', () => {
    const d = createDirector()
    const seen: string[] = []
    d.onBeat((b) => seen.push(b))
    d.start()
    for (let i = 0; i < BEATS.length + 2; i++) d.advance(true)
    expect(seen).toEqual([...BEATS])
    expect(d.state.beat).toBe('finale')
  })

  it('ignores a user "continue" until the beat is ready (no double skip)', () => {
    const d = createDirector()
    d.jump('garden')
    expect(d.state.phase).toBe('cinematic')
    expect(d.advance()).toBe(false)
    d.setPhase('ready')
    expect(d.advance()).toBe(true)
    expect(d.state.beat).toBe('hearts')
    // second tap lands in a cinematic phase and is ignored
    expect(d.advance()).toBe(false)
    expect(d.state.beat).toBe('hearts')
  })

  it('allows continuing while reading a letter', () => {
    const d = createDirector()
    d.jump('letter')
    d.setPhase('reading')
    expect(d.advance()).toBe(true)
    expect(d.state.beat).toBe('crystal')
  })

  it('only forwards interactions while awaiting a tap', () => {
    const d = createDirector()
    let taps = 0
    d.onInteract(() => taps++)
    d.setPhase('cinematic')
    expect(d.interact()).toBe(false)
    d.setPhase('await')
    expect(d.interact()).toBe(true)
    expect(taps).toBe(1)
  })

  it('replay returns to the garden and restart to the gift, each with a new run id', () => {
    const d = createDirector()
    d.jump('finale')
    const run = d.state.runId
    d.replay()
    expect(d.state.beat).toBe('garden')
    expect(d.state.runId).toBe(run + 1)
    d.restart()
    expect(d.state.beat).toBe('gift')
    expect(d.state.runId).toBe(run + 2)
  })

  it('load progress never goes backwards', () => {
    const d = createDirector()
    d.setLoadProgress(0.6)
    d.setLoadProgress(0.2)
    expect(d.state.loadProgress).toBe(0.6)
  })
})
