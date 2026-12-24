import { reactive, readonly } from 'vue'

export const BEATS = ['gift', 'garden', 'hearts', 'confession', 'letter', 'crystal', 'finale'] as const
export type BeatId = (typeof BEATS)[number]

/**
 * cinematic: không có UI · await: chờ chạm vật thể · caption: hiện chữ
 * ready: chữ + nút Tiếp tục · reading: đang đọc thư · end: màn kết
 */
export type Phase = 'cinematic' | 'await' | 'caption' | 'ready' | 'reading' | 'end'
export type Stage = 'loading' | 'story' | 'fallback'

type Listener = (beat: BeatId, runId: number) => void

export function createDirector() {
  const state = reactive({
    stage: 'loading' as Stage,
    beat: 'gift' as BeatId,
    phase: 'await' as Phase,
    runId: 0,
    loadProgress: 0,
  })

  const beatListeners = new Set<Listener>()
  const interactListeners = new Set<() => void>()

  function emitBeat() {
    for (const fn of beatListeners) fn(state.beat, state.runId)
  }

  function goto(beat: BeatId) {
    state.beat = beat
    state.phase = 'cinematic'
    emitBeat()
  }

  return {
    state: readonly(state),

    onBeat(fn: Listener) {
      beatListeners.add(fn)
      return () => beatListeners.delete(fn)
    },
    onInteract(fn: () => void) {
      interactListeners.add(fn)
      return () => interactListeners.delete(fn)
    },

    setStage(stage: Stage) {
      state.stage = stage
    },
    setLoadProgress(p: number) {
      state.loadProgress = Math.max(state.loadProgress, Math.min(1, p))
    },
    setPhase(phase: Phase) {
      state.phase = phase
    },

    /** Người xem bấm "Tiếp tục" (chỉ khi được phép) hoặc engine tự chuyển cảnh (force). */
    advance(force = false): boolean {
      if (!force && state.phase !== 'ready' && state.phase !== 'reading') return false
      const i = BEATS.indexOf(state.beat)
      if (i >= BEATS.length - 1) return false
      goto(BEATS[i + 1])
      return true
    },

    /** Chạm vật thể 3D hoặc nút HTML tương ứng. */
    interact(): boolean {
      if (state.phase !== 'await') return false
      for (const fn of interactListeners) fn()
      return true
    },

    /** Bắt đầu lại từ hộp quà đầu tiên. */
    restart() {
      state.runId++
      goto('gift')
    },

    /** Xem lại câu chuyện từ khu vườn. */
    replay() {
      state.runId++
      goto('garden')
    },

    /** Nhảy thẳng tới một beat (dùng cho QA qua ?beat=). */
    jump(beat: BeatId) {
      state.runId++
      goto(beat)
    },

    /** Phát lại beat hiện tại cho bộ lắng nghe mới (khi engine vừa gắn vào). */
    start() {
      emitBeat()
    },
  }
}

export type Director = ReturnType<typeof createDirector>

export const director = createDirector()
