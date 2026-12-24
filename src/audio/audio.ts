import { reactive, readonly } from 'vue'
import { audioConfig } from '../config/audio.config'
import type { BeatId } from '../state/director'
import { BEATS_PER_BAR, LOOP_BEATS, SCORE, TEMPO, type Layer, type NoteEvent } from './violinScore'

/**
 * Âm thanh của trải nghiệm. AudioContext chỉ được tạo trong một cử chỉ của
 * người dùng (chạm mở quà hoặc nút nhạc) để tuân thủ chính sách autoplay.
 */
const state = reactive({
  initialized: false,
  musicOn: true,
  error: false,
})

let ctx: AudioContext | null = null
let master: GainNode
let musicBus: GainNode
let sfxBus: GainNode
let reverbSend: GainNode
const layerGains = {} as Record<Layer, GainNode>
let overrideBuffer: AudioBuffer | null = null
let overrideSource: AudioBufferSourceNode | null = null
let schedulerId: number | null = null
let loopStart = 0
let nextIndex = 0
let loopCount = 0
let currentBeat: BeatId = 'gift'

const SEC_PER_BEAT = 60 / TEMPO
const LOOKAHEAD = 0.5

/** Nếu có file nhạc riêng (vd. bản violin bạn có bản quyền) thì phát lặp file đó thay cho bản tự sáng tác. */
async function loadOverride(): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(audioConfig.overrideTrack)
    if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null // SPA fallback
    return await ctx!.decodeAudioData(await res.arrayBuffer())
  } catch {
    return null
  }
}

function impulse(context: AudioContext, seconds: number, decay: number) {
  const len = Math.floor(context.sampleRate * seconds)
  const buf = context.createBuffer(2, len, context.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
  }
  return buf
}

/** Âm sắc dây kéo cung: hai dao động răng cưa lệch nhẹ + lọc thấp + rung (vibrato) vào dần. */
const BOW: Record<Layer, { attack: number; release: number; cutoff: number; vibrato: number; detune: number }> = {
  melody: { attack: 0.4, release: 1.0, cutoff: 1.35, vibrato: 8, detune: 3 },
  pad: { attack: 1.1, release: 1.6, cutoff: 1.1, vibrato: 3, detune: 5 },
  bass: { attack: 0.7, release: 1.3, cutoff: 1.6, vibrato: 2, detune: 2 },
}

function playNote(ev: NoteEvent, when: number) {
  if (!ctx) return
  const p = BOW[ev.layer]
  const f = 440 * Math.pow(2, (ev.midi - 69) / 12)
  const dur = Math.max(0.4, ev.dur * SEC_PER_BEAT - 0.04)
  const vel = ev.vel * (0.94 + Math.random() * 0.12)
  const end = when + dur

  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0, when)
  amp.gain.linearRampToValueAtTime(vel, when + p.attack)
  amp.gain.setValueAtTime(vel * 0.92, Math.max(when + p.attack + 0.01, end - 0.05))
  amp.gain.setTargetAtTime(0, end, p.release / 3)

  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.Q.value = 0.7
  lp.frequency.setValueAtTime(f * 0.9, when)
  lp.frequency.linearRampToValueAtTime(Math.min(f * p.cutoff, 1500), when + p.attack + 0.1)

  // thân đàn: nhấn nhẹ vùng cộng hưởng ~ 1,2 kHz
  const body = ctx.createBiquadFilter()
  body.type = 'peaking'
  body.frequency.value = 1200
  body.Q.value = 0.8
  body.gain.value = 0
  lp.connect(body).connect(amp).connect(layerGains[ev.layer])

  // rung tay: vào dần sau khi nốt đã "ngồi" (người chơi thật không rung ngay)
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 5.2 + Math.random() * 0.6
  const depth = ctx.createGain()
  depth.gain.setValueAtTime(0, when)
  depth.gain.linearRampToValueAtTime(p.vibrato, when + Math.min(0.5, dur * 0.7))
  lfo.connect(depth)

  const oscs = ([['sawtooth', -p.detune], ['triangle', p.detune]] as const).map(([type, cents]) => {
    const o = ctx!.createOscillator()
    o.type = type
    o.frequency.value = f
    o.detune.value = cents
    depth.connect(o.detune)
    o.connect(lp)
    o.start(when)
    o.stop(end + p.release + 0.2)
    return o
  })
  lfo.start(when)
  lfo.stop(end + p.release + 0.2)
  oscs[0].onended = () => amp.disconnect()
}

function schedule() {
  if (!ctx) return
  const until = ctx.currentTime + LOOKAHEAD
  for (;;) {
    const ev = SCORE[nextIndex]
    const when = loopStart + (loopCount * LOOP_BEATS + ev.time) * SEC_PER_BEAT + Math.random() * 0.012
    if (when > until) break
    if (when >= ctx.currentTime - 0.05) playNote(ev, when)
    nextIndex++
    if (nextIndex >= SCORE.length) {
      nextIndex = 0
      loopCount++
    }
  }
}

function startMusic() {
  if (!ctx) return
  if (overrideBuffer) {
    for (const layer of ['bass', 'pad', 'melody'] as Layer[]) layerGains[layer].gain.value = 0
    overrideSource = ctx.createBufferSource()
    overrideSource.buffer = overrideBuffer
    overrideSource.loop = true
    overrideSource.connect(musicBus)
    overrideSource.start()
    return
  }
  for (const layer of ['bass', 'pad', 'melody'] as Layer[]) layerGains[layer].gain.value = 0
  // bắt đầu ở đầu ô nhịp kế tiếp để không cắt ngang giai điệu
  loopStart = ctx.currentTime + 0.1
  nextIndex = 0
  loopCount = 0
  schedulerId = window.setInterval(schedule, 100)
  schedule()
}

function applyMood(beat: BeatId, ramp = 2.5) {
  if (!ctx) return
  const mood = audioConfig.mood[beat]
  const now = ctx.currentTime
  musicBus.gain.cancelScheduledValues(now)
  musicBus.gain.setTargetAtTime(mood.volume, now, ramp / 3)
  for (const layer of ['bass', 'pad', 'melody'] as Layer[]) {
    const on = (mood.layers as readonly Layer[]).includes(layer)
    layerGains[layer].gain.setTargetAtTime(on ? 1 : 0, now, ramp / 3)
  }
}

function onVisibility() {
  if (!ctx) return
  if (document.hidden) void ctx.suspend()
  else void ctx.resume() // nhạc luôn bật: quay lại tab là phát tiếp
}

/** iOS/Android có thể tạm dừng AudioContext (cuộc gọi, khoá màn hình): chạm tiếp theo bật lại. */
function resumeOnTouch() {
  if (ctx && ctx.state !== 'running' && !document.hidden) void ctx.resume()
}

/** Gọi trong cử chỉ người dùng. An toàn khi gọi nhiều lần. */
async function init(): Promise<void> {
  if (state.initialized) return
  state.initialized = true
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new AC()
    void ctx.resume()
    master = ctx.createGain()
    master.gain.value = 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 3
    master.connect(comp).connect(ctx.destination)

    const reverb = ctx.createConvolver()
    reverb.buffer = impulse(ctx, 3.2, 2.6)
    reverbSend = ctx.createGain()
    reverbSend.gain.value = 0.38
    reverbSend.connect(reverb).connect(master)

    musicBus = ctx.createGain()
    musicBus.gain.value = 0
    // lọc ấm cuối đường nhạc: cắt phần chói của răng cưa, giữ tiếng dây mềm
    const warm = ctx.createBiquadFilter()
    warm.type = 'lowpass'
    warm.frequency.value = 2000
    warm.Q.value = 0.5
    musicBus.connect(warm)
    warm.connect(master)
    warm.connect(reverbSend)
    sfxBus = ctx.createGain()
    sfxBus.gain.value = 0.35
    // hiệu ứng (chuông, lấp lánh) cũng qua lọc ấm và nhỏ hơn để không át nhạc
    const sfxWarm = ctx.createBiquadFilter()
    sfxWarm.type = 'lowpass'
    sfxWarm.frequency.value = 2600
    sfxBus.connect(sfxWarm)
    sfxWarm.connect(master)
    sfxWarm.connect(reverbSend)
    for (const layer of ['bass', 'pad', 'melody'] as Layer[]) {
      layerGains[layer] = ctx.createGain()
      layerGains[layer].connect(musicBus)
    }
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('pointerdown', resumeOnTouch, { passive: true })
    // nhạc luôn bật: fade in ngay từ cú chạm đầu tiên
    setMusic(true)
    overrideBuffer = await loadOverride()
    startMusic()
    applyMood(currentBeat, audioConfig.fadeInSeconds)
  } catch {
    state.error = true
    state.musicOn = false
  }
}

function setMusic(on: boolean) {
  if (!ctx) return
  state.musicOn = on
  const now = ctx.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setValueAtTime(master.gain.value, now)
  master.gain.linearRampToValueAtTime(on ? audioConfig.masterVolume : 0, now + 0.6)
  if (on) void ctx.resume()
}

function setBeat(beat: BeatId) {
  currentBeat = beat
  applyMood(beat)
}

/* ---------------- SFX tổng hợp ---------------- */
function tone(freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  if (!ctx || !state.musicOn) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, start)
  g.gain.linearRampToValueAtTime(gain, start + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0005, start + dur)
  o.connect(g).connect(sfxBus)
  o.start(start)
  o.stop(start + dur + 0.05)
}

function noise(start: number, dur: number, gain: number, filterFreq: number, q = 1) {
  if (!ctx || !state.musicOn) return
  const len = Math.floor(ctx.sampleRate * dur)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = filterFreq
  f.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, start)
  g.gain.exponentialRampToValueAtTime(0.0005, start + dur)
  src.connect(f).connect(g).connect(sfxBus)
  src.start(start)
}

const sfx = {
  /** Chuông nhỏ (chạm, xuất hiện chữ). */
  chime() {
    if (!ctx) return
    const t = ctx.currentTime
    tone(1568, t, 1.6, 0.18)
    tone(2349, t + 0.06, 1.3, 0.1)
    tone(3136, t + 0.12, 1.0, 0.05)
  },
  /** Lấp lánh: chuỗi nốt cao ngẫu nhiên. */
  sparkle(count = 7) {
    if (!ctx) return
    const t = ctx.currentTime
    const scale = [2093, 2349, 2637, 3136, 3520, 4186]
    for (let i = 0; i < count; i++) tone(scale[Math.floor(Math.random() * scale.length)], t + i * 0.07, 0.6, 0.06)
  },
  /** Ruy băng lỏng + nắp hộp bật. */
  open() {
    if (!ctx) return
    const t = ctx.currentTime
    noise(t, 0.5, 0.25, 1800, 0.8)
    tone(523, t + 0.05, 1.4, 0.12, 'triangle')
    tone(784, t + 0.12, 1.4, 0.1, 'triangle')
    tone(1047, t + 0.2, 1.8, 0.09)
  },
  /** Rung nhẹ. */
  shake() {
    if (!ctx) return
    const t = ctx.currentTime
    for (let i = 0; i < 4; i++) noise(t + i * 0.11, 0.08, 0.12, 900, 2)
  },
  /** Sáp vỡ. */
  seal() {
    if (!ctx) return
    const t = ctx.currentTime
    noise(t, 0.12, 0.4, 2600, 3)
    noise(t + 0.05, 0.2, 0.2, 1200, 2)
  },
  /** Giấy mở ra. */
  paper() {
    if (!ctx) return
    noise(ctx.currentTime, 0.7, 0.12, 3200, 0.6)
  },
  /** Nhịp tim ấm + ánh sáng. */
  heart() {
    if (!ctx) return
    const t = ctx.currentTime
    tone(98, t, 0.5, 0.35)
    tone(92, t + 0.28, 0.6, 0.25)
    tone(1318, t + 0.1, 2.4, 0.08)
    tone(1976, t + 0.2, 2.4, 0.05)
  },
  /** Pháo hoa xa, rất nhẹ. */
  pop() {
    if (!ctx) return
    const t = ctx.currentTime
    noise(t, 0.35, 0.08, 500, 0.7)
    tone(2637 + Math.random() * 800, t + 0.15, 0.8, 0.025)
  },
}

/** Nhịp thời gian của nhạc (để đồng bộ hiệu ứng nếu cần). */
export const barSeconds = BEATS_PER_BAR * SEC_PER_BEAT

export const audio = {
  state: readonly(state),
  init,
  setBeat,
  sfx,
  dispose() {
    if (schedulerId !== null) clearInterval(schedulerId)
    document.removeEventListener('visibilitychange', onVisibility)
    document.removeEventListener('pointerdown', resumeOnTouch)
    overrideSource?.stop()
    void ctx?.close()
  },
}
