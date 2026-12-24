/**
 * "Khu vườn của Hoa": bản nhạc violin ngắn sáng tác riêng cho dự án.
 * Đô trưởng, 58 BPM, 4/4, 16 ô nhịp, lặp vô hạn.
 * Ba lớp: bass (cello trầm, nốt tròn), pad (dàn dây ngân, hợp âm), melody (violin solo).
 */

export type Layer = 'bass' | 'pad' | 'melody'

export interface NoteEvent {
  /** Thời điểm tính theo phách (beat). */
  time: number
  midi: number
  /** Trường độ theo phách. */
  dur: number
  vel: number
  layer: Layer
}

export const TEMPO = 58
export const BEATS_PER_BAR = 4
export const BARS = 16
export const LOOP_BEATS = BARS * BEATS_PER_BAR

const N: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** "E5" → 76, "F#4" → 66, "Bb3" → 58 */
export function midi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name)
  if (!m) throw new Error(`Nốt không hợp lệ: ${name}`)
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0
  return (Number(m[3]) + 1) * 12 + N[m[1]] + acc
}

// Hợp âm mỗi ô nhịp: [bass, các nốt rải]
const CHORDS: [string, string[]][] = [
  ['C2', ['C3', 'G3', 'C4', 'E4', 'G4']], // C
  ['B1', ['B2', 'G3', 'B3', 'D4', 'G4']], // G/B
  ['A1', ['A2', 'E3', 'A3', 'C4', 'E4']], // Am
  ['G1', ['G2', 'E3', 'G3', 'B3', 'E4']], // Em/G
  ['F1', ['F2', 'C3', 'F3', 'A3', 'C4']], // F
  ['E2', ['E2', 'C3', 'G3', 'C4', 'E4']], // C/E
  ['D2', ['D3', 'A3', 'C4', 'F4', 'A4']], // Dm7
  ['G1', ['G2', 'D3', 'G3', 'B3', 'D4']], // G
  ['C2', ['C3', 'G3', 'C4', 'E4', 'G4']], // C
  ['B1', ['B2', 'G3', 'B3', 'D4', 'G4']], // G/B
  ['A1', ['A2', 'E3', 'A3', 'C4', 'E4']], // Am
  ['E2', ['E2', 'B2', 'E3', 'G3', 'B3']], // Em
  ['F1', ['F2', 'C3', 'F3', 'A3', 'C4']], // F
  ['G1', ['G2', 'D3', 'G3', 'B3', 'D4']], // G
  ['C2', ['C3', 'G3', 'C4', 'F4', 'G4']], // Csus4
  ['C2', ['C3', 'G3', 'C4', 'E4', 'G4']], // C
]

// Giai điệu: [nốt, trường độ] theo từng ô nhịp (tổng 4 phách)
const MELODY: [string | null, number][][] = [
  [['E5', 3], ['D5', 1]],
  [['D5', 2], ['B4', 1], ['C5', 1]],
  [['C5', 3], ['E5', 1]],
  [['B4', 2], ['G4', 2]],
  [['A4', 1], ['C5', 1], ['F5', 2]],
  [['E5', 2], ['G5', 1], ['E5', 1]],
  [['D5', 1], ['F5', 1], ['A5', 1], ['G5', 1]],
  [['G5', 3], ['F5', 1]],
  [['E5', 3], ['G5', 1]],
  [['G5', 2], ['F5', 1], ['D5', 1]],
  [['E5', 2], ['C5', 1], ['A4', 1]],
  [['B4', 2], ['E5', 2]],
  [['F5', 1.5], ['E5', 0.5], ['D5', 1], ['C5', 1]],
  [['D5', 2], ['B4', 1], ['D5', 1]],
  [['C5', 4]],
  [[null, 2], ['G5', 1], ['C6', 1]],
]

function buildScore(): NoteEvent[] {
  const events: NoteEvent[] = []
  CHORDS.forEach(([bass, tones], bar) => {
    const start = bar * BEATS_PER_BAR
    events.push({ time: start, midi: midi(bass) + 12, dur: 4, vel: 0.42, layer: 'bass' })
    // dàn dây ngân cả ô nhịp (ba âm giữa của hợp âm), thay cho hợp âm rải của piano
    for (const idx of [1, 2, 3]) {
      events.push({ time: start, midi: midi(tones[idx]), dur: 4, vel: 0.2, layer: 'pad' })
    }
    let t = start
    for (const [note, dur] of MELODY[bar]) {
      if (note) events.push({ time: t, midi: midi(note) - 12, dur, vel: 0.62, layer: 'melody' })
      t += dur
    }
  })
  return events.sort((a, b) => a.time - b.time)
}

export const SCORE = buildScore()
